const fetch = require('node-fetch');
const jwt = require('jsonwebtoken');
const { buildRagContext } = require('../services/petlinkRag');

let pool;
try {
  pool = require('../database/supabase/init').pool;
} catch {
  pool = null;
}

let aiTableReady = false;
const ensureAiChatTable = async () => {
  if (aiTableReady || !pool) return;
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS ai_chat_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        "userId" VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL,
        content TEXT NOT NULL,
        sources JSONB DEFAULT '[]'::jsonb,
        "suggestedActions" JSONB DEFAULT '[]'::jsonb,
        "createdAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_ai_chat_user_created ON ai_chat_messages ("userId", "createdAt" DESC);
    `);
    aiTableReady = true;
  } catch (err) {
    console.warn('[aiController] ensureAiChatTable warning:', err.message);
  }
};

// Lightweight in-memory rate limiter (30 prompts per hour per user/IP)
const rateBuckets = new Map();
const MAX_PROMPTS_PER_HOUR = 30;
const WINDOW_MS = 60 * 60 * 1000;

const checkRateLimit = (key) => {
  const now = Date.now();
  const entry = rateBuckets.get(key);
  if (!entry || now > entry.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= MAX_PROMPTS_PER_HOUR) {
    const minsLeft = Math.max(1, Math.ceil((entry.resetAt - now) / 60000));
    return { allowed: false, minsLeft };
  }
  entry.count += 1;
  return { allowed: true };
};

const extractUserId = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const token = authHeader.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'petlink_super_secret_key_2026');
      if (decoded && decoded.id) return String(decoded.id);
    } catch {
      // Fall through to header
    }
  }
  const hdrId = req.headers['x-requester-id'] || req.headers['x-user-id'] || req.user?.id || req.user?._id;
  if (hdrId && hdrId !== 'undefined' && hdrId !== 'null') {
    return String(hdrId).trim();
  }
  return null;
};

const cleanEnvVal = (val) =>
  String(val || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();

const getGeminiConfig = () => {
  const apiKey = cleanEnvVal(process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY);
  const model = cleanEnvVal(process.env.GEMINI_MODEL) || 'gemini-2.5-flash';
  return { apiKey, model };
};

const callGeminiApi = async ({ apiKey, model, systemPrompt, history, userMessage }) => {
  const modelsToTry = Array.from(new Set([model, 'gemini-2.5-flash', 'gemini-2.0-flash']));

  const contents = [];
  for (const turn of history) {
    if (!turn || !turn.content) continue;
    contents.push({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(turn.content).slice(0, 2000) }]
    });
  }
  contents.push({
    role: 'user',
    parts: [{ text: userMessage }]
  });

  const bodyPayload = {
    systemInstruction: {
      parts: [{ text: systemPrompt }]
    },
    contents,
    generationConfig: {
      temperature: 0.35,
      maxOutputTokens: 900
    }
  };

  let lastError = 'Gemini API request failed.';

  for (const candidateModel of modelsToTry) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(candidateModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(endpoint, {
      method: 'POST',
      timeout: 25000,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bodyPayload)
    });

    const json = await res.json().catch(() => ({}));

    if (res.ok) {
      const parts = json?.candidates?.[0]?.content?.parts;
      const text = Array.isArray(parts)
        ? parts.map((p) => p.text || '').join('').trim()
        : '';

      if (text) {
        return { text, modelUsed: candidateModel };
      }

      const finishReason = json?.candidates?.[0]?.finishReason;
      if (finishReason === 'SAFETY') {
        return {
          text: 'I cannot provide advice on that topic. If this is a pet medical emergency, please contact a licensed veterinarian right away.',
          modelUsed: candidateModel
        };
      }
      lastError = 'Gemini returned an empty response. Please rephrase your question.';
      break;
    }

    const apiErrMsg = json?.error?.message || `HTTP ${res.status}`;
    lastError = apiErrMsg;

    // Only retry another model when the configured model name is unavailable (404)
    if (res.status !== 404) {
      if (res.status === 401 || res.status === 403) {
        throw new Error('Gemini API key was rejected. Please check GEMINI_API_KEY in your backend environment variables.');
      }
      if (res.status === 429) {
        throw new Error('PetLink AI is currently busy (Gemini rate limit reached). Please wait a moment and try again.');
      }
      throw new Error(`Gemini AI service error: ${apiErrMsg}`);
    }
  }

  throw new Error(lastError);
};

// @desc    Check if Gemini AI Assistant is configured (never exposes API keys)
// @route   GET /api/ai/status
// @access  Public
exports.getAiStatus = (req, res) => {
  const { apiKey, model } = getGeminiConfig();
  return res.status(200).json({
    success: true,
    configured: Boolean(apiKey),
    provider: 'gemini',
    model
  });
};

// @desc    Get authenticated user's AI Assistant chat history
// @route   GET /api/ai/history
// @access  Private
exports.getAiHistory = async (req, res) => {
  try {
    const userId = extractUserId(req);
    const { apiKey, model } = getGeminiConfig();
    if (!userId || !pool) {
      return res.status(200).json({ success: true, configured: Boolean(apiKey), model, messages: [] });
    }

    await ensureAiChatTable();
    const { rows } = await pool.query(
      `SELECT id, role, content, sources, "suggestedActions", "createdAt"
       FROM (
         SELECT id, role, content, sources, "suggestedActions", "createdAt"
         FROM ai_chat_messages
         WHERE "userId" = $1
         ORDER BY "createdAt" DESC
         LIMIT 40
       ) recent
       ORDER BY "createdAt" ASC`,
      [userId]
    );

    return res.status(200).json({
      success: true,
      configured: Boolean(apiKey),
      model,
      messages: rows || []
    });
  } catch (err) {
    console.error('[aiController] getAiHistory error:', err.message);
    return res.status(200).json({ success: true, messages: [] });
  }
};

// @desc    Clear authenticated user's AI Assistant chat history
// @route   DELETE /api/ai/history
// @access  Private
exports.clearAiHistory = async (req, res) => {
  try {
    const userId = extractUserId(req);
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    if (pool) {
      await ensureAiChatTable();
      await pool.query(`DELETE FROM ai_chat_messages WHERE "userId" = $1`, [userId]);
    }
    return res.status(200).json({ success: true, message: 'AI chat history cleared.' });
  } catch (err) {
    console.error('[aiController] clearAiHistory error:', err.message);
    return res.status(500).json({ success: false, message: 'Unable to clear AI chat history.' });
  }
};

// @desc    Send a message to the PetLink Gemini RAG Assistant
// @route   POST /api/ai/chat
// @access  Private / Authenticated
exports.chatWithAssistant = async (req, res) => {
  try {
    const { apiKey, model } = getGeminiConfig();
    if (!apiKey) {
      return res.status(503).json({
        success: false,
        configured: false,
        message: 'PetLink AI Assistant is not configured yet. Please add GEMINI_API_KEY from Google AI Studio to your backend environment variables.'
      });
    }

    const userMessage = String(req.body?.message || '').trim();
    if (!userMessage) {
      return res.status(400).json({ success: false, message: 'Please enter a message.' });
    }
    if (userMessage.length > 1500) {
      return res.status(400).json({ success: false, message: 'Message is too long (maximum 1500 characters).' });
    }

    const userId = extractUserId(req);
    const rateKey = userId || req.ip || 'anon';
    const rateCheck = checkRateLimit(rateKey);
    if (!rateCheck.allowed) {
      return res.status(429).json({
        success: false,
        message: `You have reached the hourly AI assistant limit. Please try again in ${rateCheck.minsLeft} minute${rateCheck.minsLeft === 1 ? '' : 's'}.`
      });
    }

    // Load recent 6 turns for conversational continuity
    let recentHistory = [];
    if (userId && pool) {
      await ensureAiChatTable();
      try {
        const histRes = await pool.query(
          `SELECT role, content FROM (
             SELECT role, content, "createdAt"
             FROM ai_chat_messages
             WHERE "userId" = $1
             ORDER BY "createdAt" DESC
             LIMIT 6
           ) sub
           ORDER BY "createdAt" ASC`,
          [userId]
        );
        recentHistory = histRes.rows || [];
      } catch {
        recentHistory = [];
      }
    }

    // Build grounded PetLink RAG prompt from static knowledge + live Postgres records
    const rag = await buildRagContext(userMessage, userId);

    const { text: reply, modelUsed } = await callGeminiApi({
      apiKey,
      model,
      systemPrompt: rag.systemPrompt,
      history: recentHistory,
      userMessage
    });

    const nowIso = new Date().toISOString();
    let savedAssistantMsg = {
      id: `ai_${Date.now()}`,
      role: 'assistant',
      content: reply,
      sources: rag.sources,
      suggestedActions: rag.suggestedActions,
      createdAt: nowIso
    };

    if (userId && pool) {
      try {
        await pool.query(
          `INSERT INTO ai_chat_messages ("userId", role, content) VALUES ($1, 'user', $2)`,
          [userId, userMessage]
        );
        const ins = await pool.query(
          `INSERT INTO ai_chat_messages ("userId", role, content, sources, "suggestedActions")
           VALUES ($1, 'assistant', $2, $3::jsonb, $4::jsonb)
           RETURNING id, role, content, sources, "suggestedActions", "createdAt"`,
          [userId, reply, JSON.stringify(rag.sources), JSON.stringify(rag.suggestedActions)]
        );
        if (ins.rows[0]) {
          savedAssistantMsg = ins.rows[0];
        }
      } catch (saveErr) {
        console.warn('[aiController] Could not persist AI turn:', saveErr.message);
      }
    }

    return res.status(200).json({
      success: true,
      reply,
      message: savedAssistantMsg,
      sources: rag.sources,
      suggestedActions: rag.suggestedActions,
      isMedicalQuery: rag.isMedicalQuery,
      isUrgentMedical: rag.isUrgentMedical,
      model: modelUsed
    });
  } catch (error) {
    console.error('[aiController] chatWithAssistant error:', error.message);
    return res.status(502).json({
      success: false,
      message: error.message || 'Unable to get a response from PetLink AI right now.'
    });
  }
};

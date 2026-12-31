import API_URL from '@/config';
import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  Send,
  Trash2,
  ShieldAlert,
  Loader2,
  ArrowUpRight,
  Database,
  AlertCircle,
  Stethoscope,
  Building2,
  Store,
  PawPrint
} from 'lucide-react';
import { getAuthHeaders } from '../utils/authHeaders';
import './AiAssistant.css';

const STARTER_PROMPTS = [
  {
    icon: Building2,
    label: 'Boarding Shelters',
    text: 'Which boarding shelters are available in Lahore with home pickup?'
  },
  {
    icon: PawPrint,
    label: 'My Pets & Vaccines',
    text: 'Check my registered pets and tell me about their vaccination records.'
  },
  {
    icon: Store,
    label: 'Store Products',
    text: 'What pet food or grooming products are available in the PetLink Store?'
  },
  {
    icon: Stethoscope,
    label: 'Pet Care Safety',
    text: 'What foods are toxic to dogs and cats, and how do I protect pets in summer heat?'
  }
];

const formatTime = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', hour12: true });
};

/**
 * Clean lightweight formatter for AI paragraphs, bullet points, and **bold** spans
 * without external markdown dependencies.
 */
function renderFormattedText(text) {
  const lines = String(text || '').split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} className="ai-line-spacer" />;

    const isBullet = /^[-*•]\s+/.test(trimmed);
    const cleanLine = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;
    const segments = cleanLine.split(/(\*\*[^*]+\*\*)/g);

    const renderedParts = segments.map((seg, sIdx) => {
      if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
        return <strong key={sIdx}>{seg.slice(2, -2)}</strong>;
      }
      return <React.Fragment key={sIdx}>{seg}</React.Fragment>;
    });

    if (isBullet) {
      return (
        <div key={idx} className="ai-bullet-line">
          <span className="ai-bullet-dot" />
          <span>{renderedParts}</span>
        </div>
      );
    }

    return (
      <p key={idx} className="ai-text-para">
        {renderedParts}
      </p>
    );
  });
}

export default function AiAssistant({ user, onNavigateTarget }) {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isConfigured, setIsConfigured] = useState(true);
  const [clearing, setClearing] = useState(false);

  const endRef = useRef(null);
  const userId = user?._id || user?.id;

  const scrollToBottom = () => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    let cancelled = false;
    setLoadingHistory(true);

    fetch(`${API_URL}/api/ai/history`, {
      headers: getAuthHeaders(user)
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        if (typeof data.configured === 'boolean') {
          setIsConfigured(data.configured);
        }
        if (Array.isArray(data.messages)) {
          setMessages(data.messages);
        }
      })
      .catch(() => {
        if (!cancelled) setMessages([]);
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingHistory(false);
          setTimeout(scrollToBottom, 80);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  useEffect(() => {
    if (messages.length > 0) {
      scrollToBottom();
    }
  }, [messages.length, sending]);

  const handleSend = async (promptOverride) => {
    const text = String(promptOverride !== undefined ? promptOverride : inputText).trim();
    if (!text || sending) return;

    setErrorMsg('');
    if (promptOverride === undefined) setInputText('');

    const optimisticUserMsg = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: text,
      createdAt: new Date().toISOString()
    };

    setMessages((prev) => [...prev, optimisticUserMsg]);
    setSending(true);

    try {
      const res = await fetch(`${API_URL}/api/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(user)
        },
        body: JSON.stringify({ message: text })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        if (data.configured === false) setIsConfigured(false);
        throw new Error(data.message || 'Could not reach PetLink AI Assistant.');
      }

      const assistantMsg = data.message || {
        id: `ai_${Date.now()}`,
        role: 'assistant',
        content: data.reply,
        sources: data.sources || [],
        suggestedActions: data.suggestedActions || [],
        createdAt: new Date().toISOString()
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err) {
      setErrorMsg(err.message || 'Connection error while contacting PetLink AI.');
    } finally {
      setSending(false);
    }
  };

  const handleClearHistory = async () => {
    if (clearing || messages.length === 0) return;
    setClearing(true);
    setErrorMsg('');
    try {
      await fetch(`${API_URL}/api/ai/history`, {
        method: 'DELETE',
        headers: getAuthHeaders(user)
      });
      setMessages([]);
    } catch {
      setErrorMsg('Unable to clear chat history right now.');
    } finally {
      setClearing(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="ai-page-shell fade-in">
      {/* Crisp PetLink Top Header Card */}
      <div className="ai-header-card">
        <div className="ai-header-left">
          <div className="ai-header-icon">
            <Sparkles size={20} />
          </div>
          <div>
            <h2 className="ai-header-title">PetLink AI Assistant</h2>
            <p className="ai-header-sub">
              Grounded in live PetLink shelters, store catalog, marketplace &amp; your pet profiles
            </p>
          </div>
        </div>

        <div className="ai-header-actions">
          <span className="ai-powered-pill">
            <Database size={12} />
            <span>RAG • Gemini</span>
          </span>
          {messages.length > 0 && (
            <button
              type="button"
              className="ai-clear-btn"
              onClick={handleClearHistory}
              disabled={clearing || sending}
              title="Clear conversation"
            >
              <Trash2 size={14} />
              <span>{clearing ? 'Clearing...' : 'Clear Chat'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mandatory Veterinary Safety Notice */}
      <div className="ai-disclaimer-bar">
        <ShieldAlert size={15} className="ai-disclaimer-icon" />
        <span>
          <strong>Informational Only:</strong> PetLink AI provides general pet care guidance and live platform help — not a veterinary diagnosis. For emergencies or serious symptoms, contact a veterinarian immediately.
        </span>
        {onNavigateTarget && (
          <button
            type="button"
            className="ai-vet-shortcut"
            onClick={() => onNavigateTarget('clinics')}
          >
            Find Vets
          </button>
        )}
      </div>

      {!isConfigured && (
        <div className="ai-config-warning" role="alert">
          <AlertCircle size={16} />
          <span>
            <strong>Setup Needed:</strong> Add <code>GEMINI_API_KEY</code> (from Google AI Studio) to your backend environment variables to activate live AI responses.
          </span>
        </div>
      )}

      {/* Main Scrollable Chat Surface */}
      <div className="ai-chat-card">
        <div className="ai-messages-scroll">
          {loadingHistory ? (
            <div className="ai-center-state">
              <Loader2 size={24} className="ai-spin" color="#0066CC" />
              <span>Loading your AI conversation...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="ai-welcome-state">
              <div className="ai-welcome-badge">
                <Sparkles size={26} color="#0066CC" />
              </div>
              <h3>How can I help your companion today?</h3>
              <p>
                Ask about PetLink boarding shelters, store products, marketplace adoption, your pets’ vaccination records, or everyday pet care in Pakistan.
              </p>

              <div className="ai-starters-grid">
                {STARTER_PROMPTS.map((item) => {
                  const IconComp = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      className="ai-starter-card"
                      onClick={() => handleSend(item.text)}
                      disabled={sending}
                    >
                      <div className="ai-starter-head">
                        <IconComp size={15} color="#0066CC" />
                        <span>{item.label}</span>
                      </div>
                      <p>{item.text}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="ai-messages-list">
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const sources = Array.isArray(msg.sources) ? msg.sources : [];
                const actions = Array.isArray(msg.suggestedActions) ? msg.suggestedActions : [];

                return (
                  <div key={msg.id} className={`ai-msg-row ${isUser ? 'user' : 'assistant'}`}>
                    {!isUser && (
                      <div className="ai-avatar-bot" aria-hidden="true">
                        <Sparkles size={15} />
                      </div>
                    )}
                    <div className={`ai-bubble ${isUser ? 'user' : 'assistant'}`}>
                      <div className="ai-bubble-content">
                        {isUser ? msg.content : renderFormattedText(msg.content)}
                      </div>

                      {!isUser && sources.length > 0 && (
                        <div className="ai-sources-row">
                          {sources.map((src) => (
                            <span key={src} className="ai-source-chip">
                              <Database size={10} />
                              <span>{src}</span>
                            </span>
                          ))}
                        </div>
                      )}

                      {!isUser && actions.length > 0 && onNavigateTarget && (
                        <div className="ai-actions-row">
                          {actions.map((act) => (
                            <button
                              key={act.id}
                              type="button"
                              className="ai-action-chip"
                              onClick={() => onNavigateTarget(act.target)}
                            >
                              <span>{act.label}</span>
                              <ArrowUpRight size={13} />
                            </button>
                          ))}
                        </div>
                      )}

                      <span className="ai-msg-time">{formatTime(msg.createdAt)}</span>
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="ai-msg-row assistant">
                  <div className="ai-avatar-bot" aria-hidden="true">
                    <Sparkles size={15} />
                  </div>
                  <div className="ai-bubble assistant ai-typing-bubble">
                    <Loader2 size={15} className="ai-spin" color="#0066CC" />
                    <span>Checking live PetLink records &amp; thinking...</span>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="ai-error-strip" role="alert">
            <AlertCircle size={15} />
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg('')} aria-label="Dismiss error">
              ×
            </button>
          </div>
        )}

        {/* Composer */}
        <form
          className="ai-composer-bar"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <textarea
            className="ai-composer-input"
            rows={1}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask PetLink AI about shelters, pet food, vaccines, orders, or pet care..."
            disabled={sending}
          />
          <button
            type="submit"
            className="ai-send-btn"
            disabled={sending || !inputText.trim()}
            aria-label="Send message"
          >
            {sending ? <Loader2 size={16} className="ai-spin" /> : <Send size={16} />}
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}

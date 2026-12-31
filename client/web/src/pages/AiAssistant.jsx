import API_URL from '@/config';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Bot,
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
  PawPrint,
  Maximize2,
  RotateCcw,
  X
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
 * Renders structured AI responses cleanly: headings, bullet lists, numbered items, and **bold** spans.
 */
function renderInlineBold(str) {
  const segments = String(str || '').split(/(\*\*[^*]+\*\*)/g);
  return segments.map((seg, idx) => {
    if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
      return <strong key={idx}>{seg.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={idx}>{seg}</React.Fragment>;
  });
}

function renderFormattedText(text) {
  const lines = String(text || '').split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} className="ai-line-spacer" />;

    const headingMatch = /^#{1,3}\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      return (
        <h4 key={idx} className="ai-response-heading">
          {renderInlineBold(headingMatch[1])}
        </h4>
      );
    }

    const numMatch = /^(\d+)\.\s+(.+)$/.exec(trimmed);
    if (numMatch) {
      return (
        <div key={idx} className="ai-numbered-line">
          <span className="ai-num-pill">{numMatch[1]}</span>
          <span>{renderInlineBold(numMatch[2])}</span>
        </div>
      );
    }

    const isBullet = /^[-*•]\s+/.test(trimmed);
    if (isBullet) {
      const cleanLine = trimmed.replace(/^[-*•]\s+/, '');
      return (
        <div key={idx} className="ai-bullet-line">
          <span className="ai-bullet-dot" />
          <span>{renderInlineBold(cleanLine)}</span>
        </div>
      );
    }

    return (
      <p key={idx} className="ai-text-para">
        {renderInlineBold(trimmed)}
      </p>
    );
  });
}

export default function AiAssistant({
  user,
  onNavigateTarget,
  variant = 'page', // 'page' | 'floating'
  onExpandToFullPage,
  onResetFloatingPosition,
  onCloseFloating
}) {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isConfigured, setIsConfigured] = useState(true);
  const [clearing, setClearing] = useState(false);

  const messagesScrollRef = useRef(null);
  const endRef = useRef(null);
  const textareaRef = useRef(null);
  const userId = user?._id || user?.id;
  const isFloating = variant === 'floating';

  const scrollToBottom = useCallback((instant = false) => {
    const el = messagesScrollRef.current;
    if (el) {
      el.scrollTo({
        top: el.scrollHeight,
        behavior: instant ? 'auto' : 'smooth'
      });
    } else {
      endRef.current?.scrollIntoView({ behavior: instant ? 'auto' : 'smooth' });
    }
  }, []);

  const loadHistory = useCallback(() => {
    let cancelled = false;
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
          setTimeout(() => scrollToBottom(true), 60);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId, scrollToBottom]);

  useEffect(() => {
    setLoadingHistory(true);
    const cleanup = loadHistory();

    const handleSync = () => loadHistory();
    window.addEventListener('petlink_ai_history_updated', handleSync);
    return () => {
      cleanup();
      window.removeEventListener('petlink_ai_history_updated', handleSync);
    };
  }, [loadHistory]);

  useEffect(() => {
    if (messages.length > 0 || sending) {
      scrollToBottom(false);
    }
  }, [messages.length, sending, scrollToBottom]);

  // Auto-size textarea up to 4 compact lines
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 96)}px`;
  }, [inputText]);

  const handleSend = async (promptOverride) => {
    const text = String(promptOverride !== undefined ? promptOverride : inputText).trim();
    if (!text || sending) return;

    setErrorMsg('');
    if (promptOverride === undefined) {
      setInputText('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
    }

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
      window.dispatchEvent(new CustomEvent('petlink_ai_history_updated'));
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
      window.dispatchEvent(new CustomEvent('petlink_ai_history_updated'));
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

  const handleActionNav = (target) => {
    if (onNavigateTarget) {
      onNavigateTarget(target);
      if (isFloating && onCloseFloating) {
        onCloseFloating();
      }
    }
  };

  return (
    <div className={`ai-shell ${isFloating ? 'ai-shell-floating' : 'ai-shell-page'} fade-in`}>
      {/* Compact Modern Header */}
      <header className="ai-topbar">
        <div className="ai-topbar-brand">
          <div className="ai-brand-avatar">
            <img src="/logo/logo.jpeg" alt="PetLink" className="ai-brand-logo-img" />
            <span className="ai-brand-bot-badge" title="AI Powered">
              <Bot size={10} />
            </span>
          </div>
          <div className="ai-brand-text">
            <div className="ai-brand-title-row">
              <h2 className="ai-topbar-title">PetLink AI Assistant</h2>
              <span className="ai-rag-pill">
                <Database size={10} />
                <span>RAG • Gemini</span>
              </span>
            </div>
            <p className="ai-topbar-desc">
              Your intelligent companion for everything pet-related.
            </p>
          </div>
        </div>

        <div className="ai-topbar-controls">
          {messages.length > 0 && (
            <button
              type="button"
              className="ai-ctrl-btn danger"
              onClick={handleClearHistory}
              disabled={clearing || sending}
              title="Clear Chat"
            >
              <Trash2 size={14} />
              {!isFloating && <span>{clearing ? 'Clearing...' : 'Clear Chat'}</span>}
            </button>
          )}

          {isFloating && onExpandToFullPage && (
            <button
              type="button"
              className="ai-ctrl-btn"
              onClick={onExpandToFullPage}
              title="Open Full AI Page"
              aria-label="Open full AI page"
            >
              <Maximize2 size={14} />
            </button>
          )}

          {isFloating && onResetFloatingPosition && (
            <button
              type="button"
              className="ai-ctrl-btn"
              onClick={onResetFloatingPosition}
              title="Reset Floating Button Position"
              aria-label="Reset floating button position"
            >
              <RotateCcw size={14} />
            </button>
          )}

          {isFloating && onCloseFloating && (
            <button
              type="button"
              className="ai-ctrl-btn"
              onClick={onCloseFloating}
              title="Close Assistant"
              aria-label="Close AI Assistant"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </header>

      {!isConfigured && (
        <div className="ai-config-warning" role="alert">
          <AlertCircle size={15} />
          <span>
            <strong>Setup Needed:</strong> Add <code>GEMINI_API_KEY</code> to your backend environment variables to enable live AI responses.
          </span>
        </div>
      )}

      {/* Independently Scrollable Conversation Area */}
      <div className="ai-conversation-viewport" ref={messagesScrollRef}>
        <div className="ai-conversation-inner">
          {loadingHistory ? (
            <div className="ai-center-state">
              <Loader2 size={22} className="ai-spin" color="#0066CC" />
              <span>Loading your conversation...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="ai-welcome-state">
              <div className="ai-welcome-emblem">
                <img src="/logo/logo.jpeg" alt="PetLink" className="ai-welcome-logo" />
                <span className="ai-welcome-bot-chip">
                  <Bot size={13} />
                </span>
              </div>
              <h3>How can I help your companion today?</h3>
              <p>
                Ask about PetLink boarding shelters, store products, your pets’ vaccination records, order tracking, or everyday pet care in Pakistan.
              </p>

              <div className={`ai-starters-grid ${isFloating ? 'compact' : ''}`}>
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
                        <IconComp size={14} color="#0066CC" />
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
                        <Bot size={15} />
                      </div>
                    )}
                    <div className={`ai-bubble ${isUser ? 'user' : 'assistant'}`}>
                      <div className="ai-bubble-content">
                        {isUser ? msg.content : renderFormattedText(msg.content)}
                      </div>

                      {!isUser && (sources.length > 0 || (actions.length > 0 && onNavigateTarget)) && (
                        <div className="ai-meta-footer">
                          {sources.length > 0 && (
                            <div className="ai-sources-row">
                              {sources.map((src) => (
                                <span key={src} className="ai-source-chip">
                                  <Database size={10} />
                                  <span>{src}</span>
                                </span>
                              ))}
                            </div>
                          )}

                          {actions.length > 0 && onNavigateTarget && (
                            <div className="ai-actions-row">
                              {actions.map((act) => (
                                <button
                                  key={act.id}
                                  type="button"
                                  className="ai-action-chip"
                                  onClick={() => handleActionNav(act.target)}
                                >
                                  <span>{act.label}</span>
                                  <ArrowUpRight size={12} />
                                </button>
                              ))}
                            </div>
                          )}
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
                    <Bot size={15} />
                  </div>
                  <div className="ai-bubble assistant ai-typing-bubble">
                    <div className="ai-typing-dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </div>
                    <span>Checking live PetLink records...</span>
                  </div>
                </div>
              )}
              <div ref={endRef} />
            </div>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="ai-error-strip" role="alert">
          <AlertCircle size={14} />
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg('')} aria-label="Dismiss error">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Compact Sticky Composer */}
      <footer className="ai-composer-footer">
        <form
          className="ai-composer-box"
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
        >
          <textarea
            ref={textareaRef}
            className="ai-composer-input"
            rows={1}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask PetLink AI about shelters, store items, vaccines, or pet care..."
            disabled={sending}
          />
          <button
            type="submit"
            className="ai-send-btn"
            disabled={sending || !inputText.trim()}
            aria-label="Send message"
            title="Send (Enter)"
          >
            {sending ? <Loader2 size={16} className="ai-spin" /> : <Send size={15} />}
          </button>
        </form>

        <div className="ai-footnote-bar">
          <ShieldAlert size={12} className="ai-footnote-icon" />
          <span>Informational pet guidance only — not a veterinary diagnosis.</span>
          {onNavigateTarget && (
            <button
              type="button"
              className="ai-footnote-link"
              onClick={() => handleActionNav('clinics')}
            >
              Find Nearby Vets
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

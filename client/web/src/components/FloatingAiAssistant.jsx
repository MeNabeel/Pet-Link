import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bot, X } from 'lucide-react';
import AiAssistant from '../pages/AiAssistant';
import './FloatingAiAssistant.css';

const STORAGE_KEY = 'petlink_floating_ai_pos';
const BUTTON_SIZE = 58;
const EDGE_MARGIN = 14;
const DEFAULT_OFFSET_RIGHT = 24;
const DEFAULT_OFFSET_BOTTOM = 24;
const DRAG_THRESHOLD_PX = 6;

const clampPosition = (x, y) => {
  if (typeof window === 'undefined') return { x: 0, y: 0 };
  const maxX = Math.max(EDGE_MARGIN, window.innerWidth - BUTTON_SIZE - EDGE_MARGIN);
  const maxY = Math.max(EDGE_MARGIN, window.innerHeight - BUTTON_SIZE - EDGE_MARGIN);
  return {
    x: Math.min(Math.max(EDGE_MARGIN, x), maxX),
    y: Math.min(Math.max(EDGE_MARGIN, y), maxY)
  };
};

const getDefaultPosition = () => {
  if (typeof window === 'undefined') return { x: 24, y: 24 };
  return clampPosition(
    window.innerWidth - BUTTON_SIZE - DEFAULT_OFFSET_RIGHT,
    window.innerHeight - BUTTON_SIZE - DEFAULT_OFFSET_BOTTOM
  );
};

const loadSavedPosition = () => {
  if (typeof window === 'undefined') return { x: 24, y: 24 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.x === 'number' && typeof parsed?.y === 'number') {
        return clampPosition(parsed.x, parsed.y);
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return getDefaultPosition();
};

export default function FloatingAiAssistant({
  user,
  onNavigateTarget,
  onOpenFullPage,
  isFullPageActive = false
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [pos, setPos] = useState(() => loadSavedPosition());
  const [isDragging, setIsDragging] = useState(false);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800
  }));

  const dragRef = useRef({
    active: false,
    pointerId: null,
    startClientX: 0,
    startClientY: 0,
    originX: 0,
    originY: 0,
    moved: false
  });

  // Close floating panel automatically if user navigates to full AI Assistant page
  useEffect(() => {
    if (isFullPageActive && isOpen) {
      setIsOpen(false);
    }
  }, [isFullPageActive, isOpen]);

  // Keep button safely inside viewport on resize / orientation change
  useEffect(() => {
    const handleResize = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      setPos((prev) => clampPosition(prev.x, prev.y));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Close floating panel on Escape
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen]);

  const persistPosition = useCallback((nextPos) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextPos));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const handleResetPosition = useCallback(() => {
    const resetPos = getDefaultPosition();
    setPos(resetPos);
    persistPosition(resetPos);
  }, [persistPosition]);

  const handlePointerDown = (e) => {
    // Only respond to primary button / touch
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      originX: pos.x,
      originY: pos.y,
      moved: false
    };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.startClientX;
    const dy = e.clientY - dragRef.current.startClientY;

    if (!dragRef.current.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      dragRef.current.moved = true;
      setIsDragging(true);
    }

    if (dragRef.current.moved) {
      const clamped = clampPosition(dragRef.current.originX + dx, dragRef.current.originY + dy);
      setPos(clamped);
    }
  };

  const handlePointerUp = (e) => {
    if (!dragRef.current.active || dragRef.current.pointerId !== e.pointerId) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.pointerId = null;

    if (wasMoved) {
      setIsDragging(false);
      const dx = e.clientX - dragRef.current.startClientX;
      const dy = e.clientY - dragRef.current.startClientY;
      const finalPos = clampPosition(dragRef.current.originX + dx, dragRef.current.originY + dy);
      setPos(finalPos);
      persistPosition(finalPos);
    } else {
      setIsOpen((prev) => !prev);
    }
  };

  const handlePointerCancel = () => {
    dragRef.current.active = false;
    dragRef.current.pointerId = null;
    setIsDragging(false);
  };

  // Hide floating widget while already viewing the full-page AI Assistant
  if (isFullPageActive) return null;

  // Smart panel coordinates so it never clips off-screen on desktop/tablet
  const isMobileViewport = viewport.w <= 640;
  const panelWidth = Math.min(410, viewport.w - 24);
  const panelHeight = Math.min(590, viewport.h - 104);

  let panelStyle = {};
  if (!isMobileViewport) {
    // Prefer aligning panel to button's horizontal side, clamped safely
    const placeLeftOfCenter = pos.x + BUTTON_SIZE / 2 > viewport.w / 2;
    const rawLeft = placeLeftOfCenter ? pos.x + BUTTON_SIZE - panelWidth : pos.x;
    const panelLeft = Math.min(Math.max(12, rawLeft), Math.max(12, viewport.w - panelWidth - 12));

    // Prefer opening above button if there's space; otherwise below
    const spaceAbove = pos.y - 12;
    const spaceBelow = viewport.h - (pos.y + BUTTON_SIZE) - 12;
    let panelTop;
    if (spaceAbove >= panelHeight || spaceAbove >= spaceBelow) {
      panelTop = Math.max(12, pos.y - panelHeight - 12);
    } else {
      panelTop = Math.min(viewport.h - panelHeight - 12, pos.y + BUTTON_SIZE + 12);
    }

    panelStyle = {
      width: `${panelWidth}px`,
      height: `${panelHeight}px`,
      left: `${panelLeft}px`,
      top: `${panelTop}px`
    };
  }

  return (
    <div className="floating-ai-root">
      {/* Mobile subtle backdrop when floating sheet is open */}
      {isOpen && isMobileViewport && (
        <div
          className="floating-ai-mobile-backdrop"
          onClick={() => setIsOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Floating AI Chat Panel */}
      {isOpen && (
        <section
          className={`floating-ai-panel ${isMobileViewport ? 'mobile-sheet' : ''}`}
          style={panelStyle}
          role="dialog"
          aria-label="PetLink AI Assistant"
        >
          <AiAssistant
            user={user}
            variant="floating"
            onNavigateTarget={onNavigateTarget}
            onExpandToFullPage={() => {
              setIsOpen(false);
              if (onOpenFullPage) onOpenFullPage();
            }}
            onResetFloatingPosition={handleResetPosition}
            onCloseFloating={() => setIsOpen(false)}
          />
        </section>
      )}

      {/* Draggable Circular PetLink AI Floating Button */}
      <button
        type="button"
        className={`floating-ai-fab ${isDragging ? 'dragging' : ''} ${isOpen ? 'open' : ''}`}
        style={{
          left: `${pos.x}px`,
          top: `${pos.y}px`
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        aria-label={isOpen ? 'Close PetLink AI Assistant' : 'Open PetLink AI Assistant (Drag to move)'}
        title="PetLink AI Assistant — Click to chat, drag to reposition"
      >
        <span className="floating-ai-glow-ring" aria-hidden="true" />
        <span className="floating-ai-logo-circle">
          {isOpen ? (
            <X size={22} color="#0066CC" strokeWidth={2.5} />
          ) : (
            <img src="/logo/logo.jpeg" alt="PetLink AI" className="floating-ai-logo-img" draggable={false} />
          )}
        </span>
        {!isOpen && (
          <span className="floating-ai-bot-indicator" aria-hidden="true">
            <Bot size={11} />
          </span>
        )}
      </button>
    </div>
  );
}

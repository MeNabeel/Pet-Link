import React, { useState, useEffect } from 'react';
import { CheckCircle2, AlertTriangle, Info, XCircle, X } from 'lucide-react';
import { TOAST_EVENT_NAME } from '../utils/toast';
import './ToastContainer.css';

const ICON_MAP = {
  success: CheckCircle2,
  error: XCircle,
  warning: AlertTriangle,
  info: Info
};

export default function ToastContainer() {
  const [toasts, setToasts] = useState([]);

  useEffect(() => {
    const handleToast = (e) => {
      const detail = e.detail;
      if (!detail || !detail.message) return;

      setToasts(prev => [...prev.slice(-3), detail]);

      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== detail.id));
      }, 4200);
    };

    window.addEventListener(TOAST_EVENT_NAME, handleToast);
    return () => window.removeEventListener(TOAST_EVENT_NAME, handleToast);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="pl-toast-stack" aria-live="polite" role="status">
      {toasts.map((t) => {
        const IconComp = ICON_MAP[t.type] || Info;
        return (
          <div key={t.id} className={`pl-toast-item ${t.type || 'info'}`}>
            <div className="pl-toast-icon">
              <IconComp size={16} />
            </div>
            <div className="pl-toast-body">
              {t.title && <div className="pl-toast-title">{t.title}</div>}
              <div className="pl-toast-msg">{t.message}</div>
            </div>
            <button
              type="button"
              className="pl-toast-close"
              aria-label="Dismiss notification"
              onClick={() => setToasts(prev => prev.filter(item => item.id !== t.id))}
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
}

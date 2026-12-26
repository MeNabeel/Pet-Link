const TOAST_EVENT = 'petlink_toast_emit';

const emitToast = (type, message, title = '') => {
  if (!message) return;
  window.dispatchEvent(
    new CustomEvent(TOAST_EVENT, {
      detail: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        type,
        title,
        message: String(message)
      }
    })
  );
};

export const toast = {
  success: (message, title = 'Success') => emitToast('success', message, title),
  error: (message, title = 'Error') => emitToast('error', message, title),
  warning: (message, title = 'Notice') => emitToast('warning', message, title),
  info: (message, title = 'Info') => emitToast('info', message, title)
};

export const TOAST_EVENT_NAME = TOAST_EVENT;

// Toast notifications in React (toast.css applies unchanged). One region per createToast(); the
// management console shares one through sharedToast() so every surface announces in the same place.
import { useEffect } from 'react';
import { createRoot } from 'react-dom/client';

const ICONS = { success: '✓', error: '×', warning: '!', info: 'i' };
const DEFAULT_DURATION = 5000;
const MAX_TOASTS = 4;
// Every toast shows a bold title over its message. A caller that passes only a
// message (older call sites) gets a title derived from the type.
export const TOAST_TITLES = { success: 'Thành công', error: 'Không thể hoàn tất thao tác', warning: 'Cần chú ý', info: 'Thông báo' };
const TOAST_TYPES = Object.keys(TOAST_TITLES);

function Toast({ toast, dismiss, remove }) {
  const { id, type, title, message, onClick, duration, leaving } = toast;
  useEffect(() => {
    if (leaving || !(duration > 0)) return undefined;
    const timer = setTimeout(() => dismiss(id), duration);
    return () => clearTimeout(timer);
  }, [leaving]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!leaving) return undefined;
    // Fallback for browsers that skip the animation.
    const timer = setTimeout(() => remove(id), 400);
    return () => clearTimeout(timer);
  }, [leaving]); // eslint-disable-line react-hooks/exhaustive-deps
  const click = onClick ? event => { if (event.target.closest('.dusko-toast__close')) return; onClick(); dismiss(id); } : undefined;
  return (
    <div className={`dusko-toast dusko-toast--${type}${onClick ? ' dusko-toast--actionable' : ''}${leaving ? ' dusko-toast--leaving' : ''}`}
      role={type === 'error' ? 'alert' : 'status'} aria-live={type === 'error' ? 'assertive' : 'polite'} onClick={click}
      onAnimationEnd={leaving ? () => remove(id) : undefined}>
      <span className="dusko-toast__icon" aria-hidden="true">{ICONS[type] || ICONS.info}</span>
      <div className="dusko-toast__body">{title ? <strong className="dusko-toast__title">{title}</strong> : null}{message ? <p className="dusko-toast__message">{message}</p> : null}</div>
      <button type="button" className="dusko-toast__close" aria-label="Đóng thông báo" onClick={() => dismiss(id)}>×</button>
    </div>
  );
}

/**
 * Lightweight toast notifications: show({title, message, type, duration, onClick}) or show('text'),
 * plus success/error/warning/info(title, message, options) and dismiss() for all.
 */
export function createToast() {
  const host = document.createElement('div');
  host.className = 'dusko-toast-stack';
  host.setAttribute('role', 'region');
  host.setAttribute('aria-label', 'Thông báo');
  document.body.appendChild(host);
  const root = createRoot(host);
  let toasts = [], next = 0;
  const draw = () => root.render(toasts.map(toast => <Toast key={toast.id} toast={toast} dismiss={dismiss} remove={remove} />));
  function update(list) { toasts = list; draw(); }
  function dismiss(id) { if (toasts.some(t => t.id === id && !t.leaving)) update(toasts.map(t => t.id === id ? { ...t, leaving: true } : t)); }
  function remove(id) { if (toasts.some(t => t.id === id)) update(toasts.filter(t => t.id !== id)); }

  function show(input = {}) {
    // Backward compatible: show('text') is an info message with a derived title.
    const options = typeof input === 'string' ? { message: input } : input || {};
    let { title, message } = options;
    const type = TOAST_TYPES.includes(options.type) ? options.type : 'info';
    // Errors stay until the user has had time to read them.
    const duration = options.duration ?? (type === 'error' ? 8000 : DEFAULT_DURATION);
    if (!title && !message) return null;
    if (!title) title = TOAST_TITLES[type];
    // Keep the stack short so a busy table cannot bury the screen in notices.
    update([...toasts, { id: ++next, type, title, message, onClick: options.onClick, duration, leaving: false }].slice(-MAX_TOASTS));
    return next;
  }

  return {
    show,
    success: (title, message, options) => show({ title, message, type: 'success', ...options }),
    error: (title, message, options) => show({ title, message, type: 'error', ...options }),
    warning: (title, message, options) => show({ title, message, type: 'warning', ...options }),
    info: (title, message, options) => show({ title, message, type: 'info', ...options }),
    dismiss: () => update(toasts.map(t => ({ ...t, leaving: true }))),
  };
}

let shared = null;

/**
 * The console runs several surfaces at once (shell actions, the service workspace, live notices);
 * they share one instance so every surface announces through the same region.
 */
export function sharedToast() {
  if (!shared) shared = createToast();
  return shared;
}

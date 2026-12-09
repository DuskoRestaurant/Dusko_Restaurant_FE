import './toast.css';

const ICONS = { success: '✓', error: '×', warning: '!', info: 'i' };
const DEFAULT_DURATION = 5000;
// Every toast shows a bold title over its message. A caller that passes only a
// message (older call sites) gets a title derived from the type.
export const TOAST_TITLES = { success: 'Thành công', error: 'Không thể hoàn tất thao tác', warning: 'Cần chú ý', info: 'Thông báo' };
const TOAST_TYPES = Object.keys(TOAST_TITLES);

/**
 * Lightweight toast notifications.
 *
 * The same component is mounted by the customer menu, the staff app and the
 * management console so a "staff called" notice looks the same everywhere.
 * Class names are namespaced because the console already ships its own `.toast`.
 */
export function createToast({ container } = {}) {
  const host = container || (() => {
    const element = document.createElement('div');
    element.className = 'dusko-toast-stack';
    element.setAttribute('role', 'region');
    element.setAttribute('aria-label', 'Thông báo');
    document.body.appendChild(element);
    return element;
  })();

  const timers = new WeakMap();

  function dismiss(element) {
    const timer = timers.get(element);
    if (timer) { clearTimeout(timer); timers.delete(element); }
    element.classList.add('dusko-toast--leaving');
    const remove = () => element.remove();
    element.addEventListener('animationend', remove, { once: true });
    // Fallback for browsers that skip the animation.
    setTimeout(remove, 400);
  }

  function show(input = {}) {
    // Backward compatible: show('text') is an info message with a derived title.
    const options = typeof input === 'string' ? { message: input } : input || {};
    const { onClick } = options;
    let { title, message } = options;
    const type = TOAST_TYPES.includes(options.type) ? options.type : 'info';
    // Errors stay until the user has had time to read them.
    const duration = options.duration ?? (type === 'error' ? 8000 : DEFAULT_DURATION);
    if (!title && !message) return null;
    if (!title) title = TOAST_TITLES[type];
    const element = document.createElement('div');
    element.className = `dusko-toast dusko-toast--${type}`;
    element.setAttribute('role', type === 'error' ? 'alert' : 'status');
    element.setAttribute('aria-live', type === 'error' ? 'assertive' : 'polite');
    element.innerHTML = `<span class="dusko-toast__icon" aria-hidden="true">${ICONS[type] || ICONS.info}</span>`
      + `<div class="dusko-toast__body">${title ? '<strong class="dusko-toast__title"></strong>' : ''}${message ? '<p class="dusko-toast__message"></p>' : ''}</div>`
      + `<button type="button" class="dusko-toast__close" aria-label="Đóng thông báo">×</button>`;
    // Text is assigned as text content so menu or table names can never inject markup.
    if (title) element.querySelector('.dusko-toast__title').textContent = title;
    if (message) element.querySelector('.dusko-toast__message').textContent = message;
    element.querySelector('.dusko-toast__close').onclick = () => dismiss(element);
    if (onClick) {
      element.classList.add('dusko-toast--actionable');
      element.onclick = event => {
        if (event.target.closest('.dusko-toast__close')) return;
        onClick();
        dismiss(element);
      };
    }
    host.appendChild(element);
    // Keep the stack short so a busy table cannot bury the screen in notices.
    while (host.children.length > 4) host.firstElementChild?.remove();
    if (duration > 0) timers.set(element, setTimeout(() => dismiss(element), duration));
    return element;
  }

  return {
    show,
    success: (title, message, options) => show({ title, message, type: 'success', ...options }),
    error: (title, message, options) => show({ title, message, type: 'error', ...options }),
    warning: (title, message, options) => show({ title, message, type: 'warning', ...options }),
    info: (title, message, options) => show({ title, message, type: 'info', ...options }),
    dismiss: () => { [...host.children].forEach(dismiss); },
  };
}

let shared = null;

/**
 * The console runs several surfaces at once (shell actions, the service
 * workspace, live notices). They used to each build their own stack, which put
 * three independent notification regions on one page — inconsistent ordering
 * and no single live region for a screen reader to follow. This hands out one
 * instance so every surface announces through the same region.
 */
export function sharedToast() {
  if (!shared) shared = createToast();
  return shared;
}

import './confirm-dialog.css';
import { escapeHtml as e } from './escape-html.js';

// Shared confirmation popup. A centred card with a round tone badge, a large
// title, a short description and optional blocks: an info box listing the
// consequences, a details box of label/value rows, a required reason and any
// extra fields (such as an Authenticator code). The two footer buttons are
// equal width; the confirm button is teal, red for danger, amber for warning.
const TONES = ['primary', 'warning', 'danger'];
const BADGES = {
  primary: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  warning: '<path d="M12 8v5 M12 16.5v.5"/><path d="M10.3 3.9L2.6 17.3A2 2 0 0 0 4.3 20.3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  danger: '<path d="M12 7v6 M12 16.5v.5"/>',
};
const check = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
let sequence = 0;

export function confirmBodyHtml({
  tone = 'primary', title = 'Xác nhận thao tác', message = '', info = null, details = [],
  reason = null, fieldsHtml = '', confirmLabel = 'Xác nhận', cancelLabel = 'Hủy', errorClass = '', id = `app-confirm-${++sequence}`,
} = {}) {
  const variant = TONES.includes(tone) ? tone : 'primary';
  const infoHtml = info ? `<div class="app-confirm__info app-confirm__info--${variant}">${info.title ? `<strong>${e(info.title)}</strong>` : ''}<ul>${(info.items || []).map(item => `<li>${check}<span>${e(item)}</span></li>`).join('')}</ul></div>` : '';
  const detailsHtml = details.length ? `<dl class="app-confirm__details">${details.map(([label, value]) => `<div><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`).join('')}</dl>` : '';
  const max = reason?.maxLength || 500;
  const reasonHtml = reason ? `<label class="app-confirm__field app-confirm__reason"><span>${e(reason.label || 'Lý do')}${reason.required ? ' <b aria-hidden="true">*</b>' : ''}</span><textarea name="reason" rows="3" maxlength="${max}" ${reason.required ? 'required aria-required="true"' : ''} placeholder="${e(reason.placeholder || '')}"></textarea><small class="app-confirm__counter" aria-live="polite">0/${max}</small></label>` : '';
  return `<form class="app-confirm__body app-confirm__body--${variant}" novalidate>`
    + `<span class="app-confirm__badge app-confirm__badge--${variant}" aria-hidden="true"><svg viewBox="0 0 24 24">${BADGES[variant]}</svg></span>`
    + `<h2 class="app-confirm__title" id="${id}-title">${e(title)}</h2>`
    + (message ? `<p class="app-confirm__message">${e(message)}</p>` : '')
    + infoHtml + detailsHtml + reasonHtml + fieldsHtml
    + `<div class="app-confirm__error ui-alert ui-alert--danger ${e(errorClass)}" role="alert" hidden><strong class="ui-alert__title">Chưa thể tiếp tục</strong><p class="ui-alert__message"></p></div>`
    + `<div class="app-confirm__actions"><button type="button" class="app-confirm__button app-confirm__button--cancel" data-confirm="cancel">${e(cancelLabel)}</button><button type="submit" class="app-confirm__button app-confirm__button--${variant}" data-confirm="accept">${e(confirmLabel)}</button></div>`
    + '</form>';
}

// Show an inline error inside an open popup (title + message).
export function showConfirmError(root, message, title = 'Chưa thể tiếp tục') {
  const box = root.querySelector('.app-confirm__error'); if (!box) return;
  box.querySelector('.ui-alert__title').textContent = title;
  box.querySelector('.ui-alert__message').textContent = message;
  box.hidden = !message;
}

let activeDialog = null;

/**
 * Ask for confirmation. Resolves true when confirmed, false when cancelled.
 * Backward compatible with { title, message, confirmLabel, cancelLabel, danger }.
 * New options: tone, info, details, reason ({ label, required, maxLength }),
 * and onConfirm(values) — an async step run with a loading state; when it
 * throws, the popup stays open and shows the error inline.
 */
export function confirmDialog({
  title = 'Xác nhận thao tác',
  message = 'Bạn có chắc muốn tiếp tục?',
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  danger = false,
  tone = danger ? 'danger' : 'primary',
  info = null,
  details = [],
  reason = null,
  onConfirm = null,
} = {}) {
  if (activeDialog) return Promise.resolve(false);

  return new Promise(resolve => {
    const dialog = document.createElement('dialog');
    const id = `app-confirm-${++sequence}`;
    dialog.className = `app-confirm app-confirm--${TONES.includes(tone) ? tone : 'primary'}`;
    dialog.setAttribute('aria-labelledby', `${id}-title`);
    dialog.innerHTML = confirmBodyHtml({ tone, title, message, info, details, reason, confirmLabel, cancelLabel, id });
    const form = dialog.querySelector('form'), accept = dialog.querySelector('[data-confirm="accept"]');
    const textarea = form.elements.reason, counter = form.querySelector('.app-confirm__counter');
    let result = false, busy = false;

    const validate = (show = false) => {
      if (!textarea) return true;
      const valid = !reason.required || textarea.value.trim().length > 0;
      counter.textContent = `${textarea.value.length}/${textarea.maxLength}`;
      textarea.closest('.app-confirm__field').classList.toggle('is-invalid', show && !valid);
      if (show && !valid) showConfirmError(form, `Vui lòng nhập ${String(reason.label || 'lý do').toLowerCase()} trước khi tiếp tục.`, 'Thiếu thông tin bắt buộc');
      else if (valid) showConfirmError(form, '');
      accept.disabled = busy || !valid;
      return valid;
    };
    const finish = value => { if (!dialog.open || busy) return; result = value; dialog.close(); };

    textarea?.addEventListener('input', () => validate(true));
    textarea?.addEventListener('blur', () => validate(true));
    dialog.querySelector('[data-confirm="cancel"]').addEventListener('click', () => finish(false));
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
    dialog.addEventListener('click', event => { if (event.target === dialog) finish(false); });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (busy || !validate(true)) return;
      if (!onConfirm) { finish(true); return; }
      busy = true; accept.disabled = true; accept.classList.add('is-loading'); accept.setAttribute('aria-busy', 'true');
      try { await onConfirm({ reason: textarea?.value.trim() || '' }); busy = false; finish(true); }
      catch (error) { busy = false; showConfirmError(form, error?.message || 'Thao tác chưa hoàn tất. Vui lòng thử lại.', 'Không thể hoàn tất thao tác'); }
      finally { accept.classList.remove('is-loading'); accept.removeAttribute('aria-busy'); if (dialog.open) validate(); }
    });
    dialog.addEventListener('close', () => {
      activeDialog = null;
      dialog.remove();
      resolve(result);
    }, { once: true });

    activeDialog = dialog;
    document.body.append(dialog);
    validate();
    dialog.showModal();
    (textarea || dialog.querySelector('[data-confirm="cancel"]')).focus();
  });
}

// Shared confirmation popup (React; styles in confirm-dialog.css). A compact card: a tone icon beside
// the title and a short message, then optional blocks: an info box listing the consequences, a details
// box of label/value rows and extra fields (such as an Authenticator code). Cancel and the confirm
// button sit bottom-right (two equal buttons on phones); the confirm button is teal, red for danger,
// amber for warning. Create / edit forms use DialogFrame.jsx instead.
import { useRef } from 'react';
import { ModalDialog, openDialog } from './dialog.jsx';

export const CONFIRM_TONES = ['primary', 'warning', 'danger'];
const BADGES = {
  primary: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  warning: <><path d="M12 8v5 M12 16.5v.5" /><path d="M10.3 3.9L2.6 17.3A2 2 0 0 0 4.3 20.3h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" /></>,
  danger: <path d="M12 7v6 M12 16.5v.5" />,
};
const Check = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
let sequence = 0;
export const confirmId = () => `app-confirm-${++sequence}`;

/**
 * The popup's form. error: {title, message} shows the inline alert; children are extra fields
 * placed before it; accept carries extra props of the confirm button (disabled, aria-busy…).
 */
export function ConfirmBody({
  tone = 'primary', title = 'Xác nhận thao tác', message = '', info = null, details = [], children = null,
  confirmLabel = 'Xác nhận', cancelLabel = 'Hủy', errorClass = '', id, error = null, accept = {}, cancel = {}, formRef, onSubmit, onInput, onChange,
}) {
  const variant = CONFIRM_TONES.includes(tone) ? tone : 'primary';
  return (
    <form className={`app-confirm__body app-confirm__body--${variant}`} noValidate ref={formRef} onSubmit={onSubmit} onInput={onInput} onChange={onChange}>
      <span className={`app-confirm__badge app-confirm__badge--${variant}`} aria-hidden="true"><svg viewBox="0 0 24 24">{BADGES[variant]}</svg></span>
      <div className="app-confirm__heading"><h2 className="app-confirm__title" id={`${id}-title`}>{title}</h2>
        {message ? <p className="app-confirm__message">{message}</p> : null}</div>
      {info ? <div className={`app-confirm__info app-confirm__info--${variant}`}>{info.title ? <strong>{info.title}</strong> : null}<ul>{(info.items || []).map((item, index) => <li key={index}><Check /><span>{item}</span></li>)}</ul></div> : null}
      {details.length ? <dl className="app-confirm__details">{details.map(([label, value], index) => <div key={index}><dt>{label}</dt><dd>{value}</dd></div>)}</dl> : null}
      {children}
      <div className={`app-confirm__error ui-alert ui-alert--danger ${errorClass}`} role="alert" hidden={!error?.message}><strong className="ui-alert__title">{error?.title || 'Chưa thể tiếp tục'}</strong><p className="ui-alert__message">{error?.message || ''}</p></div>
      <div className="app-confirm__actions"><button type="button" className="app-confirm__button app-confirm__button--cancel" data-confirm="cancel" {...cancel}>{cancelLabel}</button><button type="submit" className={`app-confirm__button app-confirm__button--${variant}`} data-confirm="accept" {...accept}>{confirmLabel}</button></div>
    </form>
  );
}

function ConfirmPopup({ dispose, options, resolve }) {
  const ref = useRef(null), result = useRef(false), id = useRef(confirmId()).current;
  const tone = CONFIRM_TONES.includes(options.tone) ? options.tone : 'primary';
  const finish = value => { if (!ref.current?.open) return; result.current = value; ref.current.close(); };
  return (
    <ModalDialog dialogRef={ref} className={`app-confirm app-confirm--${tone}`} aria-labelledby={`${id}-title`} focus="[data-confirm=cancel]"
      onClose={() => { activeDialog = false; dispose(); resolve(result.current); }} onClick={event => { if (event.target === ref.current) finish(false); }}>
      <ConfirmBody {...options} tone={tone} id={id} cancel={{ onClick: () => finish(false) }} onSubmit={event => { event.preventDefault(); finish(true); }} />
    </ModalDialog>
  );
}

let activeDialog = false;

/**
 * Ask for confirmation. Resolves true when confirmed, false when cancelled (or when another
 * confirmation is already open). Options: title, message, confirmLabel, cancelLabel, danger, tone,
 * info ({title, items}) and details ([label, value] rows).
 */
export function confirmDialog({
  title = 'Xác nhận thao tác', message = 'Bạn có chắc muốn tiếp tục?', confirmLabel = 'Xác nhận', cancelLabel = 'Hủy',
  danger = false, tone = danger ? 'danger' : 'primary', info = null, details = [],
} = {}) {
  if (activeDialog) return Promise.resolve(false);
  activeDialog = true;
  return new Promise(resolve => {
    openDialog(dispose => <ConfirmPopup dispose={dispose} resolve={resolve} options={{ title, message, confirmLabel, cancelLabel, tone, info, details }} />);
  });
}

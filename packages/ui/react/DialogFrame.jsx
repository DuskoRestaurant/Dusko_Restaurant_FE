// Shared frame of every create / edit popup: a header with the title and a close button, a body
// that scrolls on its own and a footer with Cancel and the main action, always in view.
// On phones (≤ 560 px) the popup becomes a bottom sheet. Styles: components/dialog.css.
import { useLayoutEffect, useRef, useState } from 'react';
import { ModalDialog } from './dialog.jsx';
import '../components/dialog.css';

let sequence = 0;
const nextId = () => `ui-dialog-${++sequence}`;
export const DIALOG_SIZES = ['sm', 'md', 'lg'];
const CloseIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>;

/**
 * title, size (sm 440 · md 560 · lg 760), tone of the main button (primary | danger | warning),
 * onSubmit (the panel is then a <form>; without it, a <div> that may hold its own form), submitLabel, submitDisabled, pending (locks closing, shows "Đang lưu…"),
 * error (a message string shown above the footer), footer (replaces the default buttons),
 * summary ([label, value] rows) with summaryFirst to show it before the fields.
 */
export function DialogFrame({
  dialogRef, className = '', formClassName = '', title, size = 'md', tone = 'primary', onClose, onSubmit, validate = true,
  submitLabel = 'Lưu', submitDisabled = false, pending = false, pendingLabel = 'Đang lưu…', cancelLabel = 'Hủy', error = '', errorRef,
  footer, summary = [], summaryFirst = false, message = '', focus, label, children, ...props
}) {
  const own = useRef(null), ref = dialogRef || own, id = useRef(nextId()).current;
  const close = () => { if (!pending && ref.current?.open) ref.current.close(); };
  const variant = ['danger', 'warning'].includes(tone) ? tone : 'primary';
  // Without a submit action the panel is a plain block, so a popup may hold its own form.
  const Panel = onSubmit ? 'form' : 'div';
  // Start on the first field; a popup without fields focuses its body, not the close button.
  useLayoutEffect(() => {
    if (focus) return;
    const body = ref.current?.querySelector('.ui-dialog__body');
    (body?.querySelector('input:not([type=hidden]):not([disabled]),select:not([disabled]),textarea:not([disabled])') || body)?.focus({ preventScroll: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = summary.length ? <dl className="ui-dialog__summary">{summary.map(([name, value], index) => <div key={index}><dt>{name}</dt><dd>{value}</dd></div>)}</dl> : null;
  return (
    <ModalDialog dialogRef={ref} focus={focus} className={`ui-dialog ui-dialog--${DIALOG_SIZES.includes(size) ? size : 'md'}${className ? ` ${className}` : ''}`}
      aria-labelledby={label ? undefined : `${id}-title`} aria-label={label} onClose={onClose}
      onCancel={event => { if (pending) event.preventDefault(); }} onClick={event => { if (event.target === ref.current) close(); }} {...props}>
      <Panel className={`ui-dialog__panel${formClassName ? ` ${formClassName}` : ''}`} {...(onSubmit ? { noValidate: !validate || undefined, onSubmit: event => { event.preventDefault(); if (!pending && !submitDisabled) onSubmit(event); } } : {})}>
        <header className="ui-dialog__header">
          <h2 className="ui-dialog__title" id={`${id}-title`}>{title}</h2>
          <button type="button" className="ui-dialog__close" data-close="" aria-label="Đóng" disabled={pending} onClick={close}><CloseIcon /></button>
        </header>
        <div className="ui-dialog__body" tabIndex={-1}>
          {message ? <p className="ui-dialog__message">{message}</p> : null}
          {summaryFirst ? rows : null}
          {children}
          {summaryFirst ? null : rows}
          <div className="ui-dialog__error ui-alert ui-alert--danger" role="alert" ref={errorRef} hidden={!error}><p className="ui-alert__message">{error}</p></div>
        </div>
        <footer className="ui-dialog__footer">
          {footer ?? <>
            <button type="button" className="ui-dialog__button ui-dialog__button--cancel" data-confirm="cancel" disabled={pending} onClick={close}>{cancelLabel}</button>
            {onSubmit ? <button type="submit" className={`ui-dialog__button ui-dialog__button--${variant}`} data-confirm="accept" disabled={pending || submitDisabled} aria-busy={pending || undefined}>{pending ? pendingLabel : submitLabel}</button> : null}
          </>}
        </footer>
      </Panel>
    </ModalDialog>
  );
}

/** A labelled control: <Field label="Tên bàn" required><input …/></Field>. wide spans both columns of .ui-form-grid. */
export function Field({ label, required = false, wide = false, className = '', children, ...props }) {
  return (
    <label className={`ui-field${wide ? ' ui-field--wide' : ''}${className ? ` ${className}` : ''}`} {...props}>
      <span className="ui-field__label">{label}{required ? <b className="ui-field__required" aria-hidden="true">*</b> : null}</span>
      {children}
    </label>
  );
}

/** A checkbox row with its label on the right. */
export function CheckField({ label, wide = true, className = '', ...input }) {
  return <label className={`ui-check${wide ? ' ui-field--wide' : ''}${className ? ` ${className}` : ''}`}><input type="checkbox" {...input} /><span>{label}</span></label>;
}

/** File picker with a Vietnamese button and the chosen file's name (the native one follows the browser's language). */
export function FileField({ label, name, accept, required = false, wide = true, buttonLabel = 'Chọn tệp', emptyLabel = 'Chưa chọn tệp', inputRef, onChange, ...props }) {
  const [file, setFile] = useState('');
  return (
    <Field label={label} required={required} wide={wide} className="ui-file">
      <span className="ui-file__control">
        <input className="ui-file__input" type="file" name={name} accept={accept} required={required || undefined} ref={inputRef}
          onChange={event => { setFile(event.target.files?.[0]?.name || ''); onChange?.(event); }} {...props} />
        <span className="ui-file__button" aria-hidden="true">{buttonLabel}</span>
        <span className={`ui-file__name${file ? '' : ' is-empty'}`}>{file || emptyLabel}</span>
      </span>
    </Field>
  );
}

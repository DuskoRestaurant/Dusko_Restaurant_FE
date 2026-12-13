// Shared page for long create / edit forms split into steps (dish, promotion…): a title with a back
// button, a step bar, the current step's fields and a footer with Quay lại, Lưu nháp and Tiếp tục.
// The last step's button saves for real (the page asks for confirmation); a draft is saved without asking.
// Steps already reached (or every step, when editing) can be opened from the step bar.
import '../components/step-page.css';
import { useEffect } from 'react';

const Back = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>;
const Tick = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;

/**
 * steps: [{ key, label }]; current: index; reached: highest index the user may open from the step bar;
 * onStep(index); onBack() leaves the page; onPrev / onNext move between steps; onDraft saves a draft
 * (omit to hide the button); onFinish runs on the last step; busy: 'draft' | 'finish' | '' while saving;
 * error: message shown above the footer; dirty: warn before the tab closes with unsaved changes.
 */
export function StepPage({
  title, steps, current, reached = current, onStep, onBack, onPrev, onNext, onDraft, onFinish,
  finishLabel = 'Lưu và áp dụng', nextLabel = 'Tiếp tục', draftLabel = 'Lưu nháp', busy = '', error = '', dirty = false, status = null, children,
}) {
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = event => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const last = current === steps.length - 1;
  return (
    <section className="ui-step-page" aria-labelledby="ui-step-page-title">
      <header className="ui-step-page__head">
        <button type="button" className="ui-step-page__back" aria-label="Quay lại danh sách" data-step-back="" onClick={onBack}><Back /></button>
        <h1 id="ui-step-page-title">{title}</h1>
        {status}
      </header>
      <div className="ui-step-page__card">
        <ol className="ui-steps" aria-label="Các bước">
          {steps.map((step, index) => {
            const state = index < current ? 'done' : index === current ? 'current' : 'todo';
            const open = index !== current && index <= reached;
            return (
              <li key={step.key} className={`ui-steps__item is-${state}`} aria-current={index === current ? 'step' : undefined}>
                <button type="button" data-step={step.key} disabled={!open || Boolean(busy)} onClick={() => onStep?.(index)}>
                  <span className="ui-steps__dot">{state === 'done' ? <Tick /> : index + 1}</span>
                  <span className="ui-steps__label">{step.label}</span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="ui-step-page__body">{children}</div>
        <div className="ui-step-page__error ui-alert ui-alert--danger" role="alert" hidden={!error}><p className="ui-alert__message">{error}</p></div>
        <footer className="ui-step-page__foot">
          <button type="button" className="ui-step-page__button ui-step-page__button--ghost" data-step-prev="" disabled={Boolean(busy)} onClick={current === 0 ? onBack : onPrev}>{current === 0 ? 'Hủy' : 'Quay lại'}</button>
          <span className="ui-step-page__spacer" />
          {onDraft ? <button type="button" className="ui-step-page__button ui-step-page__button--secondary" data-step-draft="" disabled={Boolean(busy)} aria-busy={busy === 'draft' || undefined} onClick={onDraft}>{busy === 'draft' ? 'Đang lưu…' : draftLabel}</button> : null}
          <button type="button" className="ui-step-page__button ui-step-page__button--primary" data-step-next={last ? 'finish' : 'next'} disabled={Boolean(busy)} aria-busy={busy === 'finish' || undefined}
            onClick={last ? onFinish : onNext}>{last ? (busy === 'finish' ? 'Đang lưu…' : finishLabel) : nextLabel}</button>
        </footer>
      </div>
    </section>
  );
}

/** A labelled step section inside the body, with an optional action on the right (such as "+ Thêm"). */
export function StepSection({ title, action = null, children }) {
  return (
    <section className="ui-step-section">
      {title || action ? <div className="ui-step-section__head">{title ? <h2>{title}</h2> : <span />}{action}</div> : null}
      {children}
    </section>
  );
}

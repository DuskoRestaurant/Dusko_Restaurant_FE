import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './filters.css';

export function FilterSelect({ label, className = '', children, ...props }) {
  return <select className={`ui-filter-select ${className}`} aria-label={label} {...props}>{children}</select>;
}

export function ClearFiltersButton({ className = '', ...props }) {
  return <button type="button" className={`mod-clear ui-clear-filters ${className}`} {...props}>Xóa bộ lọc</button>;
}

const pad = n => String(n).padStart(2, '0');
const iso = date => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const parse = value => { const [y, m, d] = value.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const display = value => value ? value.split('-').reverse().join('/') : '';
const today = () => iso(new Date());
const longDate = date => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full' }).format(date);
const CalendarIcon = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h14v16H5z M8 3v4 M16 3v4 M5 10h14" /></svg>;

/** One visible control; hidden ISO fields preserve form submission and engine integrations.
 * Draft selection is committed atomically on Apply; Cancel/Escape leaves the filter alone.
 */
export function DateRangeField({ value, defaultValue = { from: '', to: '' }, onChange, label = 'Khoảng ngày', fromId, toId, fromName, toName, disabled = false, required = false, clearable = false, className = '' }) {
  const [internal, setInternal] = useState(defaultValue);
  const range = value ?? internal;
  const [draft, setDraft] = useState(range), [choosingEnd, setChoosingEnd] = useState(false);
  const [month, setMonth] = useState(() => parse(range.from || today()));
  const [opened, setOpened] = useState(false);
  const dialog = useRef(null), trigger = useRef(null);
  const id = useId();
  useEffect(() => {
    if (opened) {
      dialog.current.showModal();
      dialog.current.querySelector('[tabindex="0"]')?.focus();
    }
  }, [opened]);
  const commit = next => { if (value === undefined) setInternal(next); onChange?.(next); };
  const close = () => { dialog.current?.close(); setOpened(false); trigger.current?.focus(); };
  const open = () => {
    if (disabled) return;
    setDraft(range); setChoosingEnd(false); setMonth(parse(range.from || today()));
    setOpened(true);
  };
  const shift = n => setMonth(date => new Date(date.getFullYear(), date.getMonth() + n, 1, 12));
  const choose = day => {
    if (!choosingEnd) { setDraft({ from: day, to: '' }); setChoosingEnd(true); }
    else { setDraft(day < draft.from ? { from: day, to: draft.from } : { from: draft.from, to: day }); setChoosingEnd(false); }
  };
  const focusDay = date => {
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1, 12));
    requestAnimationFrame(() => dialog.current?.querySelector(`[data-day="${iso(date)}"]`)?.focus());
  };
  const keyDay = (event, date) => {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -((date.getDay() + 6) % 7), End: 6 - ((date.getDay() + 6) % 7) }[event.key];
    if (delta !== undefined) { event.preventDefault(); const next = new Date(date); next.setDate(next.getDate() + delta); focusDay(next); }
    if (event.key === 'PageUp' || event.key === 'PageDown') { event.preventDefault(); focusDay(new Date(date.getFullYear(), date.getMonth() + (event.key === 'PageUp' ? -1 : 1), 1, 12)); }
  };
  const first = new Date(month.getFullYear(), month.getMonth(), 1, 12);
  const offset = (first.getDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i - offset + 1, 12));
  const focusable = days.some(date => iso(date) === draft.from) ? draft.from : iso(first);
  const text = range.from && range.to ? `${display(range.from)} – ${display(range.to)}` : range.from ? `Từ ${display(range.from)}` : range.to ? `Đến ${display(range.to)}` : '';
  return <><div className={`ui-date-range ${className}`}>
    <div className="ui-date-trigger"><CalendarIcon /><input ref={trigger} type="text" readOnly aria-label={label} placeholder="Chọn khoảng ngày" value={text} aria-haspopup="dialog" aria-expanded={opened} aria-controls={id} disabled={disabled} required={required} onClick={open} onKeyDown={event => { if (['Enter', ' ', 'ArrowDown'].includes(event.key)) { event.preventDefault(); open(); } }} /></div>
    <input type="hidden" id={fromId} name={fromName} value={range.from || ''} disabled={disabled} />
    <input type="hidden" id={toId} name={toName} value={range.to || ''} disabled={disabled} />
    {opened && createPortal(<dialog className="ui-range-dialog" ref={dialog} id={id} aria-label={label} onCancel={event => { event.preventDefault(); close(); }} onClose={() => setOpened(false)} onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <header><h2>{label}</h2><button type="button" aria-label="Đóng lịch" onClick={close}>×</button></header>
      <div className="ui-range-month"><button type="button" aria-label="Tháng trước" onClick={() => shift(-1)}>‹</button><strong aria-live="polite">{`Tháng ${month.getMonth() + 1}, ${month.getFullYear()}`}</strong><button type="button" aria-label="Tháng sau" onClick={() => shift(1)}>›</button></div>
      <p className="ui-range-selection" aria-live="polite">{choosingEnd ? `Từ ${display(draft.from)} · Chọn ngày kết thúc` : draft.from && draft.to ? `${display(draft.from)} – ${display(draft.to)}` : 'Chọn ngày bắt đầu'}</p>
      <div className="ui-range-week" aria-hidden="true">{['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => <span key={d}>{d}</span>)}</div>
      <div className="ui-range-days" role="group" aria-label="Chọn ngày">
        {days.map(date => { const day = iso(date), endpoint = day === draft.from || day === draft.to; return <button key={day} type="button" data-day={day} aria-label={longDate(date)} aria-pressed={endpoint} aria-current={day === today() ? 'date' : undefined} data-outside={date.getMonth() !== month.getMonth() || undefined} data-between={draft.from && draft.to && day > draft.from && day < draft.to || undefined} tabIndex={day === focusable ? 0 : -1} onKeyDown={event => keyDay(event, date)} onClick={() => choose(day)}>{date.getDate()}</button>; })}
      </div>
      <footer><button type="button" onClick={() => { setDraft({ from: '', to: '' }); setChoosingEnd(false); }}>Bỏ khoảng ngày</button><button type="button" onClick={close}>Hủy</button><button type="button" className="ui-range-apply" disabled={choosingEnd || Boolean(required && (!draft.from || !draft.to))} onClick={() => { commit(draft); close(); }}>Áp dụng</button></footer>
    </dialog>, document.body)}
  </div>{clearable ? <ClearFiltersButton disabled={disabled || !(range.from || range.to)} onClick={() => commit({ from: '', to: '' })} /> : null}</>;
}

/** Single-date calendar control matching DateRangeField; hidden input preserves id/name form integrations. */
export function DateField({ value, defaultValue = '', onChange, label = 'Chọn ngày', placeholder = 'Chọn ngày', id, name, disabled = false, required = false, className = '' }) {
  const [internal, setInternal] = useState(defaultValue);
  const current = value ?? internal;
  const [draft, setDraft] = useState(current);
  const [month, setMonth] = useState(() => parse(current || today()));
  const [opened, setOpened] = useState(false);
  const dialog = useRef(null), trigger = useRef(null);
  const dialogId = useId();
  useEffect(() => {
    if (opened) {
      dialog.current.showModal();
      dialog.current.querySelector('[tabindex="0"]')?.focus();
    }
  }, [opened]);
  const commit = next => { if (value === undefined) setInternal(next); onChange?.(next); };
  const close = () => { dialog.current?.close(); setOpened(false); trigger.current?.focus(); };
  const open = () => {
    if (disabled) return;
    setDraft(current || '');
    setMonth(parse(current || today()));
    setOpened(true);
  };
  const shift = n => setMonth(date => new Date(date.getFullYear(), date.getMonth() + n, 1, 12));
  const focusDay = date => {
    setMonth(new Date(date.getFullYear(), date.getMonth(), 1, 12));
    requestAnimationFrame(() => dialog.current?.querySelector(`[data-day="${iso(date)}"]`)?.focus());
  };
  const keyDay = (event, date) => {
    const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -((date.getDay() + 6) % 7), End: 6 - ((date.getDay() + 6) % 7) }[event.key];
    if (delta !== undefined) { event.preventDefault(); const next = new Date(date); next.setDate(next.getDate() + delta); focusDay(next); }
    if (event.key === 'PageUp' || event.key === 'PageDown') { event.preventDefault(); focusDay(new Date(date.getFullYear(), date.getMonth() + (event.key === 'PageUp' ? -1 : 1), 1, 12)); }
  };
  const first = new Date(month.getFullYear(), month.getMonth(), 1, 12);
  const offset = (first.getDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i - offset + 1, 12));
  const focusable = days.some(date => iso(date) === draft) ? draft : days.some(date => iso(date) === today()) ? today() : iso(first);
  return <div className={`ui-date-field ${className}`}>
    <div className="ui-date-trigger"><CalendarIcon /><input ref={trigger} type="text" readOnly aria-label={label} placeholder={placeholder} value={current ? display(current) : ''} aria-haspopup="dialog" aria-expanded={opened} aria-controls={dialogId} disabled={disabled} required={required} onClick={open} onKeyDown={event => { if (['Enter', ' ', 'ArrowDown'].includes(event.key)) { event.preventDefault(); open(); } }} /></div>
    <input type="hidden" id={id} name={name} value={current || ''} disabled={disabled} />
    {opened && createPortal(<dialog className="ui-range-dialog" ref={dialog} id={dialogId} aria-label={label} onCancel={event => { event.preventDefault(); close(); }} onClose={() => setOpened(false)} onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <header><h2>{label}</h2><button type="button" aria-label="Đóng lịch" onClick={close}>×</button></header>
      <div className="ui-range-month"><button type="button" aria-label="Tháng trước" onClick={() => shift(-1)}>‹</button><strong aria-live="polite">{`Tháng ${month.getMonth() + 1}, ${month.getFullYear()}`}</strong><button type="button" aria-label="Tháng sau" onClick={() => shift(1)}>›</button></div>
      <p className="ui-range-selection" aria-live="polite">{draft ? display(draft) : 'Chọn một ngày'}</p>
      <div className="ui-range-week" aria-hidden="true">{['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map(d => <span key={d}>{d}</span>)}</div>
      <div className="ui-range-days" role="group" aria-label="Chọn ngày">
        {days.map(date => { const day = iso(date); return <button key={day} type="button" data-day={day} aria-label={longDate(date)} aria-pressed={day === draft} aria-current={day === today() ? 'date' : undefined} data-outside={date.getMonth() !== month.getMonth() || undefined} tabIndex={day === focusable ? 0 : -1} onKeyDown={event => keyDay(event, date)} onClick={() => { setDraft(day); commit(day); close(); }}>{date.getDate()}</button>; })}
      </div>
      <footer><button type="button" onClick={() => { const t = today(); setDraft(t); commit(t); close(); }}>Hôm nay</button>{!required ? <button type="button" onClick={() => { setDraft(''); commit(''); close(); }}>Bỏ ngày</button> : null}<button type="button" onClick={close}>Hủy</button></footer>
    </dialog>, document.body)}
  </div>;
}

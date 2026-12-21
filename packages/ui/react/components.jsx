// React versions of the @dusko/ui markup helpers. Each component renders the same
// classes and data-* attributes as its template-string twin in ../components/,
// so tokens.css, foundation.css and the feature CSS apply unchanged.
import { Children, cloneElement, isValidElement, useEffect, useRef, useState } from 'react';
import { ICON_PATHS } from '../components/module-kit.js';
import { PAGE_SIZE_OPTIONS, normalizePageSize, numericHeader } from '../components/admin-components.js';
import { bindRowMenus } from '../components/row-menu.js';
import { pageList } from '../components/module-kit.js';
// The kit's own styles travel with it, so staff and customer apps get styled cards too.
import '../components/admin-components.css';
import '../components/shared-controls.css';
export { FilterSelect, ClearFiltersButton, DateRangeField, DateField } from './filters.jsx';

const cx = (...values) => values.flat().filter(Boolean).join(' ');

/** Static SVG icon from the shared icon set (paths are constants, never user data). */
export function Icon({ name }) {
  const path = ICON_PATHS[name];
  if (!path) return null;
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: path }} />;
}

const TONE_TINT = { primary: 'teal', warning: 'amber', accent: 'blue', danger: 'rose', success: 'green' };
const TINTS = ['teal', 'blue', 'amber', 'violet', 'rose', 'green'];

export function MetricCard({ label, value, description = '', icon = null, detail = null, tone = 'primary', tint = '', layout = '', className = '' }) {
  const variant = ['primary', 'warning', 'accent', 'danger', 'success'].includes(tone) ? tone : 'primary';
  const shade = TINTS.includes(tint) ? tint : TONE_TINT[variant];
  const tail = <>
    <strong>{value}</strong>
    {description ? <small>{description}</small> : null}
    {detail ? <div className="ui-metric-detail">{detail}</div> : null}
  </>;
  if (layout === 'badge') return (
    <article className={cx('ui-metric ui-metric--badge', `ui-metric--${variant}`, `ui-metric--badge-${shade}`, className)}>
      <div className="ui-metric-head"><span className="ui-metric-icon" aria-hidden="true">{icon}</span><span className="ui-metric-label">{label}</span></div>
      {tail}
    </article>
  );
  return (
    <article className={cx('ui-metric', `ui-metric--${variant}`, `ui-metric--tint-${shade}`, className)}>
      <span>{label}</span>{tail}<i aria-hidden="true">{icon}</i>
    </article>
  );
}

export const MetricGrid = ({ className = '', children }) => <div className={cx('ui-metric-grid', className)}>{children}</div>;

const STATUS_TONES = ['neutral', 'success', 'warning', 'danger', 'info'];
export function StatusBadge({ tone = 'neutral', className = '', children }) {
  const variant = STATUS_TONES.includes(tone) ? tone : 'neutral';
  return <span className={cx('ui-status', `ui-status--${variant}`, className)}>{children}</span>;
}

const ALERT_ROLE = { danger: 'alert', warning: 'status', success: 'status', info: 'status' };
export function Alert({ tone = 'info', title, children = null, className = '', as = 'aside' }) {
  const variant = ALERT_ROLE[tone] ? tone : 'info';
  const Tag = ['aside', 'div', 'p'].includes(as) ? as : 'aside';
  return (
    <Tag className={cx('ui-alert', `ui-alert--${variant}`, className)} role={ALERT_ROLE[variant]}>
      <strong className="ui-alert__title">{title}</strong>
      {children == null ? null : Tag === 'p' ? <> <span className="ui-alert__message">{children}</span></> : <p className="ui-alert__message">{children}</p>}
    </Tag>
  );
}

/**
 * Responsive data table. Rows are <tr> elements; each <td> gets data-label from
 * its column header and numeric columns get .ui-numeric, as tableMarkup() does.
 */
export function Table({ headers, children, caption = '', className = '', responsive = false }) {
  const numeric = headers.map(numericHeader);
  const rows = Children.map(children, row => {
    if (!isValidElement(row)) return row;
    let column = 0;
    const cells = Children.map(row.props.children, cell => {
      if (!isValidElement(cell)) return cell;
      const index = column++;
      if (cell.props.colSpan) return cell;
      return cloneElement(cell, {
        'data-label': cell.props['data-label'] ?? headers[index] ?? '',
        className: numeric[index] ? cx('ui-numeric', cell.props.className) : cell.props.className,
      });
    });
    return cloneElement(row, {}, cells);
  });
  return (
    <table className={cx('ui-table', responsive && 'ui-responsive', className)}>
      {caption ? <caption className="ui-sr-only">{caption}</caption> : null}
      <thead><tr>{headers.map((label, index) => <th key={index} scope="col" className={numeric[index] ? 'ui-numeric' : undefined}>{label}</th>)}</tr></thead>
      <tbody>{rows}</tbody>
    </table>
  );
}

export const TableFrame = ({ className = '', footer = null, children }) => <div className={cx('ui-table-frame', className)}>{children}{footer}</div>;

export function DataTable({ headers, children, caption = '', className = '', tableClassName = '', scrollClassName = '', footer = null }) {
  return (
    <TableFrame className={className} footer={footer}>
      <div className={cx('ui-table-scroll', scrollClassName)}>
        <Table headers={headers} caption={caption} className={tableClassName} responsive>{children}</Table>
      </div>
    </TableFrame>
  );
}

export function PageSizeSelect({ value, onChange, ...rest }) {
  return (
    <select className="ui-page-size" aria-label="Số dòng mỗi trang" value={normalizePageSize(value)} onChange={event => onChange?.(normalizePageSize(event.target.value))} {...rest}>
      {PAGE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
    </select>
  );
}

/** Search runs by itself once typing pauses this long; Enter runs it at once, and clearing the box resets at once. */
export const SEARCH_DELAY_MS = 2000;

/**
 * Shared search box. The text the user types lives in the box itself, so a parent re-render or a
 * slow search never moves the caret or takes focus away; only the user leaves the box. onChange
 * gets the text after a pause (delay), on Enter, or at once when the box is emptied. A new value
 * from the parent (for example "Xóa bộ lọc") replaces the text. delay={0} reports every keystroke.
 */
export function SearchField({ id, placeholder = 'Tìm kiếm', label = placeholder, value, onChange, className = '', delay = SEARCH_DELAY_MS, onKeyDown, ...rest }) {
  const outer = value ?? '';
  const [draft, setDraft] = useState(outer);
  const sent = useRef(outer), timer = useRef(null), report = useRef(onChange);
  report.current = onChange;
  useEffect(() => { if (outer !== sent.current) { sent.current = outer; clearTimeout(timer.current); setDraft(outer); } }, [outer]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const commit = text => { clearTimeout(timer.current); if (text === sent.current) return; sent.current = text; report.current?.(text); };
  const type = text => {
    setDraft(text); clearTimeout(timer.current);
    if (!text || delay <= 0) commit(text);
    else timer.current = setTimeout(() => commit(text), delay);
  };
  return (
    <label className={`mod-search ui-search-field${className ? ` ${className}` : ''}`}>
      <span className="ui-sr-only">{label}</span><Icon name="search" />
      <input id={id} type="search" placeholder={placeholder} value={draft} autoComplete="off" {...rest}
        onChange={event => type(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter' && delay > 0) { event.preventDefault(); commit(event.currentTarget.value); } onKeyDown?.(event); }} />
    </label>
  );
}

const DOTS = <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" /></svg>;

/** ⋮ row menu. items: [{action, label, icon, danger, onSelect, props}]. Closes on choice, outside click or Escape. */
export function RowMenu({ items, label = 'Thao tác' }) {
  const ref = useRef(null);
  useEffect(() => {
    const menu = ref.current;
    const placement = bindRowMenus(menu, { menuSelector: '.mod-row-menu' });
    const onClick = event => { if (menu.open && !menu.contains(event.target)) menu.open = false; };
    const onKey = event => { if (event.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary')?.focus(); } };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => { placement.destroy(); document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); };
  }, []);
  return (
    <details className="mod-row-menu" ref={ref}>
      <summary aria-label={label} title={label}>{DOTS}</summary>
      <div className="mod-menu-items" role="menu" data-row-menu-panel="">
        {items.filter(Boolean).map(item => (
          <button key={item.action} type="button" role="menuitem" data-action={item.action} className={item.danger ? 'mod-menu-danger' : ''} {...item.props}
            onClick={() => { ref.current.open = false; item.onSelect?.(item.action); }}>
            <Icon name={item.icon} /><span>{item.label}</span>
          </button>
        ))}
      </div>
    </details>
  );
}

/** pairs: [[label, value]] where value is a React node. */
export const DetailList = ({ pairs }) => (
  <dl className="mod-detail-list">{pairs.map(([label, value], index) => <div key={index}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
);

/** Footer of a paged list: rows per page, total and numbered pages (same markup as pagerMarkup()). */
export function Pager({ page, pages, total, size, onPage, onSize, sizes = PAGE_SIZE_OPTIONS, unit = 'dòng', className = 'mod-pager', pageAttr = 'data-pager-page', sizeProps = { 'data-pager-size': '' }, as: Frame = 'div', disabled = false, ...rest }) {
  const at = n => ({ [pageAttr]: n });
  return (
    <Frame className={className} {...rest}>
      <div className="mod-pager-meta">
        {sizes ? <label>Số dòng mỗi trang <select {...sizeProps} aria-label="Số dòng mỗi trang" value={size} onChange={event => onSize?.(Number(event.target.value))}>{sizes.map(n => <option key={n} value={n}>{n}</option>)}</select></label> : null}
        <span data-pager-total="">{`Tổng: ${total} ${unit}`}</span>
      </div>
      <nav aria-label="Phân trang">
        {/* Same controls as the backup table: first, previous, numbers, next, last. */}
        <button type="button" {...at(1)} data-pager-edge="first" aria-label="Trang đầu" disabled={disabled || page <= 1} onClick={() => onPage?.(1)}>«</button>
        <button type="button" {...at(page - 1)} aria-label="Trang trước" disabled={disabled || page <= 1} onClick={() => onPage?.(page - 1)}><Icon name="back" /></button>
        {pageList(page, pages).map((n, index) => n === '…'
          ? <span key={'gap' + index} aria-hidden="true">…</span>
          : <button key={n} type="button" {...at(n)} aria-label={`Trang ${n}`} aria-current={n === page ? 'page' : undefined} disabled={disabled || undefined} onClick={() => n !== page && onPage?.(n)}>{n}</button>)}
        <button type="button" {...at(page + 1)} aria-label="Trang sau" disabled={disabled || page >= pages} onClick={() => onPage?.(page + 1)}><Icon name="next" /></button>
        <button type="button" {...at(pages)} data-pager-edge="last" aria-label="Trang cuối" disabled={disabled || page >= pages} onClick={() => onPage?.(pages)}>»</button>
      </nav>
    </Frame>
  );
}

const TONES = ['neutral', 'primary', 'info', 'success', 'violet', 'warning', 'danger'];
const tone = value => `ui-tone--${TONES.includes(value) ? value : 'neutral'}`;

/** Status badge in the shared palette (tone: neutral, primary, info, success, warning, danger). */
export const ToneBadge = ({ tone: value = 'neutral', className = '', children, ...rest }) => <span className={cx('ui-badge', tone(value), className)} {...rest}>{children}</span>;

/**
 * Underline tabs (the backup page tabs are the reference). items: [{id, label}].
 * Arrow keys, Home and End move between tabs; extra props per tab via tabProps(id).
 */
export function Tabs({ items, value, onChange, label, className = '', idPrefix = 'tab', panelId, tabProps = () => ({}), ...rest }) {
  const ref = useRef(null);
  const keys = event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    let index = items.findIndex(item => item.id === value);
    index = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length;
    onChange?.(items[index].id);
    queueMicrotask(() => ref.current?.querySelector('[aria-selected="true"]')?.focus());
  };
  return (
    <div className={cx('ui-tabs', className)} role="tablist" aria-label={label} ref={ref} onKeyDown={keys} {...rest}>
      {items.map(item => (
        <button key={item.id} type="button" role="tab" id={`${idPrefix}-${item.id}`} aria-controls={panelId ? (typeof panelId === 'function' ? panelId(item.id) : panelId) : undefined}
          aria-selected={String(value === item.id)} tabIndex={value === item.id ? 0 : -1} onClick={() => value !== item.id && onChange?.(item.id)} {...tabProps(item.id)}>{item.label}</button>
      ))}
    </div>
  );
}

/** One-tap filters shared by every app. items: [{id, label, tone, content}]; a tone fills the chip
 *  with that status colour, content (optional) replaces the label inside the chip. */
export function FilterChips({ items, value, onChange, label, className = '', chipProps = () => ({}) }) {
  return (
    <div className={cx('ui-chips', className)} role="group" aria-label={label}>
      {items.map(item => (
        <button key={item.id} type="button" className={item.tone ? tone(item.tone) : undefined} aria-pressed={String(value === item.id)} onClick={() => onChange?.(item.id)} {...chipProps(item.id)}>
          {item.content ?? item.label}
        </button>
      ))}
    </div>
  );
}

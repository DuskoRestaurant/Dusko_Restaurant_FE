// Building blocks shared by the console pages rewritten in React. Same markup as the engine's
// template helpers (btn, title, empty, badge), so the console CSS applies unchanged.
import { createContext, useContext, useRef, useState } from 'react';
import { actionIcon } from '@dusko/ui/components/module-kit.js';
import { DataTable, Icon, Pager, StatusBadge } from '@dusko/ui/react/components.jsx';
import { PAGE_SIZE_OPTIONS, normalizePageSize } from '@dusko/ui/components/admin-components.js';

/** The button the engine marked busy while its action runs (it shows "Đang xử lý…"). */
export const BusyButton = createContext(null);

/** btn(): an action button handled by the engine; `plain` leaves out the action icon. */
export function Btn({ label, action, kind = 'primary', className = `btn ${kind}`, plain = false, ...rest }) {
  const ref = useRef(null);
  const busy = useContext(BusyButton);
  const name = !plain && ['primary', 'secondary'].includes(kind) ? actionIcon(action) : '';
  if (busy && busy === ref.current) return <button ref={ref} className={className} data-action={action} aria-busy="true" {...rest}>Đang xử lý…</button>;
  return <button ref={ref} className={className} data-action={action} {...rest}>{name ? <span className="btn-icon"><Icon name={name} /></span> : null}{label}</button>;
}

export const PageTitle = ({ heading, text = '', tools = null }) => (
  <div className="page-head"><div><h1>{heading}</h1>{text ? <p>{text}</p> : null}</div><div className="head-tools">{tools}</div></div>
);

export const Empty = ({ title, detail, children = null }) => <div className="empty"><strong>{title}</strong><p>{detail}</p>{children}</div>;

const STATUS_LABEL = { AWAITING_CONFIRMATION: 'Chờ nhân viên xác nhận', PENDING: 'Chờ thanh toán', PAID: 'Đã thanh toán', CANCELLED: 'Đã hủy', SCHEDULED: 'Chờ nấu', COOKING: 'Đang nấu', COMPLETED: 'Hoàn thành' };
const tone = s => ['PAID', 'COMPLETED', 'GOOD'].includes(s) ? 'success' : ['PENDING', 'SCHEDULED', 'WARNING'].includes(s) ? 'warning' : ['CANCELLED', 'FAILED'].includes(s) ? 'danger' : s === 'COOKING' ? 'info' : 'neutral';
export const Badge = ({ status }) => <StatusBadge tone={tone(status)} className={`badge ${String(status).toLowerCase()}`}>{STATUS_LABEL[status] || status}</StatusBadge>;

export const OriginBadge = ({ order }) => order.dataOrigin === 'SYNTHETIC' ? <span className="data-origin">Dữ liệu mô phỏng đồ án</span> : null;

/** field(): a labelled form control. */
export const Field = ({ label, children }) => <label className="field"><span>{label}</span>{children}</label>;

/**
 * Paged table: every row stays in the table, rows left out by
 * `filtered` or outside the page are hidden; the pager footer is hidden when nothing matches.
 * rows: [{ key, filtered, cells: [node…], props }]. The page goes back to 1 when `resetKey` changes.
 */
export function PagedTable({ headers, rows, resetKey = '', compact = false, scrollClassName = 'table-scroll', pagerProps = {} }) {
  const [paging, setPaging] = useState({ key: resetKey, page: 1, size: PAGE_SIZE_OPTIONS[0] });
  const current = paging.key === resetKey ? paging : { ...paging, key: resetKey, page: 1 };
  const visible = rows.filter(row => !row.filtered);
  const pages = Math.max(1, Math.ceil(visible.length / current.size));
  const page = Math.min(Math.max(1, current.page), pages);
  const shown = new Set(visible.slice((page - 1) * current.size, page * current.size));
  const footer = <Pager className="mod-pager" {...pagerProps} hidden={visible.length === 0} page={page} pages={pages} total={visible.length} size={current.size}
    onPage={n => setPaging({ ...current, page: n })} onSize={n => setPaging({ ...current, page: 1, size: normalizePageSize(n) })} />;
  return (
    <DataTable headers={headers} scrollClassName={scrollClassName} className="mod-paged" tableClassName={compact ? 'mod-compact' : ''} footer={footer}>
      {rows.map(row => <tr key={row.key} {...row.props} data-filtered={row.filtered ? '1' : undefined} hidden={!shown.has(row)}>{row.cells.map((cell, index) => <td key={index} className={row.cellClass?.[index]}>{cell}</td>)}</tr>)}
    </DataTable>
  );
}

/** table(): a plain responsive table; rows are arrays of cells. */
export function SimpleTable({ headers, rows }) {
  return (
    <DataTable headers={headers} scrollClassName="table-scroll">
      {rows.map((cells, index) => <tr key={index}>{cells.map((cell, column) => <td key={column}>{cell}</td>)}</tr>)}
    </DataTable>
  );
}

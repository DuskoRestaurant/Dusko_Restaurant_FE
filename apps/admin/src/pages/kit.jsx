// Building blocks shared by the console pages rewritten in React. Same markup as the engine's
// template helpers (btn, title, empty, badge), so the console CSS applies unchanged.
import { createContext, useContext, useRef } from 'react';
import { actionIcon } from '@dusko/ui/components/module-kit.js';
import { Icon, StatusBadge } from '@dusko/ui/react/components.jsx';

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

export const Empty = ({ title, detail }) => <div className="empty"><strong>{title}</strong><p>{detail}</p></div>;

const STATUS_LABEL = { AWAITING_CONFIRMATION: 'Chờ nhân viên xác nhận', PENDING: 'Chờ thanh toán', PAID: 'Đã thanh toán', CANCELLED: 'Đã hủy', SCHEDULED: 'Chờ nấu', COOKING: 'Đang nấu', COMPLETED: 'Hoàn thành' };
const tone = s => ['PAID', 'COMPLETED', 'GOOD'].includes(s) ? 'success' : ['PENDING', 'SCHEDULED', 'WARNING'].includes(s) ? 'warning' : ['CANCELLED', 'FAILED'].includes(s) ? 'danger' : s === 'COOKING' ? 'info' : 'neutral';
export const Badge = ({ status }) => <StatusBadge tone={tone(status)} className={`badge ${String(status).toLowerCase()}`}>{STATUS_LABEL[status] || status}</StatusBadge>;

export const OriginBadge = ({ order }) => order.dataOrigin === 'SYNTHETIC' ? <span className="data-origin">Dữ liệu mô phỏng đồ án</span> : null;

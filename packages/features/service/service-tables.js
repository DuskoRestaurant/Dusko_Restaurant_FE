// Table board rules shared by the admin service page and the staff app:
// one status (label + palette tone) per table, the quick filter chips, and natural order.
const count = (table, key) => Number(table[key]) || 0;
const assistance = table => Math.max(0, count(table, 'serviceRequestCount') - (table.billRequested ? 1 : 0));
const needsPayment = (table, mayPay) => Boolean(table.billRequested || (mayPay && table.checkoutReady));
const needsAttention = table => assistance(table) > 0 || count(table, 'unconfirmedOrderCount') > 0 || count(table, 'readyQuantity') > 0;

/** An empty table whose booked guests are due within the hour (or a little late). */
export const bookedSoon = (table, now = Date.now()) => table.status === 'EMPTY' && Boolean(table.nextReservation) && Date.parse(table.nextReservation.reservedAt) - now < 3600000;

/** Status shown on the card border and badge. Tones follow the shared palette (shared-controls.css). */
export function tableStatus(table, mayPay = false) {
  if (needsPayment(table, mayPay)) return { key: 'pay', label: table.billRequested ? 'Gọi thanh toán' : 'Chờ thanh toán', tone: 'violet' };
  if (needsAttention(table)) return { key: 'attention', label: 'Cần xử lý', tone: 'warning' };
  if (table.status === 'SERVING') return { key: 'serving', label: 'Đang phục vụ', tone: 'primary' };
  if (table.status === 'RESERVED' || bookedSoon(table)) return { key: 'reserved', label: 'Đặt trước', tone: 'info' };
  return { key: 'empty', label: 'Trống', tone: 'neutral' };
}

/** Quick filter chips; the payment chip only for roles that take payment. */
export function serviceTableFilters(mayPay = false) {
  return [
    { id: 'ALL', label: 'Tất cả' },
    { id: 'ATTENTION', label: 'Cần xử lý', tone: 'warning' },
    mayPay ? { id: 'PAY', label: 'Chờ thanh toán', tone: 'violet' } : null,
    { id: 'SERVING', label: 'Đang phục vụ', tone: 'primary' },
    { id: 'EMPTY', label: 'Trống', tone: 'neutral' },
    { id: 'RESERVED', label: 'Đặt trước', tone: 'info' },
  ].filter(Boolean);
}

const naturalTableOrder = (a, b) => a.tableName.localeCompare(b.tableName, 'vi', { numeric: true });

/** Tables matching the search and filter, always in natural name order (Bàn 2 before Bàn 10). */
export function filterServiceTables(tables, { search = '', filter = 'ALL', mayPay = false } = {}) {
  const query = search.trim().toLocaleLowerCase('vi');
  const matches = table => filter === 'ALL'
    || filter === 'PAY' && needsPayment(table, mayPay)
    || filter === 'ATTENTION' && needsAttention(table)
    || filter === 'RESERVED' && (table.status === 'RESERVED' || bookedSoon(table))
    || ['SERVING', 'EMPTY'].includes(filter) && table.status === filter && !(filter === 'EMPTY' && bookedSoon(table));
  // Tables stopped in the admin ("Ngừng dùng") never show on the service board.
  return tables.filter(table => table.isActive !== false && table.tableName.toLocaleLowerCase('vi').includes(query) && matches(table)).sort(naturalTableOrder);
}

/** Minutes since the session opened as "45 phút" / "1 giờ 5 phút"; '' without a session. */
export function seatedFor(openedAt, now = Date.now()) {
  const timestamp = Date.parse(openedAt || '');
  if (!Number.isFinite(timestamp)) return '';
  const minutes = Math.max(0, Math.floor((now - timestamp) / 60000));
  return minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ${minutes % 60 ? ` ${minutes % 60} phút` : ''}`;
}

/** The single most useful next step for a table, or '' when nothing is waiting. */
const hhmm = value => new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' });

/** The next booking on a table as one line, or ''. */
export function bookingText(table) {
  const booking = table.nextReservation;
  return booking ? `Đặt ${hhmm(booking.reservedAt)} · ${booking.partySize} khách · ${booking.customerName}` : '';
}

/** Minutes the oldest ready dish has waited to be carried out, or 0. */
export function readyWait(table, now = Date.now()) {
  const since = Date.parse(table.oldestReadyAt || '');
  return Number.isFinite(since) ? Math.max(0, Math.floor((now - since) / 60000)) : 0;
}

export function tableTask(table, mayPay = false, now = Date.now()) {
  if (table.billRequested) return 'Khách gọi thanh toán';
  const parts = [];
  if (assistance(table)) parts.push(`${assistance(table)} yêu cầu hỗ trợ`);
  if (count(table, 'unconfirmedOrderCount')) parts.push(`${count(table, 'unconfirmedOrderCount')} đơn chờ xác nhận`);
  if (count(table, 'readyQuantity')) parts.push(readyWait(table, now) >= 10 ? `${count(table, 'readyQuantity')} món chờ mang ra ${readyWait(table, now)} phút` : `${count(table, 'readyQuantity')} món sẵn sàng`);
  if (!parts.length && mayPay && table.checkoutReady) return 'Có thể thanh toán';
  return parts.join(' · ');
}

import {escapeHtml as e} from './api.js';

export function dispatchNotice(status) {
  if (!status) return '<p class="kitchen-alert operational-notice" role="status">Chưa kiểm tra được các đơn đang chuyển bếp. Bấm Làm mới; các mẻ đã nhận vẫn có thể xử lý.</p>';
  if (!status.pendingOrders) return '';
  return `<aside class="kitchen-alert operational-notice" role="status"><strong>${e(status.pendingOrders)} lượt gọi món đang chuyển tới bếp${status.delayed?' · Chậm hơn bình thường':''}</strong><p>Đơn đã được lưu. Hệ thống tự thử lại, không cần gửi lại món.${status.delayed?' Nhân viên phục vụ cần đối chiếu với bếp trước khi xử lý thủ công để tránh làm trùng.':''}</p></aside>`;
}

export function tableDispatchStatus(orders, now = Date.now()) {
  const pending = orders.filter(order => order.status === 'PENDING' && order.items?.some(item => item.kdsStatus === 'WAITING'));
  return { pendingOrders: pending.length,
    delayed: pending.some(order => now - Date.parse(order.confirmedAt || order.createdAt) >= 60_000) };
}

export async function readDispatchStatus(request, branchId) {
  try { return await request(`/api/kds/dispatch-status?branchId=${branchId}`, {cache:'no-store'}); }
  catch { return null; }
}

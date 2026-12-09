import { customerItemStatus } from './customer-order-history.js';
import { money } from './api.js';

const orderLabel = status => status === 'PAID' ? 'Đã thanh toán' : status === 'CANCELLED' ? 'Đã từ chối' : status === 'AWAITING_CONFIRMATION' ? 'Chờ xác nhận' : 'Đã nhận yêu cầu';

/** Every order of the current table session, one row per dish with its kitchen status. */
export function OrderHistory({ orders }) {
  if (!orders.length) return <p className="guest-history-empty">Chưa có lượt gọi món nào trong phiên phục vụ này.</p>;
  return (
    <div className="guest-order-list">
      {orders.map((order, index) => (
        <article key={order.id ?? index} className="tracked-order">
          <div className="guest-order-heading"><strong>{`Lượt ${new Date(order.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`}</strong><span>{orderLabel(order.status)}</span></div>
          {order.source === 'CUSTOMER_QR' ? null : <small>Nhân viên gọi món</small>}
          <ul className="guest-order-items">
            {(order.items || []).map((item, itemIndex) => {
              const [tone, label] = customerItemStatus(order, item);
              return <li key={item.id ?? itemIndex}><div><strong>{item.product?.name || 'Món ăn'}</strong><span className="guest-order-quantity">{`× ${item.quantity}`}</span></div><span className={`guest-order-status guest-order-status-${tone}`}>{label}</span></li>;
            })}
          </ul>
          {order.status === 'CANCELLED' ? <p className="guest-order-reason">{order.note || 'Vui lòng hỏi nhân viên để được hỗ trợ.'}</p> : null}
          {Number.isFinite(order.finalAmount) ? <div className="guest-order-total"><span>Thành tiền{order.discountAmount ? <> <small>{`· Đã giảm ${money(order.discountAmount)}`}</small></> : null}</span><strong>{money(order.finalAmount)}</strong></div> : null}
        </article>
      ))}
    </div>
  );
}

// Phục vụ & thu ngân: table service (shared workspace), takeaway orders and the order list.
// Payment, receipts, order creation and offline sync stay engine actions (data-action).
import { useRef, useState } from 'react';
import { API_BASE, dateTime, money } from '@dusko/core/api.js';
import { hasRole, canAdminister } from '@dusko/core/permissions.js';
import { sharedToast } from '@dusko/ui/components/toast.js';
import { createServiceStore } from '@dusko/features/service/service-store.js';
import { ServiceWorkspace } from '@dusko/features/service/ServiceWorkspace.jsx';
import { ProductPhoto } from '@dusko/features/service/ProductPhoto.jsx';
import { pendingFor, readQueue } from '../offline.js';
import { Badge, Btn, Empty, OriginBadge } from './kit.jsx';

const SECTIONS = [['tables', 'Phục vụ tại bàn'], ['takeaway', 'Tạo đơn mang đi'], ['orders', 'Đơn mang đi & đơn cũ']];
const Field = ({ label, children }) => <label className="field"><span>{label}</span>{children}</label>;

function OrderCard({ order: o, canPay }) {
  const code = String(o.orderCode);
  return (
    <div className="order-card">
      <div className="order-top"><div><strong><span className="order-ref" title={o.orderCode}>{code.length > 18 ? code.slice(0, 12) + '…' : o.orderCode}</span>{' '}<OriginBadge order={o} /></strong><small>{`${dateTime(o.createdAt)} ${o.table?.tableName ? '· ' + o.table.tableName : ''}`}</small></div><Badge status={o.status} /></div>
      <div className="order-items">{o.items.map(i => `${i.quantity} × ${i.product?.name || `Món #${i.productId}`}`).join(' · ')}</div>
      <div className="order-bottom"><strong>{money(o.finalAmount)}</strong>
        {o.status === 'PENDING' && canPay
          ? <div className="pay-controls"><select id={`pay-${o.id}`} defaultValue="CASH"><option value="CASH">Tiền mặt</option><option value="QR_BANKING">VNPay</option><option value="POS_CARD">Thẻ POS</option></select><Btn label="Thanh toán" action="pay" kind="small" data-id={o.id} /></div>
          : o.status === 'PAID' && canPay ? <Btn label="Xem hóa đơn" action="receipt" kind="small" data-id={o.id} data-session={o.diningSessionId || undefined} /> : null}
      </div>
    </div>
  );
}

function Takeaway({ engine }) {
  const { state } = engine;
  const products = state.data.products.filter(p => p.isActive);
  const [selected, setSelected] = useState('');
  const productSelect = useRef(null), quantity = useRef(null), note = useRef(null), table = useRef(null);
  const total = state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const choose = id => { productSelect.current.value = id; setSelected(String(id)); };
  const add = () => engine.addTakeawayItem({ productId: Number(productSelect.current.value), quantity: Number(quantity.current.value), note: note.current.value.trim(), tableId: table.current.value });
  return (
    <section className="panel">
      <div className="panel-head"><div><h2>Tạo đơn mang đi</h2></div></div>
      <div className="takeaway-compose">
        <div className="takeaway-menu">
          <div className="form-grid"><Field label="Loại đơn"><select id="table-id" ref={table}><option value="">Mang đi</option></select></Field><Field label="Ghi chú món"><input id="item-note" ref={note} placeholder="Ít cay, không hành…" /></Field></div>
          <Field label="Chọn món"><select id="product-select" ref={productSelect} defaultValue=""><option value="">Chọn món ăn</option>{products.map(p => <option key={p.id} value={p.id} disabled={p.canOrder === false}>{`${p.name} · ${money(p.sellingPrice)}${p.canOrder === false ? ' · ' + p.availabilityReason : ''}`}</option>)}</select></Field>
          <div className="inline-controls"><Field label="Số lượng"><input id="qty" ref={quantity} type="number" min="1" defaultValue="1" /></Field><Btn label="Thêm vào đơn" action="add-item" kind="secondary" onClick={add} /></div>
          <div className="product-picker">{products.map(p => (
            <button key={p.id} type="button" className={`product-choice${selected === String(p.id) ? ' selected' : ''}`} data-action="select-product" data-id={p.id} disabled={p.canOrder === false} onClick={() => choose(p.id)}>
              <ProductPhoto product={p} /><span><strong>{p.name}</strong><small>{`${money(p.sellingPrice)}${p.canOrder === false ? ' · ' + p.availabilityReason : ''}`}</small></span>
            </button>
          ))}</div>
        </div>
        <aside className="takeaway-summary" aria-label="Đơn mang đi đang tạo">
          <h3>Đơn đang tạo</h3>
          <div className="cart">{state.cart.length ? state.cart.map((item, i) => (
            <div key={i} className="cart-item"><div><strong>{item.name}</strong><small>{`${item.quantity} × ${money(item.price)}${item.note ? ` · ${item.note}` : ''}`}</small></div><span>{money(item.price * item.quantity)}</span><button data-action="remove-item" data-index={i} aria-label="Xóa món" onClick={() => engine.removeTakeawayItem(i)}>×</button></div>
          )) : <Empty title="Chưa chọn món" detail="Thêm món để tạo đơn hàng." />}</div>
          <div className="cart-total"><span>Tổng thanh toán</span><strong>{money(total)}</strong></div>
          <Btn label="Tạo đơn hàng" action="create-order" kind="primary" disabled={!state.cart.length} />
        </aside>
      </div>
    </section>
  );
}

function OrderList({ engine }) {
  const { state } = engine;
  const [filter, setFilter] = useState('');
  const orders = state.data.orders.filter(o => !o.diningSessionId);
  const shown = orders.filter(o => !filter || o.status === filter);
  const pending = pendingFor(readQueue(localStorage), state.user.id, state.branch);
  const canPay = engine.access(['ADMIN', 'MANAGER', 'CASHIER']);
  return (
    <section className="panel">
      <div className="panel-head"><div><h2>Danh sách đơn</h2><p>{`${orders.length} đơn gần đây`}</p></div><select id="order-filter" value={filter} onChange={event => setFilter(event.target.value)}><option value="">Tất cả</option><option value="PENDING">Chờ thanh toán</option><option value="PAID">Đã thanh toán</option></select></div>
      {pending.length ? (
        <div className="offline-panel"><strong>{`${pending.length} đơn chờ đồng bộ`}</strong><p>Đơn đã lưu trên máy này. Kiểm tra trạng thái bàn và giá trước khi đồng bộ.</p><Btn label="Đồng bộ đơn" action="sync-orders" kind="secondary" />
          {pending.map(o => <div key={o.id} className="offline-item"><code>{o.id.slice(0, 8)}</code>{` · ${o.items.length} món`}{o.error ? <>{' · '}<span>{o.error}</span></> : null}{' '}<Btn label="Xóa" action="remove-pending" kind="text" data-id={o.id} /></div>)}
        </div>
      ) : null}
      <div id="orders-list">{shown.length ? shown.map(o => <OrderCard key={o.id} order={o} canPay={canPay} />) : <Empty title="Chưa có đơn hàng" detail="Tạo đơn ở biểu mẫu bên trái." />}</div>
    </section>
  );
}

export function OrdersPage({ engine }) {
  const { state } = engine;
  const [tab, setTab] = useState(SECTIONS.some(([id]) => id === state.ordersTab) ? state.ordersTab : 'tables');
  const tabs = useRef(null);
  const [store] = useState(() => createServiceStore({
    request: (path, options) => engine.api(path, { ...options, cache: 'no-store' }), branchId: state.branch,
    role: canAdminister(state.user) ? 'ADMIN' : hasRole(state.user, ['MANAGER']) ? 'MANAGER' : state.user.role,
    userId: state.user.id, imageBase: API_BASE, initialData: { tables: state.data.tables, products: state.data.products }, toast: sharedToast(),
  }));
  const select = id => { state.ordersTab = id; setTab(id); };
  const keys = event => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    let index = SECTIONS.findIndex(([id]) => id === tab);
    index = event.key === 'Home' ? 0 : event.key === 'End' ? SECTIONS.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + SECTIONS.length) % SECTIONS.length;
    select(SECTIONS[index][0]);
    queueMicrotask(() => tabs.current?.querySelector('[aria-selected="true"]')?.focus());
  };
  const panel = id => ({ id: 'service-panel-' + id, className: 'service-operation-panel', role: 'tabpanel', 'aria-labelledby': 'service-section-' + id, hidden: tab !== id });
  return <>
    <div className="service-page-heading"><div className="page-head"><h1>Phục vụ & thu ngân</h1></div></div>
    <div className="service-operation-tabs" role="tablist" aria-label="Công việc phục vụ và thu ngân" ref={tabs} onKeyDown={keys}>
      {SECTIONS.map(([id, label]) => <button key={id} type="button" role="tab" id={'service-section-' + id} data-service-section={id} aria-controls={'service-panel-' + id} aria-selected={String(tab === id)} tabIndex={tab === id ? 0 : -1} onClick={() => select(id)}>{label}</button>)}
    </div>
    <section {...panel('tables')}><ServiceWorkspace store={store} id="service-workspace" /></section>
    <section {...panel('takeaway')}><Takeaway engine={engine} /></section>
    <section {...panel('orders')}><OrderList engine={engine} /></section>
  </>;
}

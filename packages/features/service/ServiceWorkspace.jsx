// Table service workspace: same markup and classes as the previous string templates
// (service-workspace.css applies unchanged). State and actions live in service-store.js.
import './service-styles.js';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '@dusko/ui/react/components.jsx';
import { DispatchNotice } from '../kitchen/DispatchNotice.jsx';
import { tableDispatchStatus } from '../kitchen/kitchen-dispatch.js';
import { serviceMenuPage } from './service-menu.js';
import { filterServiceTables, groupServiceTables, serviceTableFilters } from './service-tables.js';
import { money, quantities, sessionView, shortCode, statusText, time } from './service-store.js';

const Busy = createContext(false);
const elapsedMinutes = value => { const timestamp = Date.parse(value || ''); return Number.isFinite(timestamp) ? Math.max(0, Math.floor((Date.now() - timestamp) / 60000)) : null; };

/** Every workspace action button: disabled while busy, and while locked (data-locked="true"). */
function SwButton({ action, primary = false, locked = false, onClick, children, ...rest }) {
  const busy = useContext(Busy);
  return <button type="button" className={`sw-button ${primary ? 'sw-primary' : ''}`} data-sw={action} data-locked={locked ? 'true' : undefined} disabled={busy || locked} onClick={onClick} {...rest}>{children}</button>;
}
const Empty = ({ text, detail = '' }) => <div className="sw-empty"><strong>{text}</strong>{detail ? <p>{detail}</p> : null}</div>;

function useImage(store) {
  return product => {
    const source = product?.imageUrl || '';
    if (source.startsWith('/dishes/')) return source;
    if (source.startsWith('/api/uploads/')) return `${store.imageBase}${source}`;
    if (/^https?:\/\//i.test(source)) return source;
    return '';
  };
}
function FoodPhoto({ product, image }) {
  const url = image(product);
  return <span className="sw-line-photo">{url ? <img src={url} alt={product?.name || 'Món ăn'} loading="lazy" /> : <span aria-hidden="true">🍽</span>}</span>;
}

function TableCard({ table, mayPay, opening, onOpen }) {
  const minutes = elapsedMinutes(table.sessionOpenedAt);
  const duration = minutes === null ? '' : minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ${minutes % 60 ? ` ${minutes % 60} phút` : ''}`;
  // Service request counts include the bill call; do not show it twice as assistance.
  const assistance = Math.max(0, (Number(table.serviceRequestCount) || 0) - (table.billRequested ? 1 : 0));
  const bill = table.billRequested ? { label: 'Khách gọi thanh toán', tone: 'call' } : null;
  const checkout = !bill && table.checkoutReady ? { label: 'Có thể thanh toán', tone: 'ready' } : null;
  const tasks = [bill, mayPay ? checkout : null,
    assistance ? { count: assistance, label: 'yêu cầu hỗ trợ', tone: 'call' } : null,
    table.unconfirmedOrderCount ? { count: table.unconfirmedOrderCount, label: 'đơn chờ xác nhận', tone: 'confirm' } : null,
    table.readyQuantity ? { count: table.readyQuantity, label: 'món sẵn sàng', tone: 'ready' } : null,
    !mayPay ? checkout : null,
  ].filter(Boolean);
  const primary = tasks[0] || { label: table.status === 'EMPTY' ? 'Bàn trống' : table.status === 'RESERVED' ? 'Đã đặt trước' : 'Đang phục vụ', tone: 'idle' };
  const party = table.partySize ? `${table.partySize} khách` : table.seatingCapacity ? `${table.seatingCapacity} chỗ` : '';
  const task = t => <>{t.count ? <><b>{t.count}</b>{' '}</> : null}{t.label}</>;
  return (
    <SwButton action="table" className={`sw-table ${tasks.length ? 'sw-attention' : ''}`} data-state={table.status} data-priority={primary.tone} data-id={table.id} title={table.tableName} onClick={onOpen}>
      {opening ? 'Đang mở bàn…' : <>
        <span className="sw-table-head"><strong>{table.tableName}</strong>{duration ? <small aria-label={`Đã mở ${duration}`}>{duration}</small> : null}</span>
        <span className="sw-table-action" data-tone={primary.tone}>{task(primary)}</span>
        {tasks.length > 1 ? <span className="sw-table-secondary">{tasks.slice(1).map((t, i) => <span key={i}>{task(t)}</span>)}</span> : null}
        {party ? <small className="sw-table-meta">{party}</small> : null}
      </>}
    </SwButton>
  );
}

function ListView({ store, s }) {
  const { actions } = store;
  const tables = filterServiceTables(s.tables, { search: s.search, filter: s.filter, prioritizePayment: store.cashierView });
  const pageSize = 12, pages = Math.max(1, Math.ceil(tables.length / pageSize)), page = Math.min(s.tablePage, pages);
  const start = (page - 1) * pageSize, visible = tables.slice(start, start + pageSize);
  const cards = useRef(null), focusSeen = useRef(s.pageFocus);
  useEffect(() => { if (s.tablePage > pages) actions.clampTablePage(pages); }, [s.tablePage, pages, actions]);
  useEffect(() => { if (focusSeen.current !== s.pageFocus) { focusSeen.current = s.pageFocus; cards.current?.scrollIntoView({ block: 'start' }); } }, [s.pageFocus]);
  return <>
    <div className="sw-heading sw-list-heading"><div><h2>Danh sách bàn</h2></div><div className="sw-heading-actions"><SwButton action="refresh" onClick={actions.refresh}><Icon name="refresh" />{s.refreshing ? 'Đang cập nhật…' : 'Làm mới'}</SwButton></div></div>
    <div className="sw-table-controls">
      <label>Tìm bàn<input data-sw-input="table-search" type="search" placeholder="Tìm tên bàn…" aria-label="Tìm bàn" value={s.search} onChange={event => actions.setSearch(event.target.value)} /></label>
      <div className="sw-overview"><label>Trạng thái<select data-sw-input="table-filter" aria-label="Trạng thái bàn" value={s.filter} onChange={event => actions.setFilter(event.target.value)}>{serviceTableFilters(s.tables).filter(filter => filter.id !== 'PAY' || store.mayPay).map(filter => <option key={filter.id} value={filter.id}>{`${filter.label} (${filter.count})`}</option>)}</select></label></div>
    </div>
    <div className="sw-tables" ref={cards}>
      {visible.length
        ? <section className="sw-table-group" aria-label="Danh sách bàn"><div className="sw-table-grid">{groupServiceTables(visible, store.role).flatMap(group => group.items).map(table => <TableCard key={table.id} table={table} mayPay={store.mayPay} opening={s.openingTableId === table.id} onOpen={() => actions.openTable(table.id)} />)}</div></section>
        : <Empty text="Không có bàn phù hợp" detail="Thử thay đổi tên bàn hoặc trạng thái." />}
      <div className="sw-table-pagination"><span role="status">{`${tables.length ? start + 1 : 0}–${Math.min(start + pageSize, tables.length)} / ${tables.length} bàn`}</span><div><SwButton action="tables-prev" locked={page === 1} onClick={() => actions.tablePage(-1)}>Trước</SwButton><span>{`Trang ${page} / ${pages}`}</span><SwButton action="tables-next" locked={page === pages} onClick={() => actions.tablePage(1)}>Sau</SwButton></div></div>
    </div>
  </>;
}

/** Attach a verified guest to the table session (phone checked in person). */
function CustomerDialog({ store, table, sessionId, onClosed }) {
  const dialog = useRef(null);
  const [phone, setPhone] = useState(''), [checked, setChecked] = useState(false), [status, setStatus] = useState(''), [pending, setPending] = useState(false);
  useEffect(() => { dialog.current.showModal(); }, []);
  async function submit(event) {
    event.preventDefault(); if (pending) return;
    setPending(true); setStatus('Đang xác nhận…');
    try { await store.actions.verifyCustomer({ tableId: table.id, sessionId, phone: phone.trim() }); dialog.current?.close(); }
    catch (error) { setStatus(error.message); }
    finally { setPending(false); }
  }
  return createPortal(
    <dialog ref={dialog} className="sw-customer-dialog" aria-label={`Gắn khách hàng · ${table.tableName}`} onClose={onClosed}>
      <form onSubmit={submit}><h2>{`Gắn khách hàng · ${table.tableName}`}</h2>
        <label>Số điện thoại<input name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} placeholder="09xx xxx xxx" value={phone} onChange={event => setPhone(event.target.value)} /></label>
        <label className="sw-customer-check"><input type="checkbox" required checked={checked} onChange={event => setChecked(event.target.checked)} /> Đã đối chiếu số điện thoại trực tiếp với khách tại bàn</label>
        <p role="status" data-error="">{status}</p>
        <div><button type="submit" disabled={pending}>Xác nhận gắn khách</button><button type="button" data-close="" onClick={() => dialog.current.close()}>Đóng</button></div>
      </form>
    </dialog>, document.body);
}

function ConfirmPanel({ store, s, v, image }) {
  const [rejecting, setRejecting] = useState({}), [reasons, setReasons] = useState({});
  return <>
    <h3>Kiểm tra yêu cầu với khách tại bàn</h3>
    <p className="sw-help sw-operational-help">Đọc lại món và ghi chú với khách trước khi nhận. Món cần chế biến sẽ được chuyển vào bếp.</p>
    {v.waiting.length ? v.waiting.map(order => (
      <article key={order.id} className="sw-order">
        <div className="sw-order-head"><strong>{`Khách gửi lúc ${time(order.createdAt)}`}</strong><small>{`Lượt ${shortCode(order)}`}</small></div>
        <ul>{order.items.map((item, i) => <li key={item.id ?? i}><div className="sw-line-item"><FoodPhoto product={item.product} image={image} /><div><b>{`${item.product.name} × ${item.quantity}`}</b>{item.note ? <p className="sw-note">{item.note}</p> : null}</div></div><span>{money(item.price * item.quantity)}</span></li>)}</ul>
        <div className="sw-actions sw-confirm-actions"><SwButton action="confirm" primary data-id={order.id} onClick={() => store.actions.confirmOrder(order.id)}>Nhận yêu cầu</SwButton><SwButton action="show-reject" data-id={order.id} onClick={() => setRejecting(r => ({ ...r, [order.id]: true }))}>Từ chối</SwButton></div>
        <div className="sw-reject" data-reject={order.id} hidden={!rejecting[order.id]}><label>Lý do từ chối<input maxLength={500} placeholder="Ví dụ: khách gửi nhầm món" data-reason={order.id} value={reasons[order.id] || ''} onChange={event => setReasons(r => ({ ...r, [order.id]: event.target.value }))} /></label><SwButton action="reject" data-id={order.id} onClick={() => store.actions.reject(order.id, reasons[order.id] || '')}>Xác nhận từ chối</SwButton></div>
      </article>
    )) : <Empty text="Không có yêu cầu chờ xác nhận" detail="Nhân viên gọi món trực tiếp ở mục Gọi thêm. Yêu cầu mới từ QR sẽ xuất hiện ở đây." />}
  </>;
}

function ReadyPanel({ store, s, v, image }) {
  const cooking = v.active.flatMap(o => o.items).filter(i => i.kdsStatus !== 'DONE');
  return <>
    <h3>{`Mang món đến ${s.table.tableName}`}</h3>
    {v.ready.length ? v.ready.map(item => (
      <article key={item.id} className="sw-ready"><div className="sw-line-item"><FoodPhoto product={item.product} image={image} /><div><div className="sw-ready-name"><strong>{item.product.name}</strong><b className="sw-quantity" aria-label={`Số lượng ${item.quantity}`}>{`× ${item.quantity}`}</b></div><small>{`${item.product.requiresPreparation ? 'Bếp đã làm xong' : 'Phục vụ trực tiếp'} · lượt ${shortCode(item.order)}`}</small>{item.note ? <p className="sw-note">{item.note}</p> : null}</div></div><SwButton action="serve" primary data-item={item.id} onClick={() => store.actions.serve(item.id)}>Đã mang ra</SwButton></article>
    )) : <Empty text="Chưa có món cần mang ra" />}
    {cooking.length ? <section className="sw-progress" aria-label="Trạng thái bếp"><h4><span aria-hidden="true">🍳</span> Bếp đang xử lý</h4>{cooking.map((item, i) => <p key={item.id ?? i}><span className="sw-cooking-item"><b>{item.product.name}</b><strong className="sw-quantity">{`× ${item.quantity}`}</strong></span><span className="sw-cooking-state"><span aria-hidden="true">{item.kdsStatus === 'COOKING' ? '🍳' : '⏱'}</span>{` ${statusText(item)}`}</span></p>)}</section> : null}
  </>;
}

function Cart({ store, s }) {
  const { actions } = store;
  const entries = [...s.cart].filter(([, q]) => q > 0);
  const product = id => s.products.find(p => p.id === id);
  const unavailable = entries.some(([id, q]) => { const p = product(id); return !p?.canOrder || q > (p.maxOrderQuantity ?? 1000); });
  const count = entries.reduce((n, [, q]) => n + q, 0);
  return (
    <section className="sw-cart" id="sw-cart" tabIndex={-1} data-sw-cart="">
      <h3>{`Giỏ món của ${s.table.tableName}`}</h3><a className="sw-menu-return" href="#sw-menu">← Tiếp tục chọn món</a>
      <div className="sw-cart-lines" role="region" aria-label="Các món đã chọn" tabIndex={0}>{entries.length ? entries.map(([id, q]) => { const p = product(id); return (
        <div key={id} className="sw-cart-item"><div><strong>{p.name}</strong><span>{money(p.sellingPrice * q)}</span></div><div className="sw-stepper"><SwButton action="minus" data-product={id} aria-label={`Giảm ${p.name}`} onClick={() => actions.change(id, -1)}>−</SwButton><b>{q}</b><SwButton action="add" data-product={id} aria-label={`Tăng ${p.name}`} onClick={() => actions.change(id, 1)}>+</SwButton></div><input data-sw-input="note" data-product={id} maxLength={500} aria-label={`Ghi chú cho ${p.name}`} placeholder="Ghi chú: ít cay, không hành…" value={s.notes.get(id) || ''} onChange={event => actions.note(id, event.target.value)} /></div>
      ); }) : <p>Giỏ món trống.</p>}</div>
      <div className="sw-cart-footer"><div className="sw-bill-total"><span>Tạm tính</span><strong>{money(entries.reduce((n, [id, q]) => n + product(id).sellingPrice * q, 0))}</strong></div><p data-sw-cart-warning="" hidden={!unavailable}>Giỏ có món thiếu nguyên liệu hoặc vượt số suất còn lại. Giảm số lượng hoặc bỏ món trước khi gửi.</p>{/* Keyed by lock state: a fresh button when it unlocks, so it shows its final colour at once (no fade from the locked style), as before. */}<SwButton key={entries.length && !s.draft && !unavailable ? 'open' : 'locked'} action="send" primary locked={!(entries.length && !s.draft && !unavailable)} onClick={actions.send}>{`Gửi ${count} món`}</SwButton></div>
    </section>
  );
}

function MenuPanel({ store, s, image }) {
  const { actions } = store;
  const result = serviceMenuPage(s.products, { search: s.menuSearch, category: s.category, page: s.menuPage });
  const products = useRef(null), focusSeen = useRef(s.pageFocus);
  useEffect(() => { actions.clampMenuPage(result.page); }, [result.page, actions]);
  useLayoutEffect(() => { if (products.current) products.current.scrollTop = 0; }, [s.menuSearch, s.category, s.menuPage]);
  useEffect(() => { if (focusSeen.current !== s.pageFocus) { focusSeen.current = s.pageFocus; products.current?.focus({ preventScroll: true }); products.current?.scrollIntoView({ block: 'start' }); } }, [s.pageFocus]);
  const categories = [...new Set(s.products.filter(p => p.isActive).map(p => p.category?.name).filter(Boolean))];
  const cartCount = [...s.cart.values()].reduce((sum, q) => sum + q, 0);
  const cartTotal = [...s.cart].reduce((sum, [id, q]) => sum + (s.products.find(p => p.id === id)?.sellingPrice || 0) * q, 0);
  return <>
    {s.draft ? <aside className="sw-draft"><strong>Chưa xác nhận gửi thành công</strong><p>{s.draft.items.map(item => `${s.products.find(p => p.id === item.productId)?.name || 'Món'} × ${item.quantity}`).join(' · ')}</p>{s.draft.sessionId === s.session.id ? <SwButton action="retry" onClick={actions.retry}>Thử gửi lại</SwButton> : <p>Bản nháp thuộc phiên bàn trước, không được gửi cho khách mới.</p>}<SwButton action="discard" onClick={actions.discard}>Xóa bản nháp</SwButton></aside> : null}
    <h3 id="sw-menu" tabIndex={-1}>Chọn món cho bàn</h3>
    <div className="sw-filters"><label>Tìm món<input data-sw-input="menu-search" type="search" placeholder="Tìm món" aria-label="Tìm món" value={s.menuSearch} onChange={event => actions.setMenuSearch(event.target.value)} /></label><label>Nhóm món<select data-sw-input="category" aria-label="Nhóm món" value={s.category} onChange={event => actions.setCategory(event.target.value)}><option value="ALL">Tất cả nhóm</option>{categories.map(name => <option key={name}>{name}</option>)}</select></label></div>
    <div className="sw-menu-layout">
      <div className="sw-menu-results">
        <div className="sw-products" data-sw-products="" role="region" aria-label="Các món trong thực đơn" tabIndex={0} ref={products}>{result.items.length ? result.items.map(p => { const quantity = s.cart.get(p.id) || 0, url = image(p); return (
          <SwButton key={p.id} action="add" className={`sw-product ${s.cart.has(p.id) ? 'sw-product-selected' : ''}`} data-product={p.id} aria-label={`Thêm ${p.name}`} title={p.name} locked={p.canOrder === false || Boolean(s.draft)} onClick={() => actions.change(p.id, 1)}>
            <span className="sw-photo">{url ? <img src={url} alt="" loading="lazy" /> : <span>Chưa có ảnh</span>}</span>
            <span className="sw-product-info"><strong>{p.name}</strong><span data-sw-price="">{money(p.sellingPrice)}</span><small data-sw-stock={p.id}>{p.canOrder === false ? p.availabilityReason || 'Tạm chưa thể đặt' : p.requiresPreparation ? 'Bếp chế biến' : 'Phục vụ trực tiếp'}</small></span>
            <span className="sw-add-mark" aria-hidden="true">+</span><span className="sw-menu-quantity" data-sw-menu-quantity="" aria-hidden="true" hidden={!quantity}>{quantity}</span>
          </SwButton>
        ); }) : <Empty text="Không có món phù hợp" detail="Thử tên khác hoặc chọn tất cả nhóm." />}</div>
        <nav className="sw-menu-pagination" data-sw-pagination="" aria-label="Phân trang thực đơn"><p className="sw-menu-count" role="status">{`${result.start}–${result.end} / ${result.total} món · Trang ${result.page}/${result.pages}`}</p><div className="sw-actions"><SwButton action="menu-prev" locked={result.page === 1} onClick={() => actions.menuPage(-1)}>← Trước</SwButton><SwButton action="menu-next" locked={result.page === result.pages} onClick={() => actions.menuPage(1)}>Sau →</SwButton></div></nav>
      </div>
      <Cart store={store} s={s} />
    </div>
    <a className="sw-cart-access" href="#sw-cart"><span data-sw-cart-count="">{`Giỏ món · ${cartCount} món`}</span><strong data-sw-cart-total="">{money(cartTotal)}</strong><span>Xem giỏ →</span></a>
  </>;
}

function PromotionPanel({ store, s, v }) {
  const { actions } = store;
  const selected = s.session?.checkoutPromotion;
  const discount = v.active.reduce((sum, o) => sum + (o.discountAmount || 0), 0), gross = v.active.reduce((sum, o) => sum + o.totalAmount, 0);
  return (
    <section className="sw-promotion" aria-label="Mã khuyến mãi">
      <div className="sw-promotion-totals"><span>Tiền món</span><strong>{money(gross)}</strong><span>Tổng ưu đãi</span><strong>{`−${money(discount)}`}</strong></div>
      <label htmlFor="sw-promotion-code">Khuyến mãi có thể áp dụng</label>
      <div className="sw-promotion-entry"><select id="sw-promotion-code" data-sw-input="promotion" disabled={!s.promotions.length} value={s.promotionCode} onChange={event => actions.setPromotion(event.target.value)}><option value="">Chọn ưu đãi</option>{s.promotions.map(p => <option key={p.code} value={p.code}>{`${p.name} · Giảm ${money(p.discountAmount)} (${p.code})`}</option>)}</select><SwButton action="apply-promotion" locked={!s.promotions.length} onClick={event => { event.currentTarget.parentElement.querySelector('select')?.blur(); actions.applyPromotion(); }}>Áp dụng</SwButton></div>
      {s.promotionError ? <p className="sw-help" role="status">{s.promotionError}</p> : !s.promotions.length ? <p className="sw-help">Chưa có mã đủ điều kiện cho hóa đơn và khách hiện tại.</p> : null}
      {selected ? <><p className="sw-promotion-applied">Đã áp <strong>{selected.code}</strong>{`: −${money(selected.amount)}`}</p><SwButton action="remove-promotion" onClick={() => actions.applyPromotion(true)}>Bỏ mã</SwButton><p className="sw-help">Nếu gọi thêm món, áp lại mã để tính trên hóa đơn mới.</p></> : <p className="sw-help">Mã thành viên cần gắn khách trước khi áp dụng.</p>}
    </section>
  );
}

function BillPanel({ store, s, v }) {
  const { actions, mayPay } = store;
  const waiting = v.waiting.length, remaining = v.unsettled;
  const cancelled = (s.session.orders || []).filter(order => order.status === 'CANCELLED');
  const closeButton = <SwButton action="close" title="Đóng bàn chưa gọi món" onClick={actions.close}>Đóng bàn</SwButton>;
  const action = waiting || remaining.length
    ? <><div className="sw-checkout-block" id="sw-checkout-reason" role="note"><strong>Chưa thể thanh toán</strong><p>{waiting ? `Cần xác nhận hoặc từ chối ${waiting} yêu cầu của khách trước.` : `Cần mang đủ ${quantities(remaining)} món còn lại ra bàn trước.`}</p>{waiting && remaining.length ? <p>{`Sau đó kiểm tra ${quantities(remaining)} món chưa mang ra.`}</p> : null}</div><SwButton action="tab" primary data-tab={waiting ? 'confirm' : 'ready'} onClick={() => actions.selectTab(waiting ? 'confirm' : 'ready')}>{waiting ? 'Xử lý yêu cầu' : 'Xem món đang phục vụ'}</SwButton>{mayPay ? <SwButton action="checkout" locked aria-describedby="sw-checkout-reason">Thanh toán</SwButton> : null}</>
    : v.active.length
      ? mayPay
        ? <div className="sw-payment"><label>Phương thức thanh toán<select data-sw-input="payment" value={s.paymentMethod} onChange={event => actions.setPayment(event.target.value)}>{[['CASH', 'Tiền mặt'], ['QR_BANKING', 'VNPay'], ['POS_CARD', 'Thẻ']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><p className="sw-help">Với tiền mặt hoặc thẻ, xác nhận sau khi đã nhận đủ tiền. VNPay đang dùng môi trường thử nghiệm.</p><SwButton action="checkout" primary onClick={actions.checkout}>Thanh toán</SwButton></div>
        : <p className="sw-alert">Bàn đã phục vụ đủ món. Báo thu ngân để nhận tiền và đóng bàn.</p>
      : closeButton;
  return <>
    <h3>Hóa đơn chung của bàn</h3>
    <div className="sw-bill-layout">
      <aside className="sw-checkout" aria-label="Thanh toán của bàn"><div className="sw-bill-total"><span>Tổng thanh toán</span><strong>{money(v.total)}</strong></div><p className="sw-help">{`${v.active.length} lượt đã nhận · ${quantities(v.active.flatMap(order => order.items))} món`}</p>{mayPay && v.active.length ? <PromotionPanel store={store} s={s} v={v} /> : null}{action}</aside>
      <section className="sw-bill-orders" aria-label="Các lượt gọi món đã nhận" tabIndex={0}>
        {v.active.length ? v.active.map(order => (
          <details key={order.id} className="sw-order sw-bill-order" data-sw-order={order.id}><summary><strong>{`Lượt ${time(order.createdAt)}`}</strong> <span>{`${quantities(order.items)} món · ${money(order.finalAmount)}`}</span></summary><p className="sw-help">{`${order.source === 'CUSTOMER_QR' ? 'Khách gửi QR' : 'Nhân viên gọi món'} · lượt ${shortCode(order)}`}</p><ul>{order.items.map((item, i) => <li key={item.id ?? i}><div><b>{`${item.product.name} × ${item.quantity}`}</b><small>{statusText(item)}</small>{item.note ? <p className="sw-note">{item.note}</p> : null}</div><span>{money(item.price * item.quantity)}</span></li>)}</ul>{order.discountAmount ? <p className="sw-help">{`Tổng ưu đãi: −${money(order.discountAmount)}`}</p> : null}<p><strong>{`Thành tiền: ${money(order.finalAmount)}`}</strong></p></details>
        )) : <Empty text="Chưa có món đã nhận" />}
        {cancelled.length ? <details className="sw-history"><summary>{`Các yêu cầu đã từ chối (${cancelled.length})`}</summary>{cancelled.map(order => <p key={order.id}>{`Lượt ${time(order.createdAt)}: ${order.note || 'Đã từ chối'}`}</p>)}</details> : null}
      </section>
    </div>
  </>;
}

const TABS = ['confirm', 'ready', 'menu', 'bill'];
function TableView({ store, s }) {
  const { actions } = store, image = useImage(store);
  const table = s.table, v = sessionView(s.session);
  const [party, setParty] = useState(() => String(Math.min(2, table.seatingCapacity || 1)));
  const [customerOpen, setCustomerOpen] = useState(false);
  const tabs = useRef(null), focusSeen = useRef(s.tabFocus);
  useEffect(() => { if (focusSeen.current !== s.tabFocus) { focusSeen.current = s.tabFocus; tabs.current?.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true }); } }, [s.tabFocus]);
  const mayClose = Boolean(s.session) && !(s.session.orders || []).some(order => ['AWAITING_CONFIRMATION', 'PENDING'].includes(order.status));
  function keys(event) {
    if (s.busy || !event.target.matches('[role="tab"]')) return;
    let index = TABS.indexOf(s.tab);
    if (event.key === 'ArrowRight') index = (index + 1) % TABS.length;
    else if (event.key === 'ArrowLeft') index = (index + TABS.length - 1) % TABS.length;
    else if (event.key === 'Home') index = 0;
    else if (event.key === 'End') index = TABS.length - 1;
    else return;
    event.preventDefault(); actions.selectTab(TABS[index]);
  }
  const customer = s.session?.verifiedCustomer;
  const blocked = table.status === 'RESERVED' || table.pendingOrderCount;
  return <>
    <div className="sw-heading sw-table-heading">
      <div><SwButton action="back" onClick={actions.back}>← Danh sách bàn</SwButton><h2>{table.tableName}</h2><p>{s.session ? 'Đang phục vụ' : table.status === 'RESERVED' ? 'Đã đặt trước' : 'Bàn chưa mở phục vụ'}</p></div>
      <div className="sw-actions"><SwButton action="view-qr" onClick={actions.viewQr}>Xem QR</SwButton><span data-sw-empty-close="">{mayClose ? <SwButton action="close" title="Đóng bàn chưa gọi món" onClick={actions.close}>Đóng bàn</SwButton> : null}</span><SwButton action="refresh" onClick={actions.refresh}><Icon name="refresh" />{s.refreshing ? 'Đang cập nhật…' : 'Làm mới'}</SwButton></div>
    </div>
    {s.session ? <>
      <div data-sw-customer=""><div className={`sw-customer ${customer ? '' : 'sw-customer-guest'}`}><div><strong>{customer ? `Khách: ${customer.fullName}` : 'Khách vãng lai'}</strong>{customer ? <p>{customer.phone}</p> : null}</div>{customer ? <SwButton action="clear-customer" onClick={actions.clearCustomer}>Bỏ gắn khách</SwButton> : <SwButton action="verify-customer" onClick={() => setCustomerOpen(true)}>Gắn khách hàng</SwButton>}</div></div>
      <div data-sw-calls="">{(s.serviceRequests || []).map(call => <div key={call.id} className="sw-service-call"><div><strong>{call.kind === 'BILL' ? 'Khách yêu cầu thanh toán' : 'Khách cần nhân viên hỗ trợ'}</strong><small>{`Gửi lúc ${time(call.createdAt)}`}</small></div><SwButton action="resolve-call" data-id={call.id} onClick={() => actions.resolveCall(call.id)}>Đã hỗ trợ</SwButton></div>)}</div>
      <div data-sw-dispatch=""><DispatchNotice status={tableDispatchStatus(s.session.orders || [])} /></div>
      <div className="sw-table-summary" data-sw-summary=""><span><b>{v.waiting.length}</b> chờ xác nhận</span><span><b>{quantities(v.ready)}</b> món sẵn sàng</span><span><b>{money(v.total)}</b> tiền món</span></div>
      <div className="sw-tabs" role="tablist" aria-label="Công việc tại bàn" ref={tabs} onKeyDown={keys}>{[['confirm', 'Chờ xác nhận', v.waiting.length], ['ready', 'Món sẵn sàng', quantities(v.ready)], ['menu', 'Gọi thêm', null], ['bill', 'Hóa đơn', null]].map(([id, label, count]) => (
        <SwButton key={id} action="tab" role="tab" id={`sw-tab-${id}`} aria-controls="sw-panel" aria-selected={s.tab === id} tabIndex={s.tab === id ? 0 : -1} className={s.tab === id ? 'sw-active' : ''} data-tab={id} onClick={() => actions.selectTab(id)}>{label}{count ? <>{' '}<span>{count}</span></> : null}</SwButton>
      ))}</div>
      <div className="sw-content" data-sw-panel="" id="sw-panel" role="tabpanel" tabIndex={0} aria-labelledby={`sw-tab-${s.tab}`}>
        {s.tab === 'confirm' ? <ConfirmPanel key={s.panelEpoch} store={store} s={s} v={v} image={image} /> : s.tab === 'ready' ? <ReadyPanel store={store} s={s} v={v} image={image} /> : s.tab === 'menu' ? <MenuPanel store={store} s={s} image={image} /> : <BillPanel store={store} s={s} v={v} />}
      </div>
      {customerOpen ? <CustomerDialog store={store} table={table} sessionId={s.session.id} onClosed={() => setCustomerOpen(false)} /> : null}
    </> : (
      <div className="sw-empty"><h3>{table.pendingOrderCount ? 'Bàn còn đơn cũ chưa thanh toán' : 'Bàn trống'}</h3><p>{table.pendingOrderCount ? 'Thu ngân cần xử lý đơn cũ trong mục Mang đi và đơn cũ trước khi mở bàn.' : ''}</p>
        {blocked ? null : <label className="sw-party-size">Số khách thực tế <input data-sw-input="party-size" type="number" min={1} max={table.seatingCapacity || 1} value={party} onChange={event => setParty(event.target.value)} /></label>}
        <SwButton action="open" primary locked={Boolean(blocked)} onClick={() => actions.open(Number(party || 1))}>Mở bàn phục vụ</SwButton>
      </div>
    )}
  </>;
}

/** Workspace contents; the host element (given by the caller) carries .service-workspace and aria-busy. */
export function ServiceWorkspaceBody({ store }) {
  const s = useSyncExternalStore(store.subscribe, store.getState);
  if (s.phase === 'loading') return <p className="sw-empty">Đang tải bàn phục vụ…</p>;
  if (s.phase === 'error') return <Busy.Provider value={s.busy}><p data-sw-message="" role="status" className="sw-message sw-error">{s.message}</p><SwButton action="refresh" onClick={store.retryLoad}>{s.refreshing ? 'Đang cập nhật…' : 'Thử lại'}</SwButton></Busy.Provider>;
  const sync = `${s.syncError ? 'Chưa cập nhật được dữ liệu' : s.lastUpdated ? 'Đã cập nhật' : 'Đang tải dữ liệu…'}${s.lastUpdated ? ` · Lần cuối ${s.lastUpdated.toLocaleTimeString('vi-VN')}` : ''}`;
  return (
    <Busy.Provider value={s.busy}>
      {s.table ? <p className="sw-sync" data-sw-sync="" role="status">{sync}</p> : null}
      <p className={`sw-message ${s.bad ? 'sw-error' : ''}`} data-sw-message="" role="status" hidden={!s.message}>{s.message}</p>
      {s.table ? <TableView key={s.table.id} store={store} s={s} /> : <ListView store={store} s={s} />}
    </Busy.Provider>
  );
}

/** Host element with the workspace class and busy state; extra props go on the host (e.g. data-service-pane, hidden). */
export function ServiceWorkspace({ store, ...hostProps }) {
  const busy = useSyncExternalStore(store.subscribe, () => store.getState().busy);
  useEffect(() => store.start(), [store]);
  return <div {...hostProps} className={['service-workspace', hostProps.className].filter(Boolean).join(' ')} aria-busy={String(busy)}><ServiceWorkspaceBody store={store} /></div>;
}

// Table service workspace: same markup and classes as the previous string templates
// (service-workspace.css applies unchanged). State and actions live in service-store.js.
import './service-styles.js';
import { CheckField, DialogFrame, Field } from '@dusko/ui/react/DialogFrame.jsx';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { DataTable, FilterChips, Icon, SearchField, StatusBadge, Tabs, ToneBadge, FilterSelect, ClearFiltersButton } from '@dusko/ui/react/components.jsx';
import { DispatchNotice } from '../kitchen/DispatchNotice.jsx';
import { tableDispatchStatus } from '../kitchen/kitchen-dispatch.js';
import { filterServiceMenu } from './service-menu.js';
import { bookingText, filterServiceTables, seatedFor, serviceTableFilters, tableStatus, tableTask } from './service-tables.js';
import { ReservationsPanel } from './ReservationsPanel.jsx';
import { dishName, lineProductId, money, PAYMENT_LABELS, quantities, sessionView, shortCode, statusText, time } from './service-store.js';
import { openDishOptions } from './DishOptionsDialog.jsx';
import { openAdjustBill, openCancelItems, openMerge, openMoveItems, openMoveTable, openPartySize, openPayItems, openPayment, openSplitBill, openWalkOut } from './AdjustDialogs.jsx';

const Busy = createContext(false);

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
  return <span className="sw-line-photo">{url ? <img src={url} alt={product?.name || 'Món ăn'} loading="lazy" /> : null}</span>;
}

// Every card has the same five slots in the same place, whatever the table's state: name and
// badge on top, people/seats then seated time, the running bill on the right, the next step at
// the bottom. A slot without data stays empty so the grid reads row by row.
function TableCard({ table, mayPay, opening, onOpen }) {
  const status = tableStatus(table, mayPay), task = tableTask(table, mayPay);
  const seated = table.status === 'SERVING' ? seatedFor(table.sessionOpenedAt) : '';
  const people = table.partySize ? `${table.partySize} khách` : table.seatingCapacity ? `${table.seatingCapacity} chỗ` : '';
  const total = Number(table.sessionTotal ?? table.currentTotal);
  const info = opening ? 'Đang mở bàn…' : [people, seated].filter(Boolean).join(' · ');
  return (
    <SwButton action="table" className={`sw-table ui-tone--${status.tone}`} data-state={table.status} data-status={status.key} data-id={table.id} title={table.tableName} onClick={onOpen}>
      <strong className="sw-table-name" data-slot="name">{table.tableName}</strong>
      <ToneBadge tone={status.tone} data-slot="status">{status.label}</ToneBadge>
      <span className="sw-table-info" data-slot="info">{info}</span>
      <b className="sw-table-total" data-slot="total">{Number.isFinite(total) && total > 0 ? money(total) : ''}</b>
      <span className="sw-table-task" data-slot="task">{table.mergedIntoTableName ? `Gộp với ${table.mergedIntoTableName}` : task || bookingText(table) || (table.status === 'RESERVED' ? 'Khách đã đặt bàn' : table.status === 'EMPTY' ? 'Sẵn sàng đón khách' : 'Không có việc chờ')}</span>
    </SwButton>
  );
}

function ListView({ store, s }) {
  const { actions } = store;
  const [bookings, setBookings] = useState(false);
  const tables = filterServiceTables(s.tables, { search: s.search, filter: s.filter, mayPay: store.mayPay });
  if (bookings) return <ReservationsPanel store={store} tables={s.tables.filter(t => t.isActive !== false)} onClose={() => setBookings(false)} />;
  return <>
    <div className="sw-table-controls">
      <SearchField placeholder="Tìm theo tên bàn" label="Tìm bàn" data-sw-input="table-search" value={s.search} onChange={actions.setSearch} />
      <FilterChips label="Lọc bàn theo trạng thái" items={serviceTableFilters(store.mayPay)} value={s.filter} onChange={actions.setFilter} chipProps={id => ({ 'data-sw-filter': id })} />
      <ClearFiltersButton disabled={!s.search && s.filter === 'ALL'} onClick={() => { actions.setSearch(''); actions.setFilter('ALL'); }} />
      <div className="sw-table-tools"><SwButton action="bookings" className="sw-button" onClick={() => setBookings(true)}>Đặt bàn</SwButton>
      <SwButton action="refresh" className="sw-button sw-refresh" onClick={actions.refresh}><Icon name="refresh" />{s.refreshing ? 'Đang cập nhật…' : 'Làm mới'}</SwButton></div>
    </div>
    <div className="sw-tables">
      {tables.length
        ? <section className="sw-table-group" aria-label="Danh sách bàn"><div className="sw-table-grid">{tables.map(table => <TableCard key={table.id} table={table} mayPay={store.mayPay} opening={s.openingTableId === table.id} onOpen={() => actions.openTable(table.id)} />)}</div></section>
        : <Empty text="Không có bàn phù hợp" detail="Thử tên bàn khác hoặc chọn Tất cả." />}
    </div>
  </>;
}

/** Attach a verified guest to the table session (phone checked in person). */
function CustomerDialog({ store, table, sessionId, onClosed }) {
  const dialog = useRef(null);
  const [phone, setPhone] = useState(''), [checked, setChecked] = useState(false), [status, setStatus] = useState(''), [pending, setPending] = useState(false);
  async function submit() {
    setPending(true); setStatus('');
    try { await store.actions.verifyCustomer({ tableId: table.id, sessionId, phone: phone.trim() }); dialog.current?.close(); }
    catch (error) { setStatus(error.message); }
    finally { setPending(false); }
  }
  return createPortal(
    <DialogFrame dialogRef={dialog} className="sw-customer-dialog" title={`Gắn khách hàng · ${table.tableName}`} label={`Gắn khách hàng · ${table.tableName}`} size="sm"
      onClose={onClosed} onSubmit={submit} submitLabel="Gắn khách" pending={pending} pendingLabel="Đang xác nhận…" cancelLabel="Đóng" error={status} focus="input[name=phone]">
      <div className="ui-form-stack">
        <Field label="Số điện thoại" required><input name="phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={20} placeholder="09xx xxx xxx" value={phone} onChange={event => setPhone(event.target.value)} /></Field>
        <CheckField label="Đã đối chiếu số điện thoại trực tiếp với khách tại bàn" required checked={checked} onChange={event => setChecked(event.target.checked)} />
      </div>
    </DialogFrame>, document.body);
}

function ConfirmPanel({ store, s, v, image }) {
  const [rejecting, setRejecting] = useState({}), [reasons, setReasons] = useState({});
  const [itemReject, setItemReject] = useState(null), [itemReason, setItemReason] = useState('');
  return <>
    <h3 className="ui-sr-only">Yêu cầu chờ xác nhận</h3>
    {v.waiting.length ? v.waiting.map(order => (
      <article key={order.id} className="sw-order">
        <div className="sw-order-head">
          <div><strong>{`Khách gửi lúc ${time(order.createdAt)}`}</strong><small>{` · Lượt ${shortCode(order)}`}</small></div>
          <div className="sw-actions sw-confirm-actions">
            <SwButton action="confirm" primary data-id={order.id} onClick={() => store.actions.confirmOrder(order.id)}>Nhận yêu cầu</SwButton>
            <SwButton action="show-reject" data-id={order.id} onClick={() => { setItemReject(null); setRejecting(r => ({ ...r, [order.id]: !r[order.id] })); }}>Từ chối cả lượt</SwButton>
          </div>
        </div>
        <DataTable headers={['Món', 'SL', 'Đơn giá', 'Ghi chú', 'Thành tiền', 'Thao tác']} tableClassName="mod-compact sw-data-table">
          {order.items.map((item, i) => (
            <tr key={item.id ?? i}>
              <td><div className="sw-line-item"><FoodPhoto product={item.product} image={image} /><b>{dishName(item)}</b></div></td>
              <td>{item.quantity}</td>
              <td>{money(item.price)}</td>
              <td>{item.note ? <span className="sw-note">{item.note}</span> : '—'}</td>
              <td>{money(item.price * item.quantity)}</td>
              <td className="mod-actions-cell">
                {item.id ? <button type="button" className="sw-button sw-button--sm sw-danger" data-sw="show-reject-item" data-item={item.id} onClick={() => { setRejecting(r => ({ ...r, [order.id]: false })); setItemReject({ orderId: order.id, itemId: item.id, name: dishName(item) }); setItemReason(''); }}>Từ chối</button> : null}
              </td>
            </tr>
          ))}
        </DataTable>
        {itemReject?.orderId === order.id ? (
          <div className="sw-reject" data-reject-item={itemReject.itemId}>
            <label>{`Lý do từ chối "${itemReject.name}"`}
              <input maxLength={500} placeholder="Ví dụ: tạm hết nguyên liệu" data-item-reason={itemReject.itemId} value={itemReason} onChange={event => setItemReason(event.target.value)} />
            </label>
            <div className="sw-actions sw-reject-actions">
              <SwButton action="reject-item" data-item={itemReject.itemId} locked={!itemReason.trim()} onClick={() => { store.actions.rejectItem(order.id, itemReject.itemId, itemReason); setItemReject(null); setItemReason(''); }}>Xác nhận từ chối món</SwButton>
              <button type="button" className="sw-button" onClick={() => { setItemReject(null); setItemReason(''); }}>Hủy</button>
            </div>
          </div>
        ) : null}
        <div className="sw-reject" data-reject={order.id} hidden={!rejecting[order.id]}>
          <label>Lý do từ chối cả lượt<input maxLength={500} placeholder="Ví dụ: khách gửi nhầm món" data-reason={order.id} value={reasons[order.id] || ''} onChange={event => setReasons(r => ({ ...r, [order.id]: event.target.value }))} /></label>
          <SwButton action="reject" data-id={order.id} locked={!(reasons[order.id] || '').trim()} onClick={() => store.actions.reject(order.id, reasons[order.id] || '')}>Xác nhận từ chối</SwButton>
        </div>
      </article>
    )) : <Empty text="Không có yêu cầu chờ xác nhận" detail="Nhân viên gọi món trực tiếp ở mục Gọi thêm. Yêu cầu mới từ QR sẽ xuất hiện ở đây." />}
  </>;
}

const kdsBadgeTone = item => item.servedAt ? 'success' : item.kdsStatus === 'DONE' ? 'primary' : item.kdsStatus === 'COOKING' ? 'info' : 'warning';

function ReadyPanel({ store, s, v, image }) {
  const cooking = v.active.flatMap(o => (o.items || []).map(i => ({ ...i, order: o }))).filter(i => i.kdsStatus !== 'DONE');
  return <div className="sw-ready-stack">
    <h3 className="ui-sr-only">{`Mang món đến ${s.table.tableName}`}</h3>
    <section aria-label="Sẵn sàng mang ra">
      <div className="sw-section-head"><h4>Sẵn sàng mang ra</h4>{v.ready.length ? <StatusBadge tone="success">{`${quantities(v.ready)} phần`}</StatusBadge> : null}</div>
      {v.ready.length ? (
        <DataTable headers={['Món', 'SL', 'Nguồn', 'Lượt', 'Ghi chú', 'Thao tác']} tableClassName="mod-compact sw-data-table">
          {v.ready.map(item => (
            <tr key={item.id} className="sw-ready-row">
              <td><div className="sw-line-item"><FoodPhoto product={item.product} image={image} /><strong>{dishName(item)}</strong></div></td>
              <td><b className="sw-quantity" aria-label={`Số lượng ${item.quantity}`}>{`× ${item.quantity}`}</b></td>
              <td><ToneBadge tone={item.product.requiresPreparation ? 'info' : 'primary'}>{item.product.requiresPreparation ? 'Bếp đã xong' : 'Phục vụ ngay'}</ToneBadge></td>
              <td><span className="sw-table-meta">{shortCode(item.order)}</span></td>
              <td>{item.note ? <span className="sw-note">{item.note}</span> : '—'}</td>
              <td className="mod-actions-cell"><SwButton action="serve" primary data-item={item.id} onClick={() => store.actions.serve(item.id)}>Đã mang ra</SwButton></td>
            </tr>
          ))}
        </DataTable>
      ) : <Empty text="Chưa có món cần mang ra" />}
    </section>
    {cooking.length ? (
      <section aria-label="Trạng thái bếp">
        <div className="sw-section-head"><h4>Bếp đang xử lý</h4><StatusBadge tone="info">{`${quantities(cooking)} phần`}</StatusBadge></div>
        <DataTable headers={['Món', 'SL', 'Lượt', 'Giờ gọi', 'Ghi chú', 'Trạng thái']} tableClassName="mod-compact sw-data-table">
          {cooking.map((item, i) => (
            <tr key={item.id ?? i}>
              <td><div className="sw-line-item"><FoodPhoto product={item.product} image={image} /><b>{dishName(item)}</b></div></td>
              <td>{`× ${item.quantity}`}</td>
              <td><span className="sw-table-meta">{shortCode(item.order)}</span></td>
              <td><span className="sw-table-meta">{time(item.order.createdAt)}</span></td>
              <td>{item.note ? <span className="sw-note">{item.note}</span> : '—'}</td>
              <td><StatusBadge tone={kdsBadgeTone(item)}>{statusText(item)}</StatusBadge></td>
            </tr>
          ))}
        </DataTable>
      </section>
    ) : null}
  </div>;
}

export function QtyInput({ value, max = 1000, label, disabled = false, onCommit }) {
  const [draft, setDraft] = useState(String(value));
  useEffect(() => { setDraft(String(value)); }, [value]);
  const commit = raw => {
    const trimmed = String(raw).trim();
    if (!trimmed) { setDraft(String(value)); return; }
    const num = Math.floor(Number(trimmed));
    if (!Number.isFinite(num) || num < 0) { setDraft(String(value)); return; }
    const clamped = Math.min(max, num);
    setDraft(String(clamped));
    if (clamped !== value) onCommit(clamped);
  };
  return (
    <input type="number" className="sw-qty-input" inputMode="numeric" min={0} max={max} step={1}
      aria-label={label} data-sw-input="qty" disabled={disabled} value={draft}
      onChange={event => {
        setDraft(event.target.value);
        const num = Math.floor(Number(event.target.value));
        if (event.target.value !== '' && Number.isFinite(num) && num >= 1 && num <= max && num !== value) {
          onCommit(num);
        }
      }}
      onBlur={event => commit(event.target.value)}
      onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit(event.currentTarget.value); event.currentTarget.blur(); } }} />
  );
}

function Cart({ store, s, image }) {
  const { actions } = store;
  const entries = [...s.cart].filter(([, q]) => q > 0);
  const product = id => s.products.find(p => p.id === lineProductId(id));
  const unavailable = entries.some(([id, q]) => { const p = product(id); return !p?.canOrder || q > (p.maxOrderQuantity ?? 1000); });
  const count = entries.reduce((n, [, q]) => n + q, 0);
  return (
    <section className="sw-cart" id="sw-cart" tabIndex={-1} data-sw-cart="">
      <h3>{`Giỏ món của ${s.table.tableName}`}</h3><a className="sw-menu-return" href="#sw-menu">← Tiếp tục chọn món</a>
      <div className="sw-cart-lines" role="region" aria-label="Các món đã chọn" tabIndex={0}>{entries.length ? entries.map(([id, q]) => { const p = product(id); return (
        <div key={id} className="sw-cart-item">
          <div className="sw-cart-item-head">
            <FoodPhoto product={p} image={image} />
            <div className="sw-cart-item-title"><strong>{p.name}</strong>{s.choices?.get(id)?.label ? <small className="sw-cart-options">{s.choices.get(id).label}</small> : null}<span>{money(p.sellingPrice * q)}</span></div>
            <button type="button" className="sw-cart-remove" aria-label={`Xóa ${p.name}`} title="Xóa khỏi giỏ" onClick={() => actions.setQuantity(id, 0)}>×</button>
          </div>
          <div className="sw-stepper">
            <SwButton action="minus" data-product={id} aria-label={`Giảm ${p.name}`} onClick={() => actions.change(id, -1)}>−</SwButton>
            <QtyInput value={q} max={Math.min(1000, p.maxOrderQuantity ?? 1000)} label={`Số lượng ${p.name}`} disabled={Boolean(s.draft)} onCommit={next => actions.setQuantity(id, next)} />
            <SwButton action="add" data-product={id} aria-label={`Tăng ${p.name}`} onClick={() => actions.change(id, 1)}>+</SwButton>
          </div>
          <input data-sw-input="note" data-product={id} maxLength={500} aria-label={`Ghi chú cho ${p.name}`} placeholder="Ghi chú: ít cay, không hành…" value={s.notes.get(id) || ''} onChange={event => actions.note(id, event.target.value)} />
        </div>
      ); }) : <p className="sw-cart-empty">Giỏ món trống.</p>}</div>
      <div className="sw-cart-footer"><div className="sw-bill-total"><span>Tạm tính</span><strong>{money(entries.reduce((n, [id, q]) => n + product(id).sellingPrice * q, 0))}</strong></div><p data-sw-cart-warning="" hidden={!unavailable}>Giỏ có món thiếu nguyên liệu hoặc vượt số suất còn lại. Giảm số lượng hoặc bỏ món trước khi gửi.</p><SwButton key={entries.length && !s.draft && !unavailable ? 'open' : 'locked'} action="send" primary locked={!(entries.length && !s.draft && !unavailable)} onClick={actions.send}>{`Gửi ${count} món`}</SwButton></div>
    </section>
  );
}

function MenuPanel({ store, s, image }) {
  const { actions } = store;
  const [onlyAvailable, setOnlyAvailable] = useState(true);
  const allFiltered = filterServiceMenu(s.products, { search: s.menuSearch, category: s.category });
  const unavailableCount = allFiltered.filter(p => p.canOrder === false).length;
  const shownItems = onlyAvailable ? allFiltered.filter(p => p.canOrder !== false) : allFiltered;
  const products = useRef(null);
  useLayoutEffect(() => { if (products.current) products.current.scrollTop = 0; }, [s.menuSearch, s.category, onlyAvailable]);
  const categories = [...new Set(s.products.filter(p => p.isActive).map(p => p.category?.name).filter(Boolean))];
  const cartCount = [...s.cart].reduce((sum, [, q]) => sum + q, 0);
  const cartTotal = [...s.cart].reduce((sum, [id, q]) => sum + (s.products.find(p => p.id === lineProductId(id))?.sellingPrice || 0) * q, 0);
  return <>
    {s.draft ? <aside className="sw-draft"><strong>Chưa xác nhận gửi thành công</strong><p>{s.draft.items.map(item => `${s.products.find(p => p.id === item.productId)?.name || 'Món'} × ${item.quantity}`).join(' · ')}</p>{s.draft.sessionId === s.session.id ? <SwButton action="retry" onClick={actions.retry}>Thử gửi lại</SwButton> : <p>Bản nháp thuộc phiên bàn trước, không được gửi cho khách mới.</p>}<SwButton action="discard" onClick={actions.discard}>Xóa bản nháp</SwButton></aside> : null}
    <h3 id="sw-menu" className="ui-sr-only" tabIndex={-1}>Chọn món cho bàn</h3>
    <div className="mod-filters filter-row sw-filters-row">
      <SearchField placeholder="Tìm theo tên món" label="Tìm món" data-sw-input="menu-search" value={s.menuSearch} onChange={actions.setMenuSearch} />
      <FilterSelect label="Nhóm món" data-sw-input="category" value={s.category} onChange={event => actions.setCategory(event.target.value)}><option value="ALL">Tất cả nhóm món</option>{categories.map(name => <option key={name}>{name}</option>)}</FilterSelect>
      <ClearFiltersButton className="mod-clear" disabled={!s.menuSearch && s.category === 'ALL'} onClick={() => { actions.setMenuSearch(''); actions.setCategory('ALL'); }} />
      <label className="sw-stock-toggle filter-row-end"><input type="checkbox" data-sw-input="only-available" checked={onlyAvailable} onChange={e => setOnlyAvailable(e.target.checked)} /><span>{`Chỉ hiện món còn hàng${unavailableCount ? ` (ẩn ${unavailableCount})` : ''}`}</span></label>
    </div>
    <div className="sw-menu-layout">
      <div className="sw-menu-results">
        <div className="sw-products" data-sw-products="" role="region" aria-label="Các món trong thực đơn" tabIndex={0} ref={products}>{shownItems.length ? shownItems.map(p => { const quantity = [...s.cart].reduce((sum, [key, q]) => lineProductId(key) === p.id ? sum + q : sum, 0), url = image(p); return (
          <SwButton key={p.id} action="add" className={`sw-product ${quantity ? 'sw-product-selected' : ''}`} data-product={p.id} aria-label={`Thêm ${p.name}`} title={p.name} locked={p.canOrder === false || Boolean(s.draft)} onClick={() => p.options?.length ? openDishOptions({ product: p, onAdd: (picks, count) => actions.addWithOptions(p.id, picks, count) }) : actions.change(p.id, 1)}>
            <span className="sw-photo">{url ? <img src={url} alt="" loading="lazy" /> : <span>Chưa có ảnh</span>}</span>
            <span className="sw-product-info"><strong>{p.name}</strong><span data-sw-price="">{money(p.sellingPrice)}</span><small data-sw-stock={p.id}>{p.canOrder === false ? p.availabilityReason || 'Tạm chưa thể đặt' : p.requiresPreparation ? 'Bếp chế biến' : 'Phục vụ trực tiếp'}</small></span>
            <span className="sw-add-mark" aria-hidden="true">+</span><span className="sw-menu-quantity" data-sw-menu-quantity="" aria-hidden="true" hidden={!quantity}>{quantity}</span>
          </SwButton>
        ); }) : <Empty text={onlyAvailable && unavailableCount ? 'Tất cả món đang tạm hết nguyên liệu' : 'Không có món phù hợp'} detail={onlyAvailable && unavailableCount ? 'Bỏ chọn "Chỉ hiện món còn hàng" để xem danh sách món hết hoặc kiểm tra tồn kho chi nhánh.' : 'Thử tên khác hoặc chọn tất cả nhóm.'} />}</div>
      </div>
      <Cart store={store} s={s} image={image} />
    </div>
    <a className="sw-cart-access" href="#sw-cart"><span data-sw-cart-count="">{`Giỏ món · ${cartCount} món`}</span><strong data-sw-cart-total="">{money(cartTotal)}</strong><span>Xem giỏ →</span></a>
  </>;
}

function PromotionPanel({ store, s, onCustomer }) {
  const { actions } = store;
  const selected = s.session?.checkoutPromotion, customer = s.session?.verifiedCustomer;
  return (
    <section className="sw-promotion" aria-label="Mã khuyến mãi">
      <label htmlFor="sw-promotion-code">Khuyến mãi</label>
      <div className="sw-promotion-entry"><select id="sw-promotion-code" data-sw-input="promotion" disabled={!s.promotions.length} value={s.promotionCode} onChange={event => actions.setPromotion(event.target.value)}><option value="">{s.promotions.length ? 'Chọn ưu đãi' : 'Chưa có mã'}</option>{s.promotions.map(p => <option key={p.code} value={p.code}>{`${p.name} · Giảm ${money(p.discountAmount)} (${p.code})`}</option>)}</select><SwButton action="apply-promotion" locked={!s.promotions.length} onClick={event => { event.currentTarget.parentElement.querySelector('select')?.blur(); actions.applyPromotion(); }}>Áp dụng</SwButton></div>
      {s.promotionError ? <p className="sw-help" role="status">{s.promotionError}</p> : null}
      {selected ? <div className="sw-promotion-row"><p className="sw-promotion-applied">Đã áp <strong>{selected.code}</strong>{`: −${money(selected.amount)}`}</p><SwButton action="remove-promotion" onClick={() => actions.applyPromotion(true)}>Bỏ mã</SwButton></div> : null}
      <div className="sw-promotion-row sw-member">{customer ? <><span>{`Thành viên: ${customer.fullName}`}</span><SwButton action="clear-customer" onClick={actions.clearCustomer}>Bỏ gắn</SwButton></> : <SwButton action="verify-customer" onClick={onCustomer}>Gắn khách thành viên</SwButton>}</div>
    </section>
  );
}

function BillPanel({ store, s, v, onCustomer }) {
  const { actions, mayPay } = store;
  const waiting = v.waiting.length, remaining = v.unsettled;
  const orders = s.session.orders || [];
  const rejected = orders.filter(order => order.status === 'CANCELLED' && !(order.itemVoids || []).length);
  const voids = orders.flatMap(order => order.itemVoids || []);
  const settlements = s.session.settlements || [];
  const adjustment = s.session.checkoutAdjustment, surcharge = v.active.reduce((sum, o) => sum + (o.surchargeAmount || 0), 0);
  const gross = v.active.reduce((sum, o) => sum + o.totalAmount, 0), discount = v.active.reduce((sum, o) => sum + (o.discountAmount || 0), 0);
  const closeButton = <SwButton action="close" title="Đóng bàn chưa gọi món" onClick={actions.close}>Đóng bàn</SwButton>;
  const vnpayPending = s.activeVnpay;
  const action = waiting || remaining.length
    ? <><div className="sw-checkout-block" id="sw-checkout-reason" role="note"><strong>Chưa thể thanh toán</strong><p>{waiting ? `Cần xác nhận hoặc từ chối ${waiting} yêu cầu của khách trước.` : `Cần mang đủ ${quantities(remaining)} món còn lại ra bàn trước.`}</p></div><SwButton action="tab" primary data-tab={waiting ? 'confirm' : 'ready'} onClick={() => actions.selectTab(waiting ? 'confirm' : 'ready')}>{waiting ? 'Xử lý yêu cầu' : 'Xem món đang phục vụ'}</SwButton>{mayPay ? <SwButton action="checkout" locked aria-describedby="sw-checkout-reason">Thanh toán</SwButton> : null}</>
    : v.active.length
      ? mayPay
        ? vnpayPending ? (
            <div className="sw-checkout-block sw-vnpay-lock" role="status">
              <strong>{vnpayPending.status === 'REVIEW' ? 'Giao dịch VNPay cần đối soát' : 'Đang chờ thanh toán VNPay'}</strong>
              <p>{vnpayPending.status === 'REVIEW'
                ? 'Kiểm tra sao kê trước khi thu tiền để tránh thu hai lần.'
                : `QR hết hạn lúc ${time(vnpayPending.expiresAt)}. Nếu khách đổi sang tiền mặt/thẻ, hủy QR trước.`}</p>
              {vnpayPending.status === 'PENDING' ? (
                <div className="sw-vnpay-lock-actions">
                  <SwButton action="reopen-vnpay" primary onClick={actions.reopenVnpay}>Mở lại QR</SwButton>
                  <SwButton action="cancel-vnpay" className="sw-button sw-danger" onClick={() => actions.cancelVnpay(vnpayPending.id)}>Hủy QR VNPay</SwButton>
                </div>
              ) : null}
            </div>
          )
          : <div className="sw-payment"><span className="sw-payment-label">Phương thức thanh toán</span><FilterChips className="sw-payment-chips" label="Phương thức thanh toán" value={s.paymentMethod} onChange={actions.setPayment} items={[{ id: 'CASH', label: 'Tiền mặt', tone: 'success' }, { id: 'POS_CARD', label: 'Thẻ', tone: 'info' }, { id: 'QR_BANKING', label: 'VNPay', tone: 'violet' }]} /><SwButton action="checkout" primary onClick={() => s.paymentMethod === 'QR_BANKING' ? actions.checkout() : openPayment(store)}>Thanh toán</SwButton></div>
        : <p className="sw-alert">Bàn đã phục vụ đủ món. Báo thu ngân để nhận tiền và đóng bàn.</p>
      : closeButton;
  return (
    <div className="sw-bill-layout">
      <section className="sw-bill-orders" aria-label="Các lượt gọi món đã nhận">
        {v.active.length ? <div className="sw-bill-tools"><div className="sw-bill-tools-group"><SwButton action="cancel-items" onClick={() => openCancelItems(store)}>Hủy món</SwButton><SwButton action="move-items" onClick={() => openMoveItems(store)}>Chuyển món</SwButton>{mayPay ? <SwButton action="pay-items" onClick={() => openPayItems(store)}>Thanh toán riêng</SwButton> : null}{mayPay ? <SwButton action="split-bill" onClick={() => openSplitBill(store)}>{s.session.billSplit ? `Chia đều · ${s.session.billSplit.paid.length}/${s.session.billSplit.parts}` : 'Chia đều'}</SwButton> : null}</div><SwButton action="walkout" className="sw-button sw-danger" onClick={() => openWalkOut(store)}>Khách bỏ về</SwButton></div> : null}
        {v.active.length ? <table className="sw-bill-table">
          <thead><tr><th scope="col">Món</th><th scope="col">SL</th><th scope="col">Đơn giá</th><th scope="col">Trạng thái</th><th scope="col">Thành tiền</th></tr></thead>
          {v.active.map(order => (
            <tbody key={order.id} data-sw-order={order.id}>
              <tr className="sw-bill-round"><th scope="rowgroup" colSpan={5}>{`Lượt ${time(order.createdAt)} · ${order.source === 'CUSTOMER_QR' ? 'Khách gọi qua QR' : 'Nhân viên gọi'}`}</th></tr>
              {order.items.map((item, i) => <tr key={item.id ?? i}><td><b>{dishName(item)}</b>{item.note ? <span className="sw-note">{item.note}</span> : null}</td><td>{item.quantity}</td><td>{money(item.price)}</td><td><ToneBadge tone={kdsBadgeTone(item)}>{statusText(item)}</ToneBadge></td><td>{money(item.price * item.quantity)}</td></tr>)}
              {order.discountAmount ? <tr className="sw-bill-discount"><td colSpan={4}>Ưu đãi</td><td>{`−${money(order.discountAmount)}`}</td></tr> : null}
            </tbody>
          ))}
        </table> : <Empty text="Chưa có món đã nhận" />}
        {settlements.length ? <details className="sw-history" data-sw-settlements=""><summary>{`Đã thanh toán riêng (${settlements.length})`}</summary>{settlements.map(row => <p key={row.id}>{`${time(row.createdAt)} · ${money(row.amount)} · ${row.payments.map(line => PAYMENT_LABELS[line.method] || line.method).join(' + ')}`}</p>)}</details> : null}
        {voids.length ? <details className="sw-history" data-sw-voids=""><summary>{`Món đã hủy (${quantities(voids)})`}</summary>{voids.map(row => <p key={row.id}>{`${time(row.createdAt)} · ${row.product?.name || 'Món'} × ${row.quantity} · ${row.reason}${row.wasted ? ' · hao hụt' : ''}`}</p>)}</details> : null}
        {rejected.length ? <details className="sw-history"><summary>{`Yêu cầu đã từ chối (${rejected.length})`}</summary>{rejected.map(order => <p key={order.id}>{`Lượt ${time(order.createdAt)}: ${order.note || 'Đã từ chối'}`}</p>)}</details> : null}
      </section>
      <aside className="sw-checkout" aria-label="Thanh toán của bàn">
        <div className="sw-checkout-section">
          <dl className="sw-bill-sum"><div><dt>Tiền món</dt><dd>{money(gross)}</dd></div>{discount ? <div><dt>Ưu đãi</dt><dd>{`−${money(discount)}`}</dd></div> : null}{surcharge ? <div data-sw-surcharge=""><dt>{`Phụ thu${adjustment?.surcharge?.reason ? ` · ${adjustment.surcharge.reason}` : ''}`}</dt><dd>{`+${money(surcharge)}`}</dd></div> : null}{adjustment?.discount ? <div data-sw-manual-discount=""><dt>{`Giảm giá tay · ${adjustment.discount.reason}`}</dt><dd>{`−${money(adjustment.discount.amount)}`}</dd></div> : null}</dl>
          <div className="sw-bill-total"><span>Tổng thanh toán</span><strong>{money(v.total)}</strong></div>
        </div>
        {mayPay && v.active.length ? (
          <div className="sw-checkout-section sw-checkout-adjust">
            <PromotionPanel store={store} s={s} onCustomer={onCustomer} />
            <SwButton action="adjust-bill" className="sw-button sw-prebill" onClick={() => openAdjustBill(store)}>{adjustment ? 'Sửa giảm giá, phụ thu' : 'Giảm giá, phụ thu'}</SwButton>
          </div>
        ) : null}
        <div className="sw-checkout-section">
          {action}
          {v.active.length ? <SwButton action="prebill" className="sw-button sw-prebill" onClick={actions.preBill}>In tạm tính</SwButton> : null}
        </div>
      </aside>
    </div>
  );
}

const TABS = [['confirm', 'Chờ xác nhận'], ['ready', 'Món sẵn sàng'], ['menu', 'Gọi thêm'], ['bill', 'Hóa đơn']];
function TableView({ store, s }) {
  const { actions } = store, image = useImage(store);
  const table = s.table, v = sessionView(s.session);
  const [party, setParty] = useState(() => String(Math.min(2, table.seatingCapacity || 1)));
  const [customerOpen, setCustomerOpen] = useState(false);
  const tabs = useRef(null), focusSeen = useRef(s.tabFocus);
  useEffect(() => { if (focusSeen.current !== s.tabFocus) { focusSeen.current = s.tabFocus; tabs.current?.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true }); } }, [s.tabFocus]);
  const mayClose = Boolean(s.session) && !(s.session.orders || []).some(order => ['AWAITING_CONFIRMATION', 'PENDING'].includes(order.status));
  const blocked = table.status === 'RESERVED' || table.pendingOrderCount;
  const status = s.session ? (tableStatus(table, store.mayPay).key === 'empty' ? { label: 'Đang phục vụ', tone: 'primary' } : tableStatus(table, store.mayPay)) : table.status === 'RESERVED' ? { label: 'Đặt trước', tone: 'info' } : { label: 'Trống', tone: 'neutral' };
  const seated = s.session ? seatedFor(s.session.openedAt || table.sessionOpenedAt) : '';
  const joined = (s.session?.linkedTables || []).filter(row => row.id !== table.id).map(row => row.tableName);
  const meta = s.session ? [s.session.partySize ? `${s.session.partySize} khách` : '', joined.length ? `Gộp với ${joined.join(', ')}` : '', seated ? `Đã ngồi ${seated}` : '', v.total > 0 ? `Tạm tính ${money(v.total)}` : ''].filter(Boolean).join(' · ') : '';
  const tabLabel = (id, label) => id === 'confirm' && v.waiting.length ? `${label} (${v.waiting.length})` : id === 'ready' && quantities(v.ready) ? `${label} (${quantities(v.ready)})` : label;
  return <>
    <button type="button" className="sw-back" data-sw="back" disabled={s.busy} onClick={actions.back}><Icon name="back" />Quay lại</button>
    <div className="sw-heading sw-table-heading">
      <div className="sw-title"><h2>{table.tableName}</h2><ToneBadge tone={status.tone}>{status.label}</ToneBadge>{meta ? <span className="sw-title-meta">{meta}</span> : null}</div>
      <div className="sw-actions sw-table-actions"><SwButton action="view-qr" onClick={actions.viewQr}>Xem QR</SwButton>{s.session?.status === 'OPEN' ? <><SwButton action="party-size" onClick={() => openPartySize(store)}>Số khách</SwButton><SwButton action="move-table" onClick={() => openMoveTable(store)}>Chuyển bàn</SwButton><SwButton action="merge" onClick={() => openMerge(store)}>Gộp bàn</SwButton></> : null}<span data-sw-empty-close="">{mayClose ? <SwButton action="close" title="Đóng bàn chưa gọi món" onClick={actions.close}>Đóng bàn</SwButton> : null}</span><SwButton action="refresh" onClick={actions.refresh}><Icon name="refresh" />{s.refreshing ? 'Đang cập nhật…' : 'Làm mới'}</SwButton></div>
    </div>
    {s.session ? <>
      <div data-sw-calls="">{(s.serviceRequests || []).map(call => <div key={call.id} className="sw-service-call"><div><strong>{call.kind === 'BILL' ? 'Khách yêu cầu thanh toán' : 'Khách cần nhân viên hỗ trợ'}</strong><small>{`Gửi lúc ${time(call.createdAt)}`}</small></div><SwButton action="resolve-call" data-id={call.id} onClick={() => actions.resolveCall(call.id)}>Đã hỗ trợ</SwButton></div>)}</div>
      <div data-sw-dispatch=""><DispatchNotice status={tableDispatchStatus(s.session.orders || [])} /></div>
      <div ref={tabs}><Tabs className="sw-section-tabs" label="Công việc tại bàn" idPrefix="sw-tab" panelId="sw-panel" items={TABS.map(([id, label]) => ({ id, label: tabLabel(id, label) }))} value={s.tab} onChange={id => !s.busy && actions.selectTab(id)} tabProps={id => ({ 'data-sw': 'tab', 'data-tab': id, disabled: s.busy || undefined })} /></div>
      <div className="sw-content" data-sw-panel="" id="sw-panel" role="tabpanel" tabIndex={0} aria-labelledby={`sw-tab-${s.tab}`}>
        {s.tab === 'confirm' ? <ConfirmPanel key={s.panelEpoch} store={store} s={s} v={v} image={image} /> : s.tab === 'ready' ? <ReadyPanel store={store} s={s} v={v} image={image} /> : s.tab === 'menu' ? <MenuPanel store={store} s={s} image={image} /> : <BillPanel store={store} s={s} v={v} onCustomer={() => setCustomerOpen(true)} />}
      </div>
      {customerOpen ? <CustomerDialog store={store} table={table} sessionId={s.session.id} onClosed={() => setCustomerOpen(false)} /> : null}
    </> : (
      <div className="sw-empty"><h3>{table.pendingOrderCount ? 'Bàn còn đơn cũ chưa thanh toán' : 'Bàn trống'}</h3><p>{table.pendingOrderCount ? 'Thu ngân cần xử lý đơn cũ trong mục Mang đi và đơn cũ trước khi mở bàn.' : ''}</p>
        {blocked ? null : <label className="sw-party-size">Số khách thực tế <input data-sw-input="party-size" type="number" min={1} max={200} value={party} onChange={event => setParty(event.target.value)} /></label>}
        {table.nextReservation && !blocked ? <SwButton action="seat-booking" primary onClick={() => actions.seatReservation(table.nextReservation.id)}>{`Nhận khách đặt · ${table.nextReservation.customerName} · ${table.nextReservation.partySize} khách`}</SwButton> : null}
        <SwButton action="open" primary={!table.nextReservation} locked={Boolean(blocked)} onClick={() => actions.open(Number(party || 1))}>Mở bàn phục vụ</SwButton>
      </div>
    )}
  </>;
}

/** Workspace contents; the host element (given by the caller) carries .service-workspace and aria-busy. */
export function ServiceWorkspaceBody({ store }) {
  const s = useSyncExternalStore(store.subscribe, store.getState);
  if (s.phase === 'loading') return <p className="sw-empty">Đang tải bàn phục vụ…</p>;
  if (s.phase === 'error') return <Busy.Provider value={s.busy}><p data-sw-message="" role="status" className="sw-message sw-error">{s.message}</p><SwButton action="refresh" onClick={store.retryLoad}>{s.refreshing ? 'Đang cập nhật…' : 'Thử lại'}</SwButton></Busy.Provider>;
  return (
    <Busy.Provider value={s.busy}>
      {s.syncError ? <p className="sw-sync sw-sync-error" data-sw-sync="" role="status">{`Mất kết nối, đang thử lại${s.lastUpdated ? ` · dữ liệu lúc ${s.lastUpdated.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : ''}`}</p> : null}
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

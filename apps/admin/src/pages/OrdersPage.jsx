// Phục vụ & thu ngân: table service (shared workspace), takeaway orders (same visual menu/cart
// experience as table ordering) and legacy/takeaway order list (shared filters + PagedTable).
// Payment, receipts, order creation and offline sync stay engine actions (data-action).
import { useState, useSyncExternalStore } from 'react';
import { API_BASE, dateTime, money } from '@dusko/core/api.js';
import { hasRole, canAdminister } from '@dusko/core/permissions.js';
import { sharedToast } from '@dusko/ui/components/toast.js';
import { createServiceStore } from '@dusko/features/service/service-store.js';
import { QtyInput, ServiceWorkspace } from '@dusko/features/service/ServiceWorkspace.jsx';
import { openDishOptions } from '@dusko/features/service/DishOptionsDialog.jsx';
import { filterServiceMenu } from '@dusko/features/service/service-menu.js';
import { ProductPhoto } from '@dusko/features/service/ProductPhoto.jsx';
import { ClearFiltersButton, FilterSelect, SearchField, Tabs } from '@dusko/ui/react/components.jsx';
import { pendingFor, readQueue } from '../offline.js';
import { Badge, Btn, Empty, OriginBadge, PagedTable } from './kit.jsx';

const SECTIONS = [['tables', 'Phục vụ tại bàn'], ['takeaway', 'Tạo đơn mang đi'], ['orders', 'Đơn mang đi & đơn cũ']];
const fold = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim();

function Takeaway({ engine }) {
  const { state } = engine;
  const products = (state.data.products || []).filter(p => p.isActive);
  const categories = [...new Set(products.map(p => p.category?.name).filter(Boolean))];
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('ALL');
  const [onlyAvailable, setOnlyAvailable] = useState(true);

  const allFiltered = filterServiceMenu(products, { search, category });
  const unavailableCount = allFiltered.filter(p => p.canOrder === false).length;
  const shown = onlyAvailable ? allFiltered.filter(p => p.canOrder !== false) : allFiltered;
  const cart = state.cart || [];
  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  const qtyFor = productId => cart.filter(item => item.productId === productId).reduce((sum, item) => sum + item.quantity, 0);

  const addProduct = (product, options = null, qty = 1) => {
    if (!product || product.canOrder === false) return;
    const optionKey = options ? options.map(pick => `${pick.groupId}:${pick.choiceId}`).join(',') : '';
    const optionLabel = options ? options.map(pick => product.options?.find(g => g.id === pick.groupId)?.choices.find(c => c.id === pick.choiceId)?.name).filter(Boolean).join(' · ') : '';
    const existing = cart.find(item => item.productId === product.id && (item.optionKey || '') === optionKey && !(item.note || ''));
    const max = Math.min(1000, product.maxOrderQuantity ?? 1000);
    if (existing) {
      existing.quantity = Math.min(max, existing.quantity + qty);
      engine.update();
    } else {
      state.cart.push({
        productId: product.id, name: product.name, price: product.sellingPrice,
        quantity: Math.min(max, qty), note: '', ...(options ? { options, optionKey, optionLabel } : {}),
      });
      engine.update();
    }
  };
  const setCartQty = (index, next) => {
    const item = state.cart[index];
    if (!item) return;
    if (next <= 0) state.cart.splice(index, 1);
    else {
      const product = products.find(p => p.id === item.productId);
      item.quantity = Math.min(1000, product?.maxOrderQuantity ?? 1000, next);
    }
    engine.update();
  };
  const setCartNote = (index, note) => {
    if (!state.cart[index]) return;
    state.cart[index].note = note;
    engine.update();
  };

  return (
    <div className="service-workspace takeaway-layout">
      <div className="mod-filters filter-row sw-filters-row">
        <SearchField id="takeaway-search" placeholder="Tìm theo tên món" label="Tìm món" value={search} onChange={setSearch} />
        <FilterSelect label="Nhóm món" id="takeaway-category" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="ALL">Tất cả nhóm món</option>
          {categories.map(name => <option key={name}>{name}</option>)}
        </FilterSelect>
        <ClearFiltersButton className="mod-clear" disabled={!search && category === 'ALL'} onClick={() => { setSearch(''); setCategory('ALL'); }} />
        <label className="sw-stock-toggle filter-row-end">
          <input type="checkbox" checked={onlyAvailable} onChange={e => setOnlyAvailable(e.target.checked)} />
          <span>{`Chỉ hiện món còn hàng${unavailableCount ? ` (ẩn ${unavailableCount})` : ''}`}</span>
        </label>
      </div>
      <div className="sw-menu-layout">
        <div className="sw-menu-results">
          <div className="sw-products" role="region" aria-label="Các món mang đi" tabIndex={0}>
            {shown.length ? shown.map(p => {
              const q = qtyFor(p.id);
              return (
                <button key={p.id} type="button" className={`sw-button sw-product${q ? ' sw-product-selected' : ''}`}
                  data-action="select-product" data-id={p.id} disabled={p.canOrder === false}
                  onClick={() => p.options?.length ? openDishOptions({ product: p, onAdd: (picks, n) => addProduct(p, picks, n) }) : addProduct(p)}>
                  <span className="sw-photo"><ProductPhoto product={p} /></span>
                  <span className="sw-product-info">
                    <strong>{p.name}</strong>
                    <span data-sw-price="">{money(p.sellingPrice)}</span>
                    <small>{p.canOrder === false ? p.availabilityReason || 'Không đủ nguyên liệu' : p.requiresPreparation ? 'Bếp chế biến' : 'Phục vụ trực tiếp'}</small>
                  </span>
                  <span className="sw-add-mark" aria-hidden="true">+</span>
                  <span className="sw-menu-quantity" aria-hidden="true" hidden={!q}>{q}</span>
                </button>
              );
            }) : (
              <div className="sw-empty">
                <strong>{onlyAvailable && unavailableCount ? 'Tất cả món đang tạm hết nguyên liệu' : 'Không có món phù hợp'}</strong>
                <p>{onlyAvailable && unavailableCount ? 'Chi nhánh có thể chưa nhập tồn kho nguyên liệu. Bỏ chọn "Chỉ hiện món còn hàng" để kiểm tra.' : 'Thử tên khác hoặc chọn tất cả nhóm.'}</p>
              </div>
            )}
          </div>
        </div>
        <aside className="sw-cart" aria-label="Đơn mang đi đang tạo">
          <h3>Đơn mang đi</h3>
          <div className="sw-cart-lines" role="region" aria-label="Các món đã chọn" tabIndex={0}>
            {cart.length ? cart.map((item, i) => {
              const p = products.find(prod => prod.id === item.productId);
              const max = Math.min(1000, p?.maxOrderQuantity ?? 1000);
              return (
                <div key={`${item.productId}-${item.optionKey || ''}-${i}`} className="sw-cart-item">
                  <div className="sw-cart-item-head">
                    <span className="sw-line-photo"><ProductPhoto product={p} /></span>
                    <div className="sw-cart-item-title">
                      <strong>{item.name}</strong>
                      {item.optionLabel ? <small className="sw-cart-options">{item.optionLabel}</small> : null}
                      <span>{money(item.price * item.quantity)}</span>
                    </div>
                    <button type="button" className="sw-cart-remove" data-action="remove-item" data-index={i} aria-label={`Xóa ${item.name}`} onClick={() => engine.removeTakeawayItem(i)}>×</button>
                  </div>
                  <div className="sw-stepper">
                    <button type="button" className="sw-button" aria-label={`Giảm ${item.name}`} onClick={() => setCartQty(i, item.quantity - 1)}>−</button>
                    <QtyInput value={item.quantity} max={max} label={`Số lượng ${item.name}`} onCommit={next => setCartQty(i, next)} />
                    <button type="button" className="sw-button" aria-label={`Tăng ${item.name}`} onClick={() => setCartQty(i, item.quantity + 1)}>+</button>
                  </div>
                  <input maxLength={500} aria-label={`Ghi chú cho ${item.name}`} placeholder="Ghi chú: ít cay, không hành…" value={item.note || ''} onChange={e => setCartNote(i, e.target.value)} />
                </div>
              );
            }) : <p className="sw-cart-empty">Chưa chọn món. Chạm vào món bên trái để thêm.</p>}
          </div>
          <div className="sw-cart-footer">
            <div className="sw-bill-total"><span>Tổng thanh toán</span><strong>{money(total)}</strong></div>
            <Btn label={`Tạo đơn hàng (${count} món)`} action="create-order" className="sw-button sw-primary" disabled={!cart.length} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function OrderList({ engine }) {
  const { state } = engine;
  const [search, setSearch] = useState(''), [filter, setFilter] = useState('');
  const orders = (state.data.orders || []).filter(o => !o.diningSessionId);
  const pending = pendingFor(readQueue(localStorage), state.user.id, state.branch);
  const canPay = engine.access(['ADMIN', 'MANAGER', 'CASHIER']);
  const q = fold(search);
  const rows = orders.map(o => {
    const itemsText = (o.items || []).map(i => `${i.quantity} × ${i.product?.name || `Món #${i.productId}`}`).join(', ');
    const code = String(o.orderCode || '');
    const match = (!filter || o.status === filter)
      && (!q || fold(`${code} ${o.table?.tableName || 'mang đi'} ${itemsText}`).includes(q));
    return {
      key: o.id,
      filtered: !match,
      cellClass: [, 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'ui-numeric', , 'mod-actions-cell'],
      cells: [
        <>
          <strong title={code}>{code.length > 18 ? `${code.slice(0, 12)}…` : code}</strong>{' '}<OriginBadge order={o} />
          <span className="mod-mobile-only">{`${dateTime(o.createdAt)} · ${o.table?.tableName || 'Mang đi'}`}</span>
        </>,
        dateTime(o.createdAt),
        o.table?.tableName || 'Mang đi',
        itemsText || '—',
        money(o.finalAmount),
        <Badge status={o.status} />,
        o.status === 'PENDING' && canPay
          ? <div className="pay-controls"><select id={`pay-${o.id}`} defaultValue="CASH"><option value="CASH">Tiền mặt</option><option value="QR_BANKING">VNPay</option><option value="POS_CARD">Thẻ POS</option></select><Btn label="Thanh toán" action="pay" kind="small" data-id={o.id} /></div>
          : o.status === 'PAID' && canPay ? <Btn label="Xem hóa đơn" action="receipt" kind="small" data-id={o.id} data-session={o.diningSessionId || undefined} /> : null,
      ],
    };
  });
  return (
    <div className="orders-list-tab">
      <div className="mod-filters filter-row">
        <SearchField id="order-search" label="Tìm đơn hàng" placeholder="Tìm theo mã đơn, tên món hoặc bàn" value={search} onChange={setSearch} />
        <FilterSelect label="Trạng thái đơn" id="order-filter" value={filter} onChange={event => setFilter(event.target.value)}>
          <option value="">Tất cả trạng thái</option>
          <option value="PENDING">Chờ thanh toán</option>
          <option value="PAID">Đã thanh toán</option>
        </FilterSelect>
        <ClearFiltersButton className="mod-clear" disabled={!search && !filter} onClick={() => { setSearch(''); setFilter(''); }} />
        <span className="mod-sub filter-row-end">{`${rows.filter(r => !r.filtered).length} / ${orders.length} đơn`}</span>
      </div>
      {pending.length ? (
        <div className="offline-panel"><strong>{`${pending.length} đơn chờ đồng bộ`}</strong><Btn label="Đồng bộ đơn" action="sync-orders" kind="secondary" />
          {pending.map(o => <div key={o.id} className="offline-item"><code>{o.id.slice(0, 8)}</code>{` · ${o.items.length} món`}{o.error ? <>{' · '}<span>{o.error}</span></> : null}{' '}<Btn label="Xóa" action="remove-pending" kind="text" data-id={o.id} /></div>)}
        </div>
      ) : null}
      {orders.length ? (
        <PagedTable compact headers={['Mã đơn', 'Thời gian', 'Loại / Bàn', 'Món', 'Tổng tiền', 'Trạng thái', 'Thao tác']} rows={rows} resetKey={`${q}|${filter}`} />
      ) : <Empty title="Chưa có đơn hàng" detail="Tạo đơn mới ở tab Tạo đơn mang đi." />}
    </div>
  );
}

export function OrdersPage({ engine }) {
  const { state } = engine;
  const [tab, setTab] = useState(SECTIONS.some(([id]) => id === state.ordersTab) ? state.ordersTab : 'tables');
  const [store] = useState(() => createServiceStore({
    request: (path, options) => engine.api(path, { ...options, cache: 'no-store' }), branchId: state.branch,
    role: canAdminister(state.user) ? 'ADMIN' : hasRole(state.user, ['MANAGER']) ? 'MANAGER' : state.user.role,
    userId: state.user.id, imageBase: API_BASE, initialData: { tables: state.data.tables, products: state.data.products }, toast: sharedToast(),
  }));
  const select = id => { state.ordersTab = id; setTab(id); };
  // A table opened from the board fills the page: the section tabs step aside until "Quay lại".
  const tableOpen = useSyncExternalStore(store.subscribe, () => Boolean(store.getState().table));
  const panel = id => ({ id: 'service-panel-' + id, className: 'service-operation-panel', role: 'tabpanel', 'aria-labelledby': 'service-section-' + id, hidden: tab !== id });
  return <>
    <div className="service-page-heading"><div className="page-head"><h1>Phục vụ & thu ngân</h1></div></div>
    {tab === 'tables' && tableOpen ? null : <Tabs className="service-operation-tabs" label="Công việc phục vụ và thu ngân" idPrefix="service-section" panelId={id => 'service-panel-' + id}
      items={SECTIONS.map(([id, label]) => ({ id, label }))} value={tab} onChange={select} tabProps={id => ({ 'data-service-section': id })} />}
    <section {...panel('tables')}><ServiceWorkspace store={store} id="service-workspace" /></section>
    <section {...panel('takeaway')}><Takeaway engine={engine} /></section>
    <section {...panel('orders')}><OrderList engine={engine} /></section>
  </>;
}

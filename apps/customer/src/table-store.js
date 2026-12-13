// State of one table's QR session: menu snapshot, shared basket, orders and live
// connection. An external store (read with useSyncExternalStore) so the request
// queue and race guards of the previous version stay in one plain module.
import { cartLineMap, cartItemsById, cartCheckoutable, comboSelectionsFromCart, cartOrderSnapshot } from '@dusko/features/cart/cart-view.js';
import { preparePendingOrder } from '@dusko/core/browser-storage.js';
import { watchChanges } from '@dusko/core/live-updates.js';
import { newestCustomerBasket, customerBasketPricing } from './customer-basket-pricing.js';
import { customerCartGroups } from './customer-cart-lines.js';

const EMPTY_CART = { items: [], combos: [], itemCount: 0, subtotal: 0 };

export function createTableStore({ token, request, toast, storage = localStorage, setTimer = setInterval, clearTimer = clearInterval }) {
  const orderHistoryKey = `dusko-order-history:${token}`;
  const pendingKey = `dusko-pending-${token}`;
  const browserStorage = { getItem: key => storage.getItem(key), setItem: (key, value) => storage.setItem(key, value) };
  let state = {
    status: 'loading', error: '', data: null, cart: null, orders: [], busy: false, message: '', presence: 0,
    cartPending: 0, cartIntent: null, serviceBusy: null, liveConnected: false, addingIds: [],
    combos: [], combosLoaded: false, combosError: false, added: null,
  };
  let lastServiceRequestAt = 0, tableRefreshing = false, quantityQueue = Promise.resolve();
  const subscribers = new Set(), handlers = new Map();
  const set = patch => { state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }; subscribers.forEach(fn => fn()); };
  const emit = (name, value) => handlers.get(name)?.forEach(fn => fn(value));

  const applyCart = next => set(s => ({ cart: newestCustomerBasket(s.cart, next, s.data?.sessionId) }));
  const productById = id => state.data?.products.find(product => product.id === id);
  const quantityOf = id => cartLineMap(state.cart?.items).get(id) || 0;
  const comboSelections = () => comboSelectionsFromCart(state.cart);
  const pending = delta => set(s => ({ cartPending: s.cartPending + delta }));

  async function refreshCart() {
    try { applyCart(await request(`/api/public/tables/${token}/cart`)); }
    catch (error) { if (error.status === 409) set({ cart: EMPTY_CART }); /* the session ended, so did its basket */ }
  }
  async function refreshOrders() {
    try { set({ orders: await request(`/api/public/tables/${token}/orders`) }); }
    catch { /* keep the last known order list during a temporary outage */ }
  }
  async function refreshTable(strict = false) {
    if (state.busy || tableRefreshing) { if (strict) throw Error('busy'); return; }
    tableRefreshing = true;
    try {
      const data = await request(`/api/public/tables/${token}`);
      if (state.busy) { if (strict) throw Error('busy'); return; }
      const previous = state.data, patch = { presence: data.presence ?? state.presence };
      if (previous?.sessionId !== data.sessionId) {
        Object.assign(patch, { cart: null, orders: [] });
        try { storage.removeItem(orderHistoryKey); } catch { /* storage may be blocked */ }
        patch.message = data.sessionOpen ? 'Bàn đã mở lượt phục vụ mới. Bạn có thể chọn món.' : 'Bàn đã kết thúc phục vụ. Vui lòng nhờ nhân viên nếu cần hỗ trợ.';
        if (data.sessionOpen) toast.info('Bàn đã mở lượt phục vụ mới', 'Giỏ món đã được làm mới.');
      }
      const lines = cartLineMap((patch.cart === null ? null : state.cart)?.items);
      // Dishes removed from the menu stay visible (and blocked) while they are still in the basket.
      const removed = previous ? previous.products.filter(p => lines.has(p.id) && !data.products.some(n => n.id === p.id)) : [];
      const products = [...data.products, ...removed.map(p => ({ ...p, canOrder: false, maxOrderQuantity: 0, availabilityReason: 'Đã ngừng bán' }))];
      const cartChanged = previous && products.some(p => {
        const old = previous.products.find(x => x.id === p.id);
        return lines.get(p.id) && old && (old.sellingPrice !== p.sellingPrice || old.canOrder !== p.canOrder);
      });
      if (cartChanged) {
        patch.message = 'Một số món trong giỏ vừa thay đổi giá hoặc tình trạng còn hàng. Vui lòng kiểm tra trước khi gửi.';
        toast.warning('Giỏ món vừa thay đổi', 'Một số món đã đổi giá hoặc hết hàng. Kiểm tra lại trước khi gửi.');
      }
      set({ ...patch, data: { ...data, products } });
    } catch (error) { if (strict) throw error; /* keep the menu usable during a temporary connection failure */ }
    finally { tableRefreshing = false; }
  }

  /** Change a basket line by a delta; the server applies deltas so two guests never overwrite each other. */
  /** line: { options } (picks from the dish popup) or { optionKey } (an existing basket line). */
  function changeQuantity(productId, delta, note, line = {}) {
    if (state.busy) return Promise.resolve(false);
    pending(1);
    set(s => ({ addingIds: [...s.addingIds, productId] }));
    quantityQueue = quantityQueue.then(async () => {
      try {
        applyCart(await request(`/api/public/tables/${token}/cart/items`, { method: 'POST', body: JSON.stringify({ productId, quantity: delta, ...(note === undefined ? {} : { note }), ...(line.options ? { options: line.options } : line.optionKey ? { optionKey: line.optionKey } : {}) }) }));
        if (delta > 0) set({ added: { text: `Đã thêm ${productById(productId)?.name || 'món'} vào giỏ`, at: Date.now() } });
        return true;
      } catch (error) {
        toast.error('Không cập nhật được giỏ món', error.message);
        await refreshCart();
        return false;
      } finally {
        set(s => { const ids = [...s.addingIds]; ids.splice(ids.indexOf(productId), 1); return { cartPending: s.cartPending - 1, addingIds: ids }; });
      }
    });
    return quantityQueue;
  }
  async function saveNote(productId, note, optionKey = '') {
    const item = (state.cart?.items || []).find(line => line.productId === productId && (line.optionKey || '') === optionKey);
    if (!item || (item.note || '') === note) return;
    pending(1);
    try { applyCart(await request(`/api/public/tables/${token}/cart/items/${productId}`, { method: 'PATCH', body: JSON.stringify({ quantity: item.quantity, note, ...(optionKey ? { optionKey } : {}) }) })); }
    catch (error) { toast.error('Không lưu được ghi chú', error.message); }
    finally { pending(-1); }
  }
  async function removeLine(productId, optionKey = '') {
    const loose = customerCartGroups(state.cart?.items || [], customerBasketPricing(state.cart).valid).items.find(item => item.productId === productId && (item.optionKey || '') === optionKey);
    if (!loose) return;
    const whole = (state.cart?.items || []).find(item => item.productId === productId && (item.optionKey || '') === optionKey);
    if ((whole?.quantity || 0) > loose.quantity) return changeQuantity(productId, -loose.quantity);
    pending(1);
    try {
      applyCart(await request(`/api/public/tables/${token}/cart/items/${productId}${optionKey ? `?optionKey=${encodeURIComponent(optionKey)}` : ''}`, { method: 'DELETE' }));
      toast.info('Đã bỏ món khỏi giỏ', 'Giỏ món của bàn đã được cập nhật.');
    } catch (error) { toast.error('Không bỏ được món', error.message); }
    finally { pending(-1); }
  }
  async function clearCart() {
    if (state.busy || state.cartPending > 0) return;
    set({ cartIntent: null });
    pending(1);
    try {
      applyCart(await request(`/api/public/tables/${token}/cart`, { method: 'DELETE' }));
      toast.info('Đã xóa giỏ món của bàn', 'Bạn có thể chọn món lại từ thực đơn.');
    } catch (error) { toast.error('Không xóa được giỏ món', error.message); }
    finally { pending(-1); }
  }
  /** One request changes bundle metadata and component quantities in one transaction. */
  function changeCombo(key, delta, price) {
    if (state.busy) return Promise.resolve(false);
    if (delta > 0 && !String(key).split('-').map(Number).every(id => { const p = productById(id); return p?.canOrder && quantityOf(id) + delta <= Math.min(1000, p.maxOrderQuantity ?? 1000); })) {
      toast.warning('Chưa thể thêm combo', 'Một số món đã hết hoặc vượt số suất còn lại.');
      return Promise.resolve(false);
    }
    pending(1);
    quantityQueue = quantityQueue.then(async () => {
      try {
        applyCart(await request(`/api/public/tables/${token}/cart/combos/change`, { method: 'POST', body: JSON.stringify({ key, delta, price }) }));
        if (delta > 0) set({ added: { text: 'Đã thêm combo vào giỏ', at: Date.now() } });
        return true;
      } catch (error) { toast.error('Không cập nhật được combo', error.message); await refreshCart(); return false; }
      finally { pending(-1); }
    });
    return quantityQueue;
  }
  async function checkout() {
    if (state.busy || state.cartPending > 0 || state.cartIntent || !state.data?.sessionOpen) return;
    const entries = state.cart?.items || [];
    if (!cartCheckoutable(entries, { sessionOpen: state.data.sessionOpen, busy: false }) || !entries.length) return;
    const combos = comboSelections();
    set({ busy: true, message: '' });
    let requestStarted = false;
    try {
      const snapshot = cartOrderSnapshot(entries);
      const order = preparePendingOrder(browserStorage, pendingKey, state.data.sessionId, snapshot, undefined, combos.map(({ key, quantity, price }) => ({ key, quantity, price })));
      requestStarted = true;
      const result = await request(`/api/public/tables/${token}/cart/checkout`, { method: 'POST', body: JSON.stringify({ id: order.id, combos: order.combos || [] }) });
      try { storage.removeItem(pendingKey); } catch { /* storage may be blocked */ }
      if (result.isDuplicate) toast.info('Lượt gọi món đã được ghi nhận', 'Yêu cầu này đã gửi trước đó, không tạo trùng.');
      else toast.success('Đã gửi yêu cầu', 'Nhân viên sẽ tới bàn xác nhận trước khi chuyển món xuống bếp.');
      await Promise.all([refreshCart(), refreshOrders()]);
    } catch (error) {
      toast.error(requestStarted ? 'Chưa gửi được yêu cầu' : 'Không gửi được yêu cầu', requestStarted ? `${error.message}. Nếu mất mạng, hãy thử lại; yêu cầu đang giữ cùng mã để tránh tạo trùng.` : error.message);
    } finally { set({ busy: false }); }
  }
  async function sendService(kind) {
    if (state.serviceBusy) return;
    set({ serviceBusy: kind });
    try {
      const call = await request(`/api/public/tables/${token}/service-requests`, { method: 'POST', body: JSON.stringify({ kind }) });
      lastServiceRequestAt = Date.now();
      set(s => ({ data: { ...s.data, serviceRequests: [...(s.data.serviceRequests || []).filter(r => r.kind !== call.kind), call] } }));
      toast.success('Đã gửi yêu cầu', kind === 'BILL' ? 'Nhân viên sẽ đến bàn hỗ trợ thanh toán.' : 'Nhân viên đã được thông báo và sẽ đến bàn.');
    } catch (error) { toast.error('Không gửi được yêu cầu', error.message); }
    finally { set({ serviceBusy: null }); }
  }
  async function loadCombos() {
    try { const response = await request(`/api/public/tables/${token}/combos`); set({ combos: response.combos, combosLoaded: true, combosError: false }); }
    catch { set({ combosError: true }); }
  }
  /** Approved combos whose dishes can all still be ordered, with live menu data. */
  function availableCombos(s = state) {
    if (!s.combosLoaded || !s.data) return [];
    return s.combos.map(c => ({ ...c, items: c.items.map(i => ({ ...i, ...s.data.products.find(p => p.id === i.id) })) })).filter(c => c.items.every(i => i.canOrder));
  }

  /** React to a scoped real-time event: each one refreshes only the part it changes. */
  async function handleLiveEvent(message) {
    switch (message.action) {
      case 'customer.verified': emit('customer.verified'); break;
      case 'cart.updated': await refreshCart(); break;
      case 'order.created': case 'order.confirmed': case 'order.rejected': case 'order.served':
        await Promise.all([refreshOrders(), refreshCart()]);
        if (message.action === 'order.confirmed') toast.success('Nhân viên đã xác nhận', 'Món của bạn đang được chuẩn bị.');
        if (message.action === 'order.rejected') toast.warning('Yêu cầu bị từ chối', message.reason || 'Vui lòng hỏi nhân viên.');
        break;
      case 'service.request':
        // The guest who pressed the button already got a confirmation.
        if (Date.now() - lastServiceRequestAt > 5000) toast.info('Bàn đang gọi nhân viên', 'Yêu cầu hỗ trợ vừa được gửi từ bàn của bạn.');
        break;
      case 'service.resolved': toast.success('Nhân viên đã hỗ trợ', 'Yêu cầu của bàn đã được xử lý.'); await refreshTable(); break;
      case 'table.session.opened': await refreshTable(); toast.info('Bàn đã mở phục vụ', 'Bạn có thể chọn món ngay.'); break;
      case 'table.session.closed': await refreshTable(); toast.warning('Bàn đã kết thúc phục vụ', 'Vui lòng nhờ nhân viên nếu cần hỗ trợ.'); break;
      case 'inventory.changed': await refreshTable(); break;
      case 'presence.changed': set(s => ({ presence: message.presence ?? s.presence })); break;
      default: break;
    }
  }

  async function load() {
    try {
      const [data, cart, orders] = await Promise.all([
        request(`/api/public/tables/${token}`),
        request(`/api/public/tables/${token}/cart`).catch(() => null),
        request(`/api/public/tables/${token}/orders`).catch(() => []),
      ]);
      set({ status: 'ready', data, cart, orders, presence: data.presence || 0 });
      return true;
    } catch (error) { set({ status: 'error', error: error.message }); return false; }
  }
  /** Load, then follow live changes. The menu is only polled while the socket is down. Returns a stop function. */
  function start() {
    let stopped = false, stopLive = () => {}, poll;
    load().then(ok => {
      if (!ok || stopped) return;
      emit('customer.verified');
      loadCombos();
      stopLive = watchChanges(request, async () => { if (state.busy) throw Error('busy'); await refreshTable(true); await refreshCart(); await refreshOrders(); },
        `/api/public/tables/${token}/live`, {
          onEvent: handleLiveEvent,
          onStatus: live => { set({ liveConnected: live }); if (live) { refreshTable(); refreshCart(); refreshOrders(); } },
        });
      poll = setTimer(() => { if (!state.liveConnected) { refreshTable(); refreshCart(); refreshOrders(); } }, 15000);
    });
    return () => { stopped = true; stopLive(); clearTimer(poll); };
  }

  return {
    subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },
    getState: () => state,
    on(name, fn) { if (!handlers.has(name)) handlers.set(name, new Set()); handlers.get(name).add(fn); return () => handlers.get(name).delete(fn); },
    start, load, refreshCart, refreshOrders, refreshTable, handleLiveEvent,
    changeQuantity, saveNote, removeLine, clearCart, changeCombo, checkout, sendService, loadCombos, availableCombos,
    addCombo: combo => (combo ? changeCombo(combo.id, 1, combo.price) : Promise.resolve(false)),
    removeCombo: key => changeCombo(key, -1000),
    askClear: () => set({ cartIntent: 'clear' }),
    cancelClear: () => set({ cartIntent: null }),
    dismissMessage: () => set({ message: '' }),
    quantityOf, productById,
  };
}

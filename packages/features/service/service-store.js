// State and actions of the table service workspace (waiter phone, cashier desk, admin service page).
// An external store read with useSyncExternalStore: request ordering, drafts, live updates and polling
// stay in one plain module, the React components only render it.
import { watchChanges } from '@dusko/core/live-updates.js';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { openReceipt, showReceipt } from '../receipt/receipt.jsx';
import { showVnpayPayment } from './vnpay-payment.jsx';
import { showQrPreview } from './qr-preview.jsx';

export const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value || 0);
export const time = value => new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
export const shortCode = order => String(order.orderCode || order.id).replace(/^HD-/, '').slice(0, 8).toUpperCase();
export const quantities = items => items.reduce((sum, item) => sum + item.quantity, 0);
export const statusText = item => item.servedAt ? 'Đã mang ra bàn' : item.kdsStatus === 'DONE' ? 'Sẵn sàng mang ra' : item.kdsStatus === 'COOKING' ? 'Đang chế biến' : item.kdsStatus === 'WAITING' ? 'Đang chuyển tới bếp' : 'Đã vào hàng chờ chế biến';
export const PAYMENT_LABELS = { CASH: 'Tiền mặt', QR_BANKING: 'VNPay', POS_CARD: 'Thẻ (máy POS)' };

/** Derived views of one table session. */
export function sessionView(session) {
  const orders = session?.orders || [];
  const active = orders.filter(order => order.status === 'PENDING');
  const waiting = orders.filter(order => order.status === 'AWAITING_CONFIRMATION');
  const ready = active.flatMap(order => order.items.map(item => ({ ...item, order }))).filter(item => item.kdsStatus === 'DONE' && !item.servedAt);
  const unsettled = active.flatMap(order => order.items).filter(item => !item.servedAt || item.kdsStatus !== 'DONE');
  return { active, waiting, ready, unsettled, total: active.reduce((sum, order) => sum + order.finalAmount, 0) };
}

/** Product id of a basket line key (a product id, or "id|picks" for a dish with options). */
/** Dish name with the options picked for it: "Bò lúc lắc (Tái · Ít cay)". */
export const dishName = item => { const label = Array.isArray(item?.options) ? item.options.map(o => o.choice).filter(Boolean).join(' · ') : ''; return label ? `${item.product?.name || ''} (${label})` : item.product?.name || ''; };
export const lineProductId = key => typeof key === 'number' ? key : Number(String(key).split('|')[0]);

export function createServiceStore({
  request, branchId, role, userId, imageBase = '', initialData, toast, manager = false,
  storage = localStorage, confirm = confirmDialog, showQr = showQrPreview, showVnpay = showVnpayPayment, receipt = openReceipt, bill = showReceipt,
  pollMs = 12000,
}) {
  const cashierView = role === 'CASHIER';
  const mayPay = ['ADMIN', 'MANAGER', 'CASHIER'].includes(role);
  let state = {
    phase: initialData ? 'ready' : 'loading', loadError: '',
    tables: initialData?.tables || [], products: initialData?.products || [], table: null, session: null, serviceRequests: [],
    tab: 'confirm', paymentMethod: 'CASH', promotionCode: '', promotions: [], promotionError: '',
    filter: 'ALL', search: '', tablePage: 1, menuSearch: '', menuPage: 1, category: 'ALL',
    cart: new Map(), notes: new Map(), choices: new Map(), busy: false, message: '', bad: false, draft: null,
    lastUpdated: initialData ? new Date() : null, syncError: false, liveConnected: false,
    openingTableId: null, refreshing: false, tabFocus: 0, pageFocus: 0, cartPrices: 0, panelEpoch: 0,
  };
  let disposed = false, selection = 0, polling = false, closeVnpay;
  let productsAt = initialData?.products ? Date.now() : 0, productsPending;
  const subscribers = new Set();
  const set = patch => { state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) }; subscribers.forEach(fn => fn()); };
  const post = (path, body = {}) => request(path, { method: 'POST', body: { branchId, ...body } });
  const draftKey = id => `dusko-service-draft:${userId}:${branchId}:${id}`;
  const view = () => sessionView(state.session);

  function loadProducts(force = false) {
    if (productsPending) return productsPending;
    if (!force && productsAt && Date.now() - productsAt < 12000) return Promise.resolve(state.products);
    productsPending = request('/api/catalog/products').then(products => { productsAt = Date.now(); return products; }).finally(() => { productsPending = null; });
    return productsPending;
  }
  const showMessage = (message, bad = false) => set({ message, bad });
  const readDraft = id => { try { return JSON.parse(storage.getItem(draftKey(id)) || storage.getItem(`dusko-staff-draft:${userId}:${branchId}:${id}`) || 'null'); } catch { return null; } };
  const clearDraft = id => { storage.removeItem(draftKey(id)); storage.removeItem(`dusko-staff-draft:${userId}:${branchId}:${id}`); };

  async function loadEligible(result, id) {
    result.promotions = []; result.promotionError = ''; result.activeVnpay = null;
    if (!mayPay || !result.session) return;
    try { result.promotions = await request(`/api/staff/tables/${id}/promotions?branchId=${branchId}&sessionId=${encodeURIComponent(result.session.id)}`); }
    catch (error) { result.promotionError = error.message; }
    if (result.promotionError && /VNPay/i.test(result.promotionError)) {
      try {
        const active = await request(`/api/payments/vnpay/tables/${id}/active?branchId=${branchId}`);
        if (active && typeof active === 'object' && !Array.isArray(active) && active.id) result.activeVnpay = active;
      } catch { /* fallback to message only */ }
    }
  }
  const eligible = result => {
    const promotions = Array.isArray(result.promotions) ? result.promotions : [];
    const activeVnpay = result.activeVnpay || null;
    const isVnpayLock = Boolean(result.promotionError && /VNPay/i.test(result.promotionError));
    return {
      promotions,
      activeVnpay,
      promotionError: isVnpayLock ? '' : (result.promotionError || ''),
      promotionCode: promotions.some(p => p.code === state.promotionCode) ? state.promotionCode : '',
    };
  };

  async function refresh(force = false) {
    try { await refreshData(force); set({ lastUpdated: new Date(), syncError: false }); }
    catch (error) { set({ syncError: true }); throw error; }
  }
  async function refreshData(force = false) {
    if (disposed) return;
    if (!state.table) {
      const [tables, products] = await Promise.all([request(`/api/catalog/branches/${branchId}/tables`), loadProducts(force)]);
      if (disposed || state.table) return;
      set({ tables, products, phase: 'ready' });
      return;
    }
    const id = state.table.id, version = selection;
    const [result, fresh] = await Promise.all([request(`/api/staff/tables/${id}/session?branchId=${branchId}`), loadProducts(force)]);
    await loadEligible(result, id);
    if (disposed || version !== selection || state.table?.id !== id) return;
    // Dishes removed from the menu stay (blocked) while still in the cart.
    const removed = state.products.filter(p => state.cart.has(p.id) && !fresh.some(n => n.id === p.id));
    const products = [...fresh, ...removed.map(p => ({ ...p, isActive: false, canOrder: false, availabilityReason: 'Đã ngừng bán' }))];
    const pricesChanged = products.some(p => state.cart.has(p.id) && state.products.some(old => old.id === p.id && old.sellingPrice !== p.sellingPrice));
    const patch = { ...eligible(result), products, table: { ...state.table, ...result.table }, session: result.session, serviceRequests: result.serviceRequests || [] };
    if (pricesChanged) Object.assign(patch, { message: 'Giá món trong giỏ vừa thay đổi. Kiểm tra lại trước khi gửi.', bad: true });
    if (state.session?.id !== result.session?.id) {
      Object.assign(patch, { paymentMethod: 'CASH', promotionCode: '', cart: new Map(), notes: new Map(), choices: new Map(), draft: readDraft(id), panelEpoch: state.panelEpoch + 1 });
      if (result.table.status === 'EMPTY') patch.table.pendingOrderCount = 0;
    }
    set(patch);
  }

  async function selectTable(id) {
    closeVnpay?.();
    const version = ++selection;
    const table = state.tables.find(t => t.id === id); if (!table) return;
    const [result, products] = await Promise.all([request(`/api/staff/tables/${id}/session?branchId=${branchId}`), loadProducts()]);
    await loadEligible(result, id);
    if (disposed || version !== selection) return;
    const next = sessionView(result.session);
    set({
      ...eligible(result), paymentMethod: 'CASH', promotionCode: '', products, table: { ...table, ...result.table }, session: result.session,
      serviceRequests: result.serviceRequests || [], cart: new Map(), notes: new Map(), choices: new Map(), draft: readDraft(id), lastUpdated: new Date(), syncError: false,
      tab: cashierView && next.active.length ? 'bill' : next.waiting.length ? 'confirm' : next.ready.length ? 'ready' : next.active.length ? 'bill' : 'menu',
      panelEpoch: state.panelEpoch + 1,
    });
  }

  async function mutation(work, message) {
    if (state.busy) return;
    set({ busy: true, message: 'Đang xử lý…', bad: false });
    try {
      const result = await work(); if (disposed) return;
      const text = typeof message === 'function' ? message(result) : message;
      showMessage(result?.kitchenPending ? 'Đã lưu món, đang chờ chuyển tới bếp. Hệ thống tự thử lại; không gửi lại món.' : text, Boolean(result?.kitchenPending));
      await refresh(true);
    } catch (error) {
      showMessage(error.message, true);
      toast.error('Chưa hoàn tất thao tác', error.message);
      try {
        await refresh();
        if (error.status === 409 && state.table) {
          if (/yêu cầu.*chưa được nhân viên xác nhận/i.test(error.message)) set({ tab: 'confirm' });
          else if (/món chưa được mang ra bàn/i.test(error.message)) set({ tab: 'ready' });
          showMessage(error.message, true);
        }
      } catch { /* keep the last known view and the original action error */ }
    } finally { if (!disposed) set({ busy: false }); }
  }
  async function submitDraft(draft) {
    if (draft.sessionId !== state.session?.id) throw Error('Bản nháp thuộc phiên bàn trước. Xóa bản nháp và kiểm tra lại với khách.');
    const result = await post(`/api/staff/tables/${state.table.id}/orders`, draft);
    clearDraft(state.table.id);
    set({ draft: null, cart: new Map(), notes: new Map(), choices: new Map(), tab: 'ready' });
    return result;
  }
  /**
   * Runs a dialog action. The dialog shows a refusal itself and stays open, so the error is
   * rethrown instead of becoming the workspace message; the view still refreshes either way.
   */
  async function adjust(work, message) {
    if (state.busy) throw Error('Đang xử lý thao tác khác. Thử lại sau giây lát.');
    set({ busy: true, message: '', bad: false });
    try {
      const result = await work();
      if (!disposed) { showMessage(message(result)); try { await refresh(true); } catch { /* the next poll catches up */ } }
      return result;
    } catch (error) {
      try { await refresh(); } catch { /* keep the last known view */ }
      throw error;
    } finally { if (!disposed) set({ busy: false }); }
  }
  const sessionPost = (path, body = {}) => post(`/api/staff/tables/${state.table.id}${path}`, { sessionId: state.session.id, ...body });
  /** Runs a click action: errors become the workspace message, like the previous version. */
  const guarded = fn => async (...args) => { if (state.busy) return; try { await fn(...args); } catch (error) { showMessage(error.message, true); } };

  const actions = {
    async openTable(id) {
      set({ busy: true, openingTableId: id });
      try { showMessage(''); await selectTable(id); }
      finally { set({ busy: false, openingTableId: null }); }
    },
    async back() {
      closeVnpay?.(); ++selection;
      set({ table: null, session: null, cart: new Map(), notes: new Map(), choices: new Map() });
      await refresh();
    },
    selectTab(tab) { set(s => ({ tab, tabFocus: s.tabFocus + 1 })); },
    tablePage(delta) { set(s => ({ tablePage: s.tablePage + delta, pageFocus: s.pageFocus + 1 })); },
    menuPage(delta) { set(s => ({ menuPage: s.menuPage + delta, pageFocus: s.pageFocus + 1 })); },
    async refresh() {
      set({ busy: true, refreshing: true });
      try { await refresh(true); showMessage('Đã cập nhật.'); }
      finally { set({ busy: false, refreshing: false }); }
    },
    async viewQr() {
      set({ busy: true });
      try { showQr(await request(`/api/catalog/branches/${branchId}/tables/${state.table.id}/qr`)); }
      finally { set({ busy: false }); }
    },
    async open(partySize) {
      if (!Number.isInteger(partySize) || partySize < 1 || partySize > 200) throw Error('Nhập số khách là số nguyên dương.');
      const capacity = state.table.seatingCapacity || 0, tableName = state.table.tableName;
      const booking = state.table.nextReservation;
      // Walk-in guests on a table booked within the hour: staff confirm they are not the booked guests.
      if (booking && Date.parse(booking.reservedAt) - Date.now() < 3600000 && !await confirm({ title: 'Bàn đã có khách đặt', message: `${tableName} có khách đặt lúc ${time(booking.reservedAt)}.`, details: [['Khách đặt', `${booking.customerName} · ${booking.partySize} khách`], ['Khách vào bây giờ', `${partySize} khách`]], confirmLabel: 'Vẫn mở cho khách này', tone: 'warning' })) return;
      let allowOverCapacity = false;
      if (capacity && partySize > capacity) {
        if (!await confirm({ title: 'Kê thêm ghế?', message: `${tableName} có ${capacity} chỗ.`, details: [['Bàn', tableName], ['Số khách', `${partySize} khách`], ['Sức chứa', `${capacity} chỗ`]], confirmLabel: 'Kê thêm ghế', tone: 'warning' })) return;
        allowOverCapacity = true;
      }
      return mutation(async () => { await post(`/api/staff/tables/${state.table.id}/open`, { partySize, allowOverCapacity }); set({ tab: 'menu' }); }, `Đã mở bàn cho ${partySize} khách.`);
    },
    seatReservation: id => mutation(async () => {
      const tableId = state.table.id;
      await post(`/api/staff/reservations/${id}/seat`, { tableId });
      set({ tab: 'menu' });
    }, 'Đã nhận khách đặt bàn.'),
    cancelItems: (items, reason, approval) => adjust(() => sessionPost('/items/cancel', { items, reason, ...(approval ? { approval } : {}) }),
      result => result.wastedPortions ? `Đã hủy ${result.cancelledPortions} phần, ghi hao hụt ${result.wastedPortions} phần.` : `Đã hủy ${result.cancelledPortions} phần và trả lại nguyên liệu.`),
    moveItems: body => adjust(() => sessionPost('/items/move', body), result => `Đã chuyển ${result.movedPortions} phần sang ${result.toTable.name}.`),
    moveTable(toTableId, allowOverCapacity = false) {
      if (state.draft) return Promise.reject(Error('Còn lượt gọi món chưa rõ đã gửi thành công. Kiểm tra hoặc xóa bản nháp trước khi chuyển bàn.'));
      return adjust(async () => {
        const result = await sessionPost('/move', { toTableId, allowOverCapacity });
        clearDraft(state.table.id);
        set({ tables: await request(`/api/catalog/branches/${branchId}/tables`) });
        await selectTable(toTableId);
        return result;
      }, result => `Đã chuyển khách từ ${result.fromTable.name} sang ${result.toTable.name}.`);
    },
    updatePartySize: (partySize, allowOverCapacity = false) => adjust(() => sessionPost('/party-size', { partySize, allowOverCapacity }), result => `Đã cập nhật ${result.partySize} khách.`),
    /** Whole bill in one or more money lines; the receipt of this payment opens afterwards. */
    checkoutWith(payments) {
      if (!mayPay) return Promise.reject(Error('Chỉ thu ngân được thanh toán.'));
      return adjust(async () => {
        const result = await sessionPost('/checkout', { payments });
        set({ table: null, session: null });
        receipt(request, 'settlement', result.settlementId);
        return result;
      }, result => result.change ? `Thanh toán thành công. Tiền thối ${money(result.change)}.` : 'Thanh toán thành công. Bàn đã trở về trạng thái trống.');
    },
    payItems: (items, payments) => adjust(async () => {
      const result = await sessionPost('/pay-items', { items, payments });
      if (result.closed) set({ table: null, session: null });
      receipt(request, 'settlement', result.settlementId);
      return result;
    }, result => `${result.closed ? 'Đã thu hết, bàn đã trống' : `Đã thu riêng ${money(result.amount)}`}${result.change ? `. Tiền thối ${money(result.change)}` : ''}.`),
    /** Share the bill evenly between `parts` guests (0 removes the split while nobody has paid). */
    splitEven: parts => adjust(() => sessionPost('/split-even', { parts }), result => result.split ? `Đã chia hóa đơn cho ${result.split.parts} người.` : 'Đã bỏ chia hóa đơn.'),
    /** One guest pays their share; the table closes when the last share is paid. */
    payShare: (index, payments) => adjust(async () => {
      const result = await sessionPost('/pay-share', { index, payments });
      if (result.closed) set({ table: null, session: null });
      return result;
    }, result => `${result.closed ? 'Đã thu đủ các phần, bàn đã trống' : `Đã thu phần ${result.index + 1}: ${money(result.amount)} (còn ${result.parts - result.paidShares} phần)`}${result.change ? `. Tiền thối ${money(result.change)}` : ''}.`),
    adjustBill: body => adjust(() => sessionPost('/adjustment', body), result => result.adjustment ? 'Đã cập nhật giảm giá và phụ thu.' : 'Đã bỏ giảm giá và phụ thu.'),
    mergeTable: withTableId => adjust(() => sessionPost('/merge', { withTableId }), result => `Đã gộp ${result.other} vào ${result.table}.`),
    detachTable: detachTableId => adjust(() => sessionPost('/detach', { detachTableId }), result => `Đã tách ${result.detached.name}; món của bàn đó vẫn tính vào hóa đơn chung.`),
    writeOff: (reason, approval) => adjust(async () => {
      const result = await sessionPost('/walkout', { reason, ...(approval ? { approval } : {}) });
      set({ table: null, session: null });
      return result;
    }, result => `Đã ghi nhận khách bỏ về, thất thu ${money(result.amount)}. Bàn đã trống.`),
    preBill: () => mutation(async () => { const result = await sessionPost('/prebill'); bill({ snapshot: result.snapshot }); }, 'Đã tạo phiếu tạm tính.'),
    confirmOrder: id => mutation(() => post(`/api/staff/orders/${id}/confirm`), 'Đã nhận yêu cầu. Món được chuyển đúng khu vực phục vụ.'),
    reject(id, reason) {
      if (!reason.trim()) throw Error('Nhập lý do để khách biết vì sao yêu cầu bị từ chối.');
      return mutation(() => post(`/api/staff/orders/${id}/reject`, { reason: reason.trim() }), 'Đã từ chối yêu cầu và thông báo lý do cho khách.');
    },
    rejectItem(orderId, itemId, reason) {
      if (!reason.trim()) throw Error('Nhập lý do từ chối món này.');
      return mutation(() => post(`/api/staff/orders/${orderId}/items/${itemId}/reject`, { reason: reason.trim() }), result => result.cancelledOrder ? 'Đã từ chối món cuối và hủy yêu cầu.' : `Đã từ chối ${result.removedItem}.`);
    },
    serve: itemId => mutation(() => post(`/api/staff/tables/${state.table.id}/serve`, { itemIds: [itemId] }), 'Đã ghi nhận món được mang ra bàn.'),
    resolveCall: id => mutation(() => post(`/api/staff/tables/${state.table.id}/service-requests/${id}/resolve`), 'Đã ghi nhận hỗ trợ khách.'),
    /**
     * Change a basket line. A line is a product id, or "id|groupId:choiceId,…" for a dish with options
     * (one line per set of picks; addWithOptions creates it).
     */
    change(id, delta) {
      const product = state.products.find(p => p.id === lineProductId(id));
      if (state.draft || !product || delta > 0 && (!product.isActive || product.canOrder === false)) return;
      const q = Math.max(0, Math.min(delta > 0 ? Math.min(1000, product.maxOrderQuantity ?? 1000) : 1000, (state.cart.get(id) || 0) + delta));
      const cart = new Map(state.cart), notes = new Map(state.notes);
      if (q) cart.set(id, q); else { cart.delete(id); notes.delete(id); }
      set({ cart, notes });
    },
    setQuantity(id, rawValue) {
      const product = state.products.find(p => p.id === lineProductId(id));
      if (state.draft || !product) return;
      const parsed = Math.floor(Number(rawValue));
      if (!Number.isFinite(parsed) || parsed <= 0) {
        const cart = new Map(state.cart), notes = new Map(state.notes);
        cart.delete(id); notes.delete(id);
        set({ cart, notes });
        return;
      }
      const max = Math.min(1000, product.maxOrderQuantity ?? 1000);
      const q = Math.min(max, parsed);
      const cart = new Map(state.cart);
      if (q > 0) cart.set(id, q);
      set({ cart });
    },
    /** picks: [{ groupId, choiceId }] for every option group of the dish, in the dish's order. */
    addWithOptions(productId, picks, quantity = 1) {
      const product = state.products.find(p => p.id === productId);
      if (state.draft || !product || !product.isActive || product.canOrder === false) return;
      const key = `${productId}|${picks.map(pick => `${pick.groupId}:${pick.choiceId}`).join(',')}`;
      const label = picks.map(pick => product.options?.find(g => g.id === pick.groupId)?.choices.find(c => c.id === pick.choiceId)?.name).filter(Boolean).join(' · ');
      const cart = new Map(state.cart), choices = new Map(state.choices || []);
      cart.set(key, Math.min(1000, (cart.get(key) || 0) + quantity)); choices.set(key, { options: picks, label });
      set({ cart, choices });
    },
    note(id, value) { const notes = new Map(state.notes); notes.set(id, value); set({ notes }); },
    send() {
      const items = [...state.cart].filter(([, q]) => q > 0).map(([id, quantity]) => {
        const note = state.notes.get(id)?.trim(), productId = lineProductId(id), options = state.choices?.get(id)?.options;
        return { productId, quantity, price: state.products.find(p => p.id === productId).sellingPrice, ...(note ? { note } : {}), ...(options ? { options } : {}) };
      });
      if (!items.length || state.draft) return;
      const draft = { id: crypto.randomUUID(), sessionId: state.session.id, items };
      storage.setItem(draftKey(state.table.id), JSON.stringify(draft));
      set({ draft });
      return mutation(async () => {
        try { return await submitDraft(draft); }
        catch (error) { if (error.status >= 400 && error.status < 500 && !error.retryable) { clearDraft(state.table.id); set({ draft: null }); } throw error; }
      }, 'Đã nhận món. Bếp nhận món cần chế biến tự động.');
    },
    retry: () => mutation(() => submitDraft(state.draft), 'Đã nhận lượt gọi món, không tạo trùng.'),
    discard() { clearDraft(state.table.id); set({ draft: null }); },
    async close() {
      const closable = Boolean(state.session) && !(state.session.orders || []).some(order => ['AWAITING_CONFIRMATION', 'PENDING'].includes(order.status));
      if (!closable) throw Error('Bàn còn yêu cầu hoặc món đang phục vụ. Vui lòng xử lý trước khi đóng.');
      if (state.draft) throw Error('Còn lượt gọi món chưa rõ đã gửi thành công. Kiểm tra hoặc xóa bản nháp trước khi đóng bàn.');
      const tableName = state.table.tableName;
      if (!await confirm({ title: 'Đóng bàn chưa gọi món?', message: `${tableName} sẽ trở về trạng thái trống. Món đang chọn trong giỏ sẽ được bỏ.`, details: [['Bàn', tableName], ['Đã gọi món', 'Chưa có lượt nào'], ['Món trong giỏ', `${[...state.cart.values()].reduce((sum, n) => sum + n, 0)} món sẽ bị bỏ`], ['Thanh toán', 'Không phát sinh']], confirmLabel: 'Đóng bàn', tone: 'warning' })) return;
      return mutation(async () => { await post(`/api/staff/tables/${state.table.id}/close-empty`); clearDraft(state.table.id); set({ cart: new Map(), notes: new Map(), choices: new Map(), table: null, session: null }); }, 'Đã đóng bàn, không phát sinh thanh toán.');
    },
    async clearCustomer() {
      const tableId = state.table.id, sessionId = state.session?.id, v = view(), customer = state.session?.verifiedCustomer;
      if (!sessionId || !await confirm({ title: 'Bỏ gắn khách khỏi bàn?', message: 'Các lượt gọi món đã gửi được giữ nguyên. Lượt gọi tiếp theo sẽ dùng thông tin khách mới.', details: [['Bàn', state.table?.tableName || ''], ['Khách đang gắn', customer ? `${customer.fullName} · ${customer.phone}` : '—'], ['Lượt đã gửi', `${v.active.length} lượt · ${money(v.total)}`]], confirmLabel: 'Bỏ gắn khách', tone: 'warning' })) return;
      return mutation(() => post(`/api/staff/tables/${tableId}/customer/clear`, { sessionId }), 'Đã bỏ gắn khách khỏi phiên bàn.');
    },
    /** Verify a guest by phone; resolves when attached, throws the server message otherwise. */
    async verifyCustomer({ tableId, sessionId, phone }) {
      await post(`/api/staff/tables/${tableId}/customer/verify-by-phone`, { sessionId, phone });
      if (disposed) return;
      if (state.table?.id === tableId) { await refresh(); showMessage('Đã gắn khách hàng vào phiên bàn.'); }
    },
    applyPromotion(remove = false) {
      const code = remove ? '' : state.promotionCode.trim();
      if (!remove && !code) throw Error('Chọn ưu đãi trước khi áp dụng.');
      return mutation(async () => { await post(`/api/staff/tables/${state.table.id}/promotion`, { sessionId: state.session.id, code }); set({ promotionCode: '' }); }, code ? 'Đã áp mã và cập nhật tổng thanh toán.' : 'Đã bỏ mã khuyến mãi.');
    },
    async checkout() {
      if (!mayPay) throw Error('Chỉ thu ngân được thanh toán.');
      const paidSessionId = state.session.id, method = state.paymentMethod, v = view();
      if (method === 'QR_BANKING') return mutation(async () => {
        const payment = await post(`/api/payments/vnpay/tables/${state.table.id}`);
        set({ activeVnpay: payment });
        closeVnpay?.();
        closeVnpay = showVnpay(payment, request, async () => { if (!disposed) await refresh(); await receipt(request, 'session', paidSessionId); }, async () => { if (!disposed) { set({ activeVnpay: null }); await refresh(true); } });
      }, 'Đang chờ khách thanh toán qua VNPay.');
      const orders = v.active, gross = orders.reduce((sum, o) => sum + o.totalAmount, 0), discount = orders.reduce((sum, o) => sum + (o.discountAmount || 0), 0);
      const customer = state.session?.verifiedCustomer;
      const details = [['Bàn', state.table?.tableName || ''], ['Mã lượt gọi', orders.map(shortCode).join(', ') || '—'], ['Số lượt · số món', `${orders.length} lượt · ${orders.reduce((sum, o) => sum + quantities(o.items || []), 0)} món`], ['Tiền món', money(gross)], ...(discount ? [['Ưu đãi', `−${money(discount)}`]] : []), ['Cần thu', money(v.total)], ['Phương thức', PAYMENT_LABELS[method] || method], ['Khách hàng', customer ? `${customer.fullName} · ${customer.phone}` : 'Khách vãng lai']];
      if (!await confirm({ title: 'Xác nhận thanh toán', message: `Đã nhận đủ ${money(v.total)} ${method === 'CASH' ? 'bằng tiền mặt' : 'qua máy POS'}?`, details, confirmLabel: 'Đã nhận đủ tiền' })) return;
      return mutation(async () => {
        await post(`/api/staff/tables/${state.table.id}/checkout`, { paymentMethod: method });
        set({ table: null, session: null });
        await receipt(request, 'session', paidSessionId);
      }, 'Thanh toán thành công. Bàn đã trở về trạng thái trống.');
    },
    async cancelVnpay(paymentId) {
      if (!paymentId || !await confirm({ title: 'Hủy QR VNPay đang chờ?', message: 'Chỉ hủy khi khách chưa chuyển khoản. Sau khi hủy có thể thu tiền mặt, quẹt thẻ hoặc gọi thêm món.', confirmLabel: 'Hủy QR VNPay', tone: 'warning' })) return;
      return mutation(async () => {
        await post(`/api/payments/vnpay/${encodeURIComponent(paymentId)}/cancel`);
        closeVnpay?.();
        set({ activeVnpay: null });
      }, 'Đã hủy QR VNPay. Bạn có thể chọn phương thức khác.');
    },
    async reopenVnpay() {
      const paidSessionId = state.session?.id;
      if (!paidSessionId) return;
      return mutation(async () => {
        const payment = await post(`/api/payments/vnpay/tables/${state.table.id}`);
        set({ activeVnpay: payment });
        closeVnpay?.();
        closeVnpay = showVnpay(payment, request, async () => { if (!disposed) await refresh(); await receipt(request, 'session', paidSessionId); }, async () => { if (!disposed) { set({ activeVnpay: null }); await refresh(true); } });
      }, 'Đã mở lại mã QR VNPay.');
    },
    setFilter(filter) { set({ filter, tablePage: 1 }); },
    setSearch(search) { set({ search, tablePage: 1 }); },
    setMenuSearch(menuSearch) { set({ menuSearch, menuPage: 1 }); },
    setCategory(category) { set({ category, menuPage: 1 }); },
    setPayment(method) { if (['CASH', 'QR_BANKING', 'POS_CARD'].includes(method)) set({ paymentMethod: method }); },
    setPromotion(code) { set({ promotionCode: code }); },
    clampTablePage(pages) { if (state.tablePage > pages) set({ tablePage: pages }); },
    clampMenuPage(page) { if (state.menuPage !== page) set({ menuPage: page }); },
  };
  for (const name of ['openTable', 'back', 'refresh', 'viewQr', 'open', 'seatReservation', 'confirmOrder', 'reject', 'serve', 'resolveCall', 'send', 'retry', 'close', 'clearCustomer', 'applyPromotion', 'checkout', 'preBill'])
    actions[name] = guarded(actions[name]);

  /** Scoped live events: guest calls and orders reach staff as toasts right away. */
  async function handleLiveEvent(message) {
    if (disposed || state.busy || polling) return;
    const tableName = message.tableName || state.tables.find(t => t.id === message.tableId)?.tableName || 'Bàn';
    const notices = {
      'service.request': () => toast.warning(message.kind === 'BILL' ? `${tableName}: khách yêu cầu thanh toán` : `${tableName}: khách cần nhân viên hỗ trợ`, 'Vào bàn để xử lý yêu cầu.'),
      'order.created': () => toast.info(`${tableName}: khách vừa gửi yêu cầu gọi món`, 'Kiểm tra và xác nhận để chuyển món xuống bếp.'),
      'table.session.opened': () => toast.info(`${tableName}: vừa mở bàn phục vụ`, 'Khách có thể quét QR để gọi món.'),
      'table.session.closed': () => toast.info(`${tableName}: vừa đóng bàn`, 'Phiên phục vụ đã kết thúc.'),
      'table.session.moved': () => { if (message.tableId === message.fromTableId) toast.info(`${tableName}: khách đã chuyển sang ${message.toTableName || 'bàn khác'}`); },
      'inventory.changed': () => { productsAt = 0; },
    };
    const quiet = ['reservation.changed', 'customer.verified', 'order.confirmed', 'order.rejected', 'order.served', 'service.resolved', 'order.items.cancelled', 'order.items.moved', 'table.session.updated', 'table.session.merged', 'table.session.detached', 'order.paid'];
    if (!notices[message.action] && !quiet.includes(message.action)) return;
    notices[message.action]?.();
    polling = true;
    try { await refresh(); } catch { /* keep the last view until the next poll */ } finally { polling = false; }
  }

  function start() {
    disposed = false;
    const first = initialData ? Promise.resolve([state.tables, state.products]) : Promise.all([request(`/api/catalog/branches/${branchId}/tables`), loadProducts()]);
    first.then(([tables, products]) => { if (!disposed) set({ tables, products, lastUpdated: new Date(), phase: 'ready' }); })
      .catch(error => { if (!disposed) set({ phase: 'error', message: error.message, bad: true }); });
    const stopLive = watchChanges(request, async () => {
      if (disposed) return;
      if (state.busy || polling) throw Error('retry');
      polling = true;
      try { productsAt = 0; await refresh(); } finally { polling = false; }
    }, '/api/live', { onEvent: handleLiveEvent, onStatus: live => { if (!disposed) set({ liveConnected: live }); } });
    // The socket pushes every change, so the list is only polled while the connection is down.
    const interval = setInterval(async () => {
      if (disposed || state.liveConnected || state.busy || polling || document.hidden) return;
      polling = true;
      try { await refresh(); } catch (error) { showMessage(`Không cập nhật được: ${error.message}`, true); } finally { polling = false; }
    }, pollMs);
    return () => { disposed = true; closeVnpay?.(); stopLive(); clearInterval(interval); };
  }
  /** Retry after a failed first load. */
  async function retryLoad() {
    if (state.busy) return;
    set({ busy: true, refreshing: true });
    try { await refresh(true); set({ phase: 'ready', message: 'Đã cập nhật.', bad: false }); }
    catch (error) { showMessage(error.message, true); }
    finally { set({ busy: false, refreshing: false }); }
  }

  return {
    subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn); },
    getState: () => state,
    start, retryLoad, handleLiveEvent, actions, mayPay, cashierView, role, imageBase, branchId, request, isManager: manager || ['ADMIN', 'MANAGER'].includes(role),
    refresh: () => refresh(),
  };
}

import { describe, expect, test, vi } from 'vitest';
import { createTableStore } from './table-store.js';

const token = 'a'.repeat(64);
const product = { id: 1, name: 'Gỏi', sellingPrice: 50000, canOrder: true, maxOrderQuantity: 30 };
const table = (patch = {}) => ({ sessionId: 's1', sessionOpen: true, presence: 1, branch: { name: 'B' }, table: { name: 'T' }, products: [product], serviceRequests: [], ...patch });
const memoryStorage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), m }; };
const toast = () => ({ success: vi.fn(), info: vi.fn(), warning: vi.fn(), error: vi.fn() });

function setup(routes = {}) {
  const calls = [];
  let cart = { sessionId: 's1', version: 1, items: [{ productId: 1, name: 'Gỏi', quantity: 2, sellingPrice: 50000, lineTotal: 100000, canOrder: true }], combos: [] };
  const request = vi.fn(async (path, options = {}) => {
    const route = path.replace(`/api/public/tables/${token}`, ''), method = options.method || 'GET';
    calls.push([method, route, options.body && JSON.parse(options.body)]);
    const custom = routes[`${method} ${route}`]; if (custom) return custom(options);
    if (route === '') return table();
    if (route === '/cart') return cart;
    if (route === '/orders') return [];
    if (route === '/cart/items') { cart = { ...cart, version: cart.version + 1, items: [{ ...cart.items[0], quantity: cart.items[0].quantity + JSON.parse(options.body).quantity }] }; return cart; }
    if (route === '/cart/checkout') return { isDuplicate: false };
    throw Error('unexpected ' + route);
  });
  const storage = memoryStorage(), t = toast();
  const store = createTableStore({ token, request, toast: t, storage });
  return { store, request, calls, storage, toast: t };
}

describe('table store', () => {
  test('load fills table, basket and orders', async () => {
    const { store } = setup();
    await store.load();
    expect(store.getState()).toMatchObject({ status: 'ready', presence: 1, orders: [] });
    expect(store.quantityOf(1)).toBe(2);
  });

  test('a failed load shows the error page state', async () => {
    const { store } = setup({ 'GET ': () => { throw Error('Mã QR không hợp lệ'); } });
    await store.load();
    expect(store.getState()).toMatchObject({ status: 'error', error: 'Mã QR không hợp lệ' });
  });

  test('quantity changes are sent as deltas, one after another', async () => {
    const { store, calls } = setup();
    await store.load();
    const first = store.changeQuantity(1, 1), second = store.changeQuantity(1, 1);
    expect(store.getState().cartPending).toBe(2);
    await Promise.all([first, second]);
    expect(calls.filter(c => c[1] === '/cart/items').map(c => c[2].quantity)).toEqual([1, 1]);
    expect(store.quantityOf(1)).toBe(4);
    expect(store.getState()).toMatchObject({ cartPending: 0, addingIds: [] });
    expect(store.getState().added.text).toBe('Đã thêm Gỏi vào giỏ');
  });

  test('checkout keeps one idempotency id across a retry after a network failure', async () => {
    let fail = true;
    const { store, calls, storage, toast: t } = setup({ 'POST /cart/checkout': () => { if (fail) { fail = false; throw Error('Mất mạng'); } return { isDuplicate: true }; } });
    await store.load();
    await store.checkout();
    expect(t.error).toHaveBeenCalledWith('Chưa gửi được yêu cầu', expect.stringContaining('giữ cùng mã'));
    await store.checkout();
    const ids = calls.filter(c => c[1] === '/cart/checkout').map(c => c[2].id);
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
    expect(t.info).toHaveBeenCalledWith('Lượt gọi món đã được ghi nhận', expect.any(String));
    expect(storage.getItem(`dusko-pending-${token}`)).toBeNull();
    expect(store.getState().busy).toBe(false);
  });

  test('checkout waits for a confirmation to clear and for pending basket changes', async () => {
    const { store, calls } = setup();
    await store.load();
    store.askClear();
    await store.checkout();
    expect(calls.some(c => c[1] === '/cart/checkout')).toBe(false);
  });

  test('a new table session clears the basket and tells the guest', async () => {
    let session = 's1';
    const { store, toast: t } = setup({ 'GET ': () => table({ sessionId: session }) });
    await store.load();
    session = 's2';
    await store.refreshTable();
    expect(store.getState().cart).toBeNull();
    expect(store.getState().message).toMatch(/lượt phục vụ mới/);
    expect(t.info).toHaveBeenCalled();
  });

  test('dishes removed from the menu stay visible and blocked while still in the basket', async () => {
    let products = [product];
    const { store, toast: t } = setup({ 'GET ': () => table({ products }) });
    await store.load();
    products = [];
    await store.refreshTable();
    expect(store.productById(1)).toMatchObject({ canOrder: false, availabilityReason: 'Đã ngừng bán' });
    expect(t.warning).toHaveBeenCalledWith('Giỏ món vừa thay đổi', expect.any(String));
  });

  test('a combo that would exceed what is left is refused locally', async () => {
    const { store, calls, toast: t } = setup();
    await store.load();
    expect(await store.changeCombo('1-2', 1, 90000)).toBe(false);
    expect(t.warning).toHaveBeenCalledWith('Chưa thể thêm combo', expect.any(String));
    expect(calls.some(c => c[1] === '/cart/combos/change')).toBe(false);
  });

  test('live events refresh only what changed', async () => {
    const { store, calls } = setup();
    await store.load();
    const verified = vi.fn(); store.on('customer.verified', verified);
    calls.length = 0;
    await store.handleLiveEvent({ action: 'cart.updated' });
    expect(calls.map(c => c[1])).toEqual(['/cart']);
    await store.handleLiveEvent({ action: 'customer.verified' });
    expect(verified).toHaveBeenCalled();
    await store.handleLiveEvent({ action: 'presence.changed', presence: 3 });
    expect(store.getState().presence).toBe(3);
  });
});

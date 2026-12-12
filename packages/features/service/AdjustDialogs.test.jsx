import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';

vi.mock('@dusko/core/live-updates.js', () => ({ watchChanges: (_request, _callback, _url, options) => { options.onStatus(true); return () => {}; } }));
const { createServiceStore } = await import('./service-store.js');
const { ServiceWorkspace } = await import('./ServiceWorkspace.jsx');

beforeAll(() => {
  // jsdom has no modal dialogs; open/close is enough for these flows.
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; this.dispatchEvent(new Event('close')); };
});
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

const product = (id, name, requiresPreparation = true) => ({ id, name, requiresPreparation });
const tables = [
  { id: 1, tableName: 'Bàn 1', status: 'SERVING', seatingCapacity: 4, currentSessionId: 'session' },
  { id: 2, tableName: 'Bàn 2', status: 'EMPTY', seatingCapacity: 2, currentSessionId: null },
  { id: 3, tableName: 'Bàn 3', status: 'SERVING', seatingCapacity: 4, currentSessionId: 'other' },
];
const session = {
  id: 'session', status: 'OPEN', partySize: 3, openedAt: new Date().toISOString(),
  orders: [{ id: 'order', status: 'PENDING', createdAt: new Date().toISOString(), totalAmount: 140000, finalAmount: 140000, items: [
    { id: 11, quantity: 2, price: 50000, kdsStatus: 'IN_BATCH', product: product(1, 'Cơm chiên') },
    { id: 12, quantity: 1, price: 40000, kdsStatus: 'COOKING', product: product(2, 'Lẩu') },
  ], itemVoids: [] }],
};

function workspace(role, handlers = {}) {
  const calls = [];
  const request = vi.fn(async (path, options = {}) => {
    calls.push({ path, body: options.body });
    for (const [pattern, reply] of Object.entries(handlers)) if (path.includes(pattern)) return typeof reply === 'function' ? reply(options.body) : reply;
    if (path.startsWith('/api/catalog/branches/1/tables')) return tables;
    if (path.includes('/session?')) return { table: tables[0], session, serviceRequests: [] };
    if (path.includes('/promotions')) return [];
    return {};
  });
  const store = createServiceStore({ request, role, userId: 'test', branchId: 1, initialData: { tables, products: [] }, toast: { error() {}, info() {}, warning() {} }, storage: { getItem: () => null, setItem() {}, removeItem() {} } });
  const view = render(<ServiceWorkspace store={store} />);
  return { ...view, store, calls };
}

async function openBill(view) {
  await act(async () => { fireEvent.click(view.container.querySelector('[data-sw="table"][data-id="1"]')); });
  await act(async () => { fireEvent.click(view.container.querySelector('[data-sw="tab"][data-tab="bill"]')); });
}
const dialog = () => document.querySelector('.sw-adjust-dialog');
const click = async element => { await act(async () => { fireEvent.click(element); }); };

test('a waiter cancels unstarted portions with a reason; cooked food stays locked for a manager', async () => {
  const view = workspace('WAITER', { '/items/cancel': { cancelledPortions: 1, wastedPortions: 0 } });
  await openBill(view);
  expect(view.container.querySelector('[data-sw="prebill"]')).toBeTruthy();
  await click(view.container.querySelector('[data-sw="cancel-items"]'));
  const accept = () => dialog().querySelector('[data-confirm="accept"]');
  expect(dialog().querySelector('[data-adjust-line="12"]').dataset.locked).toBe('true');
  expect(dialog().querySelector('[data-adjust-line="12"]').textContent).toMatch(/Bếp đang nấu · cần quản lý/);
  expect(dialog().querySelector('[aria-label="Thêm Lẩu"]').disabled).toBe(true);
  await click(dialog().querySelector('[aria-label="Thêm Cơm chiên"]'));
  expect(accept().disabled).toBe(true);
  await click(dialog().querySelector('[data-adjust-reason="Khách đổi ý"]'));
  expect(accept().textContent).toBe('Hủy 1 phần');
  expect(dialog().textContent).toMatch(/Trả lại kho1 phần/);
  await click(accept());
  expect(view.calls.find(call => call.path.endsWith('/items/cancel')).body).toEqual({ branchId: 1, sessionId: 'session', items: [{ itemId: 11, quantity: 1 }], reason: 'Khách đổi ý' });
  expect(dialog()).toBeNull();
  expect(view.container.querySelector('[data-sw-message]').textContent).toMatch(/Đã hủy 1 phần/);
});

test('a manager may cancel cooked food, and a server refusal stays inside the dialog', async () => {
  const view = workspace('MANAGER', { '/items/cancel': () => { throw Object.assign(Error('Món vừa được người khác cập nhật'), { status: 409 }); } });
  await openBill(view);
  await click(view.container.querySelector('[data-sw="cancel-items"]'));
  expect(dialog().querySelector('[data-adjust-line="12"]').dataset.locked).toBeUndefined();
  await click(dialog().querySelector('[aria-label="Thêm Lẩu"]'));
  await click(dialog().querySelector('[data-adjust-reason="OTHER"]'));
  await act(async () => { fireEvent.change(dialog().querySelector('[data-adjust="reason"]'), { target: { value: 'Khách dị ứng' } }); });
  expect(dialog().textContent).toMatch(/Ghi hao hụt1 phần/);
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(dialog()).toBeTruthy();
  expect(dialog().querySelector('[role="alert"]').textContent).toMatch(/người khác cập nhật/);
});

test('moving the table lists only empty tables and asks before seating over capacity', async () => {
  const view = workspace('WAITER', { '/move': { fromTable: { id: 1, name: 'Bàn 1' }, toTable: { id: 2, name: 'Bàn 2' } } });
  await openBill(view);
  await click(view.container.querySelector('[data-sw="move-table"]'));
  await act(async () => {});
  const select = dialog().querySelector('[data-adjust="target"]');
  expect([...select.options].map(option => option.textContent)).toEqual(['Chọn bàn', 'Bàn 2 · 2 chỗ']);
  await act(async () => { fireEvent.change(select, { target: { value: '2' } }); });
  const accept = dialog().querySelector('[data-confirm="accept"]');
  expect(accept.disabled).toBe(true);
  await click(dialog().querySelector('[data-adjust="over-capacity"]'));
  expect(accept.disabled).toBe(false);
  await click(accept);
  expect(view.calls.find(call => call.path.endsWith('/move')).body).toEqual({ branchId: 1, sessionId: 'session', toTableId: 2, allowOverCapacity: true });
});

test('dishes can move to an open table or open an empty one with its own guest count', async () => {
  const view = workspace('WAITER', { '/items/move': { movedPortions: 2, toTable: { id: 2, name: 'Bàn 2' } } });
  await openBill(view);
  await click(view.container.querySelector('[data-sw="move-items"]'));
  await act(async () => {});
  const select = dialog().querySelector('[data-adjust="target"]');
  expect([...select.options].map(option => option.textContent)).toEqual(['Chọn bàn', 'Bàn 2 · Trống · 2 chỗ', 'Bàn 3 · Đang phục vụ']);
  await act(async () => { fireEvent.change(select, { target: { value: '3' } }); });
  expect(dialog().querySelector('[data-adjust="party-size"]')).toBeNull();
  await act(async () => { fireEvent.change(select, { target: { value: '2' } }); });
  await click(dialog().querySelector('[aria-label="Thêm Cơm chiên"]'));
  await click(dialog().querySelector('[aria-label="Thêm Cơm chiên"]'));
  await act(async () => { fireEvent.change(dialog().querySelector('[data-adjust="party-size"]'), { target: { value: '2' } }); });
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(view.calls.find(call => call.path.endsWith('/items/move')).body).toEqual({ branchId: 1, sessionId: 'session', toTableId: 2, items: [{ itemId: 11, quantity: 2 }], partySize: 2, allowOverCapacity: false });
});

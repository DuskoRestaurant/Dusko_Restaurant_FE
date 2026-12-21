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

function workspace(role, handlers = {}, options = {}) {
  const calls = [];
  const request = vi.fn(async (path, init = {}) => {
    calls.push({ path, body: init.body });
    for (const [pattern, reply] of Object.entries(handlers)) if (path.includes(pattern)) return typeof reply === 'function' ? reply(init.body) : reply;
    if (path.startsWith('/api/catalog/branches/1/tables')) return tables;
    if (path.includes('/session?')) return { table: tables[0], session: options.session || session, serviceRequests: [] };
    if (path.includes('/promotions')) return [];
    return {};
  });
  const store = createServiceStore({ request, role, userId: 'test', branchId: 1, initialData: { tables, products: [] }, toast: { error() {}, info() {}, warning() {} }, storage: { getItem: () => null, setItem() {}, removeItem() {} }, ...options });
  const view = render(<ServiceWorkspace store={store} />);
  return { ...view, store, calls };
}

async function openBill(view) {
  await act(async () => { fireEvent.click(view.container.querySelector('[data-sw="table"][data-id="1"]')); });
  await act(async () => { fireEvent.click(view.container.querySelector('[data-sw="tab"][data-tab="bill"]')); });
}
const dialog = () => document.querySelector('.sw-adjust-dialog');
const click = async element => { await act(async () => { fireEvent.click(element); }); };

test('a waiter cancels unstarted portions with a reason; cooked food needs a manager PIN', async () => {
  const view = workspace('WAITER', { '/items/cancel': { cancelledPortions: 1, wastedPortions: 0 } });
  await openBill(view);
  expect(view.container.querySelector('[data-sw="prebill"]')).toBeTruthy();
  await click(view.container.querySelector('[data-sw="cancel-items"]'));
  const accept = () => dialog().querySelector('[data-confirm="accept"]');
  expect(dialog().querySelector('[data-adjust-line="12"]').textContent).toMatch(/Bếp đang nấu · cần quản lý duyệt/);
  expect(dialog().querySelector('[data-approval]')).toBeNull();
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
  await click(dialog().querySelector('[data-adjust="target"]'));
  expect([...dialog().querySelectorAll('[data-target-option]')].map(option => option.textContent)).toEqual(['Bàn 2 · 2 chỗ']);
  await click(dialog().querySelector('[data-target-option="2"]'));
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
  await click(dialog().querySelector('[data-adjust="target"]'));
  expect([...dialog().querySelectorAll('[data-target-option]')].map(option => option.textContent)).toEqual(['Bàn 2 · Trống · 2 chỗ', 'Bàn 3 · Đang phục vụ']);
  await click(dialog().querySelector('[data-target-option="3"]'));
  expect(dialog().querySelector('[data-adjust="party-size"]')).toBeNull();
  await click(dialog().querySelector('[data-adjust="target"]'));
  await click(dialog().querySelector('[data-target-option="2"]'));
  await click(dialog().querySelector('[aria-label="Thêm Cơm chiên"]'));
  await click(dialog().querySelector('[aria-label="Thêm Cơm chiên"]'));
  await act(async () => { fireEvent.change(dialog().querySelector('[data-adjust="party-size"]'), { target: { value: '2' } }); });
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(view.calls.find(call => call.path.endsWith('/items/move')).body).toEqual({ branchId: 1, sessionId: 'session', toTableId: 2, items: [{ itemId: 11, quantity: 2 }], partySize: 2, allowOverCapacity: false });
});

const served = {
  ...session, linkedTables: [{ id: 1, tableName: 'Bàn 1', seatingCapacity: 4 }, { id: 4, tableName: 'Bàn 4', seatingCapacity: 4 }], settlements: [],
  orders: [{ id: 'paid', status: 'PENDING', createdAt: new Date().toISOString(), totalAmount: 140000, discountAmount: 0, finalAmount: 140000, items: [
    { id: 21, quantity: 2, price: 50000, kdsStatus: 'DONE', servedAt: new Date().toISOString(), product: product(1, 'Cơm chiên') },
    { id: 22, quantity: 1, price: 40000, kdsStatus: 'DONE', servedAt: new Date().toISOString(), product: product(2, 'Lẩu') },
  ], itemVoids: [] }],
};
const setValue = async (element, value) => { await act(async () => { fireEvent.change(element, { target: { value } }); }); };

test('a cashier splits the bill between two guests, one paying cash with change', async () => {
  const receipt = vi.fn();
  const view = workspace('CASHIER', { '/checkout': { settlementId: 'set-1', change: 30000 } }, { session: served, receipt });
  await openBill(view);
  expect(view.container.querySelector('.sw-title-meta').textContent).toMatch(/Gộp với Bàn 4/);
  await click(view.container.querySelector('[data-sw="checkout"]'));
  expect(dialog().querySelector('[data-pay="amount"]').value).toBe('140000');
  await setValue(dialog().querySelector('[data-pay="people"]'), '2');
  await click(dialog().querySelector('[data-pay="split"]'));
  const rows = () => [...dialog().querySelectorAll('[data-pay-line]')];
  expect(rows().map(row => row.querySelector('[data-pay="amount"]').value)).toEqual(['70000', '70000']);
  await setValue(rows()[1].querySelector('[data-pay="method"]'), 'POS_CARD');
  await setValue(rows()[0].querySelector('[data-pay="tendered"]'), '100000');
  expect(dialog().querySelector('[data-pay-change]').textContent).toMatch(/30\.000/);
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(view.calls.find(call => call.path.endsWith('/checkout')).body).toEqual({ branchId: 1, sessionId: 'session', payments: [{ method: 'CASH', amount: 70000, tendered: 100000 }, { method: 'POS_CARD', amount: 70000 }] });
  expect(receipt).toHaveBeenCalledWith(expect.any(Function), 'settlement', 'set-1');
});

test('a guest pays for one dish apart; the amount follows the selection', async () => {
  const receipt = vi.fn();
  const view = workspace('CASHIER', { '/pay-items': { settlementId: 'set-2', amount: 50000, change: 0, closed: false } }, { session: served, receipt });
  await openBill(view);
  await click(view.container.querySelector('[data-sw="pay-items"]'));
  expect(dialog().querySelector('[data-confirm="accept"]').disabled).toBe(true);
  await click(dialog().querySelector('[aria-label="Thêm Cơm chiên"]'));
  expect(dialog().querySelector('[data-pay="amount"]').value).toBe('50000');
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(view.calls.find(call => call.path.endsWith('/pay-items')).body).toEqual({ branchId: 1, sessionId: 'session', items: [{ itemId: 21, quantity: 1 }], payments: [{ method: 'CASH', amount: 50000 }] });
  expect(receipt).toHaveBeenCalledWith(expect.any(Function), 'settlement', 'set-2');
});

test('a cashier adds a service fee alone; a discount asks for a manager PIN; waiters do not take money', async () => {
  const view = workspace('CASHIER', { '/adjustment': { adjustment: { surcharge: { amount: 7000 } } } }, { session: served });
  await openBill(view);
  await click(view.container.querySelector('[data-sw="adjust-bill"]'));
  expect(dialog().querySelector('[data-adjust-group="Giảm giá"]').disabled).toBe(false);
  await setValue(dialog().querySelector('[data-adjust-group="Giảm giá"] [data-adjust="mode"]'), 'PERCENT');
  expect(dialog().querySelector('[data-approval]')).toBeTruthy();
  await setValue(dialog().querySelector('[data-adjust-group="Giảm giá"] [data-adjust="mode"]'), '');
  expect(dialog().querySelector('[data-approval]')).toBeNull();
  const fee = dialog().querySelector('[data-adjust-group="Phụ thu"]');
  await setValue(fee.querySelector('[data-adjust="mode"]'), 'PERCENT');
  await setValue(fee.querySelector('[data-adjust="value"]'), '5');
  await setValue(fee.querySelector('[data-adjust="reason"]'), 'Phí phục vụ');
  expect(dialog().textContent).toMatch(/Phụ thu\+7\.000/);
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(view.calls.find(call => call.path.endsWith('/adjustment')).body).toEqual({ branchId: 1, sessionId: 'session', discount: null, surcharge: { mode: 'PERCENT', value: 5, reason: 'Phí phục vụ' } });
  cleanup(); document.body.innerHTML = '';
  const waiter = workspace('WAITER', {}, { session: served });
  await openBill(waiter);
  expect(waiter.container.querySelector('[data-sw="pay-items"]')).toBeNull();
  expect(waiter.container.querySelector('[data-sw="adjust-bill"]')).toBeNull();
});

test('merging lists tables with guests and empty ones; a joined table can be released', async () => {
  const view = workspace('WAITER', { '/merge': { table: 'Bàn 1', other: 'Bàn 3' }, '/detach': { detached: { id: 4, name: 'Bàn 4' } } }, { session: served });
  await openBill(view);
  await click(view.container.querySelector('[data-sw="merge"]'));
  await act(async () => {});
  await click(dialog().querySelector('[data-adjust="target"]'));
  expect([...dialog().querySelectorAll('[data-target-option]')].map(option => option.textContent)).toEqual(['Bàn 2 · Trống · 2 chỗ', 'Bàn 3 · Đang phục vụ · 0 khách']);
  expect(dialog().querySelector('[data-linked-table="4"]')).toBeTruthy();
  await click(dialog().querySelector('[data-adjust="detach"]'));
  expect(view.calls.find(call => call.path.endsWith('/detach')).body).toEqual({ branchId: 1, sessionId: 'session', detachTableId: 4 });
  expect(dialog()).toBeNull();
  await click(view.container.querySelector('[data-sw="merge"]'));
  await act(async () => {});
  await click(dialog().querySelector('[data-adjust="target"]'));
  await click(dialog().querySelector('[data-target-option="3"]'));
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(view.calls.find(call => call.path.endsWith('/merge')).body).toEqual({ branchId: 1, sessionId: 'session', withTableId: 3 });
});

test('cooked food and a discount go through with a manager PIN typed on this device', async () => {
  const view = workspace('WAITER', { '/items/cancel': { cancelledPortions: 1, wastedPortions: 1 }, '/approvers': [{ id: 7, fullName: 'Quản lý Hà' }] });
  await openBill(view);
  await click(view.container.querySelector('[data-sw="cancel-items"]'));
  await click(dialog().querySelector('[aria-label="Thêm Lẩu"]'));
  await click(dialog().querySelector('[data-adjust-reason="Món lỗi"]'));
  await act(async () => {});
  const accept = () => dialog().querySelector('[data-confirm="accept"]');
  expect(dialog().querySelector('[data-approval="manager"]').value).toBe('7', 'the only approver is preselected');
  expect(accept().disabled).toBe(true);
  await setValue(dialog().querySelector('[data-approval="pin"]'), '25a80');
  expect(dialog().querySelector('[data-approval="pin"]').value).toBe('2580');
  await click(accept());
  expect(view.calls.find(call => call.path.endsWith('/items/cancel')).body).toEqual({ branchId: 1, sessionId: 'session', items: [{ itemId: 12, quantity: 1 }], reason: 'Món lỗi', approval: { managerId: 7, pin: '2580' } });
});

test('khách bỏ về asks for a reason and a PIN, then frees the table', async () => {
  const view = workspace('WAITER', { '/walkout': { amount: 140000 }, '/approvers': [{ id: 7, fullName: 'Quản lý Hà' }] });
  await openBill(view);
  await click(view.container.querySelector('[data-sw="walkout"]'));
  await act(async () => {});
  expect(dialog().textContent).toMatch(/Ghi thất thu40\.000/);
  expect(dialog().textContent).toMatch(/Hủy món chưa nấu2 phần/);
  await setValue(dialog().querySelector('[data-adjust="reason"]'), 'Khách đi không báo');
  await setValue(dialog().querySelector('[data-approval="pin"]'), '2580');
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(view.calls.find(call => call.path.endsWith('/walkout')).body).toEqual({ branchId: 1, sessionId: 'session', reason: 'Khách đi không báo', approval: { managerId: 7, pin: '2580' } });
  expect(view.container.querySelector('[data-sw-message]').textContent).toMatch(/thất thu/);
});

test('bookings: add one for tonight, then seat the guests at a free table', async () => {
  const { ReservationsPanel, bookingBody } = await import('./ReservationsPanel.jsx');
  expect(bookingBody({ customerName: ' Chị Lan ', phone: '0901234567', partySize: '3', day: '2026-12-12', time: '19:30', tableId: '2', durationMinutes: '90', note: '' })).toEqual({ customerName: 'Chị Lan', phone: '0901234567', partySize: 3, reservedAt: '2026-12-12T12:30:00.000Z', durationMinutes: 90, tableId: 2, note: '' });
  const rows = [{ id: 5, customerName: 'Anh Tú', phone: '0907654321', partySize: 2, reservedAt: new Date(Date.now() + 1800000).toISOString(), durationMinutes: 90, tableId: null, tableName: null, status: 'BOOKED', late: false }];
  const calls = [];
  const suggest = { single: [{ tableIds: [2], label: 'Bàn 2', capacity: 2, wasteSeats: 0, reason: 'Trống cả buổi' }], pairs: [], summary: 'Khung 19:00–20:30: ưu tiên Bàn 2 vì vừa đúng số khách.' };
  const store = { branchId: 1, refresh: vi.fn(async () => {}), actions: { openTable: vi.fn(async () => {}) }, request: vi.fn(async (path, init = {}) => { calls.push({ path, body: init.body }); if (path.startsWith('/api/staff/reservations/suggest?')) return suggest; return path.startsWith('/api/staff/reservations?') ? rows : {}; }) };
  const onClose = vi.fn();
  const view = render(<ReservationsPanel store={store} tables={tables} onClose={onClose} />);
  await act(async () => {});
  expect(view.container.querySelector('[data-booking-row="5"]').textContent).toMatch(/Anh Tú · 2 khách.*Chưa xếp bàn/);
  await click(view.container.querySelector('[data-sw="booking-add"]'));
  expect(dialog().querySelector('[data-suggest-table="2"]').textContent).toContain('Bàn 2 · 2 chỗ');
  expect(dialog().querySelector('[data-suggest-table="2"]').textContent).toContain('Trống cả buổi');
  const accept = () => dialog().querySelector('[data-confirm="accept"]');
  await setValue(dialog().querySelector('[data-booking="name"]'), 'Chị Lan');
  await setValue(dialog().querySelector('[data-booking="phone"]'), '0901234567');
  await setValue(dialog().querySelector('[data-booking="party"]'), '3');
  await setValue(dialog().querySelector('[data-booking="table"]'), '2');
  expect(accept().disabled).toBe(true);
  await click(dialog().querySelector('[data-adjust="over-capacity"]'));
  await click(accept());
  const created = calls.find(call => call.path === '/api/staff/reservations').body;
  expect([created.customerName, created.partySize, created.tableId, created.allowOverCapacity]).toEqual(['Chị Lan', 3, 2, true]);
  await click(view.container.querySelector('[data-booking-row="5"] [data-booking-action="seat"]'));
  expect([...dialog().querySelector('[data-booking="seat-table"]').options].map(o => o.textContent)).toEqual(['Chọn bàn trống', 'Bàn 2 · 2 chỗ (Gợi ý)']);
  expect(dialog().querySelector('[data-booking="seat-table"]').value).toBe('2');
  await setValue(dialog().querySelector('[data-booking="seat-table"]'), '2');
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(calls.find(call => call.path.endsWith('/5/seat')).body).toEqual({ branchId: 1, tableId: 2, allowOverCapacity: false });
  expect(onClose).toHaveBeenCalled();
  expect(store.actions.openTable).toHaveBeenCalledWith(2);
});

test('rejecting a waiting request needs a reason before the button works', async () => {
  const waiting = { ...session, orders: [{ id: 'wait', status: 'AWAITING_CONFIRMATION', source: 'STAFF_APP', createdAt: new Date().toISOString(), totalAmount: 50000, finalAmount: 50000, items: [{ id: 31, quantity: 1, price: 50000, kdsStatus: 'WAITING', product: product(1, 'Cơm chiên') }], itemVoids: [] }] };
  const view = workspace('WAITER', { '/reject': { id: 'wait', status: 'CANCELLED' } }, { session: waiting });
  await act(async () => { fireEvent.click(view.container.querySelector('[data-sw="table"][data-id="1"]')); });
  await click(view.container.querySelector('[data-sw="show-reject"]'));
  const reject = () => view.container.querySelector('[data-sw="reject"]');
  expect(reject().disabled).toBe(true);
  await setValue(view.container.querySelector('[data-reason="wait"]'), 'Gọi nhầm món');
  expect(reject().disabled).toBe(false);
  await click(reject());
  expect(view.calls.find(call => call.path.endsWith('/wait/reject')).body).toEqual({ branchId: 1, reason: 'Gọi nhầm món' });
});

test('a cashier shares the bill evenly, then takes one share; a share already paid cannot be picked', async () => {
  const split = { parts: 3, total: 140000, shares: [46668, 46666, 46666], paid: [{ index: 0, settlementId: 's0', at: '' }] };
  const view = workspace('CASHIER', { '/split-even': { split: { ...split, paid: [] } }, '/pay-share': { index: 1, amount: 46666, parts: 3, paidShares: 2, change: 0, closed: false } }, { session: { ...served, billSplit: split } });
  await openBill(view);
  const button = view.container.querySelector('[data-sw="split-bill"]');
  expect(button.textContent).toBe('Chia đều · 1/3');
  await click(button);
  const radios = dialog().querySelectorAll('[data-split-shares] input');
  expect(radios[0].disabled).toBe(true);
  expect(dialog().querySelector('[data-split-clear]')).toBeNull();
  expect(dialog().querySelector('[data-confirm="accept"]').textContent).toContain('Thu phần 2');
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(view.calls.find(call => call.path.endsWith('/pay-share')).body).toEqual({ branchId: 1, sessionId: 'session', index: 1, payments: [{ method: 'CASH', amount: 46666 }] });
});

test('without a split the dialog asks how many guests pay', async () => {
  const view = workspace('CASHIER', { '/split-even': { split: { parts: 4, total: 140000, shares: [35000, 35000, 35000, 35000], paid: [] } } }, { session: served });
  await openBill(view);
  await click(view.container.querySelector('[data-sw="split-bill"]'));
  fireEvent.change(dialog().querySelector('[data-adjust="parts"]'), { target: { value: '4' } });
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(view.calls.find(call => call.path.endsWith('/split-even')).body).toEqual({ branchId: 1, sessionId: 'session', parts: 4 });
});

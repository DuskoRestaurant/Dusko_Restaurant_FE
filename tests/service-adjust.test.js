import test from 'node:test';
import assert from 'node:assert/strict';
import { adjustableLines, cancelKind, cancelSummary, emptyTables, itemTargets, partyValue, pickedLines } from '../packages/features/service/service-adjust.js';
import { receiptMarkup } from '../packages/core/receipt-format.js';

const food = { requiresPreparation: true }, drink = { requiresPreparation: false };

test('only food the kitchen has not started is cancelled without a manager', () => {
  assert.deepEqual(cancelKind({ kdsStatus: 'WAITING', product: food }), { wasted: false, managerOnly: false });
  assert.deepEqual(cancelKind({ kdsStatus: 'IN_BATCH', product: food }), { wasted: false, managerOnly: false });
  assert.deepEqual(cancelKind({ kdsStatus: 'DONE', product: drink }), { wasted: false, managerOnly: false });
  assert.equal(cancelKind({ kdsStatus: 'COOKING', product: food }).managerOnly, true);
  assert.equal(cancelKind({ kdsStatus: 'DONE', product: food }).wasted, true);
  assert.equal(cancelKind({ kdsStatus: 'DONE', product: drink, servedAt: '2026-12-12T10:00:00Z' }).wasted, true);
});

test('adjustable lines are confirmed unpaid lines; gifts can be cancelled but not moved', () => {
  const session = { orders: [
    { id: 'a', status: 'PENDING', items: [{ id: 1, product: food }, { id: 2, product: food, isGift: true }] },
    { id: 'b', status: 'AWAITING_CONFIRMATION', items: [{ id: 3, product: food }] },
    { id: 'c', status: 'CANCELLED', items: [] },
  ] };
  assert.deepEqual(adjustableLines(session).map(line => line.id), [1, 2]);
  assert.deepEqual(adjustableLines(session, { move: true }).map(line => line.id), [1]);
  assert.equal(adjustableLines(session)[0].order.id, 'a');
  assert.deepEqual(adjustableLines(null), []);
});

test('cancel summary splits released and written-off portions', () => {
  const lines = [{ id: 1, kdsStatus: 'WAITING', price: 50000, product: food }, { id: 2, kdsStatus: 'COOKING', price: 30000, product: food }];
  assert.deepEqual(cancelSummary(lines, { 1: 2, 2: 1 }), { released: 2, wasted: 1, amount: 130000, portions: 3 });
  assert.deepEqual(pickedLines({ 1: 2, 2: 0, 3: 1 }), [{ itemId: 1, quantity: 2 }, { itemId: 3, quantity: 1 }]);
});

test('move targets exclude the current, held and legacy tables, in natural order', () => {
  const tables = [
    { id: 1, tableName: 'Bàn 1', status: 'SERVING', currentSessionId: 's1' },
    { id: 2, tableName: 'Bàn 10', status: 'EMPTY', currentSessionId: null },
    { id: 3, tableName: 'Bàn 2', status: 'EMPTY', currentSessionId: null },
    { id: 4, tableName: 'Bàn 3', status: 'RESERVED', currentSessionId: null },
    { id: 5, tableName: 'Bàn 4', status: 'EMPTY', currentSessionId: null, pendingOrderCount: 1 },
    { id: 6, tableName: 'Bàn 5', status: 'SERVING', currentSessionId: 's6' },
  ];
  assert.deepEqual(emptyTables(tables, 1).map(t => t.tableName), ['Bàn 2', 'Bàn 10']);
  assert.deepEqual(itemTargets(tables, 1).map(t => t.tableName), ['Bàn 2', 'Bàn 5', 'Bàn 10']);
  assert.equal(partyValue('3'), 3);
  for (const bad of ['', '0', '2.5', 'x', '201']) assert.equal(partyValue(bad), null);
});

test('a provisional bill prints as unpaid and never as a receipt', () => {
  const html = receiptMarkup({ snapshot: { kind: 'PREBILL', code: 'TT-1', restaurantName: 'DUSKO', address: 'HCM', tableName: 'Bàn 2', partySize: 4, printCount: 2, openedAt: '2026-12-12T10:00:00Z', issuedAt: '2026-12-12T11:00:00Z', staffName: 'An', items: [{ name: 'Cơm', quantity: 2, price: 50000, total: 100000, note: '' }], subtotal: 100000, discount: 10000, total: 90000, unservedCount: 1, unconfirmedCount: 0 } });
  assert.match(html, /PHIẾU TẠM TÍNH/);
  assert.match(html, /Chưa thanh toán/);
  assert.match(html, /lần in 2/);
  assert.match(html, /Món chưa mang ra/);
  assert.doesNotMatch(html, /HÓA ĐƠN THANH TOÁN|Hình thức/);
});

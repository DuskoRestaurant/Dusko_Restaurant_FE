import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { ReceiptManager } from './ReceiptManager.jsx';
import { DailyReport } from './DailyReport.jsx';
import { receiptSettlement } from './SettlementDialogs.jsx';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; this.dispatchEvent(new Event('close')); };
});
afterEach(() => { cleanup(); document.body.innerHTML = ''; });

const receipt = { id: 'r1', targetKey: 'settlement:set-1', snapshot: { settlementId: 'set-1', code: 'HD-1', issuedAt: '2026-12-12T11:00:00Z', tableName: 'Bàn 1', staffName: 'Thu ngân', total: 100000, payments: [{ method: 'POS_CARD', amount: 100000, tendered: null, change: 0 }], items: [], subtotal: 100000, discount: 0, total2: 0, restaurantName: 'D', address: 'A', openedAt: '2026-12-12T10:00:00Z', paymentMethods: ['POS_CARD'] } };
const click = async element => { await act(async () => { fireEvent.click(element); }); };
const setValue = async (element, value) => { await act(async () => { fireEvent.change(element, { target: { value } }); }); };
const dialog = () => document.querySelector('.sw-adjust-dialog');

test('only live payments can be refunded or fixed, and VNPay lines are never re-entered', () => {
  expect(receiptSettlement(receipt)).toMatchObject({ id: 'set-1', fixable: true });
  expect(receiptSettlement({ ...receipt, snapshot: { ...receipt.snapshot, refundedAt: 'x' } })).toBeNull();
  expect(receiptSettlement({ ...receipt, snapshot: { ...receipt.snapshot, payments: [{ method: 'QR_BANKING', amount: 100000 }] } }).fixable).toBe(false);
  expect(receiptSettlement({ targetKey: 'session:abc', snapshot: { total: 1 } })).toBeNull();
});

test('a cashier fixes a card payment to cash with a manager PIN, then the list reloads', async () => {
  const calls = [];
  const request = vi.fn(async (path, init = {}) => {
    calls.push({ path, body: init.body });
    if (path.startsWith('/api/receipts/history')) return { items: [receipt], total: 1, pageSize: 20 };
    if (path.startsWith('/api/staff/approvers')) return [{ id: 7, fullName: 'Quản lý Hà' }];
    return {};
  });
  const notice = vi.fn();
  const view = render(<ReceiptManager request={request} branchId={1} canAdjust onNotice={notice} />);
  await act(async () => {});
  await click(view.container.querySelector('[data-rm-open="0"]'));
  expect([...document.querySelectorAll('[data-receipt-action]')].map(b => b.textContent)).toEqual(['Sửa phương thức', 'Hoàn tiền']);
  await click(document.querySelector('[data-receipt-action="fix"]'));
  await act(async () => {});
  await setValue(dialog().querySelector('[data-pay="method"]'), 'CASH');
  await setValue(dialog().querySelector('[data-refund="reason"]'), 'Bấm nhầm thẻ');
  await setValue(dialog().querySelector('[data-approval="pin"]'), '2580');
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(calls.find(call => call.path.endsWith('/payments')).body).toEqual({ branchId: 1, payments: [{ method: 'CASH', amount: 100000 }], reason: 'Bấm nhầm thẻ', approval: { managerId: 7, pin: '2580' } });
  expect(notice).toHaveBeenCalledWith('Đã sửa phương thức thanh toán.');
  expect(calls.filter(call => call.path.startsWith('/api/receipts/history')).length).toBe(2);
});

test('a manager refunds without a PIN; receipts without a payment record offer nothing', async () => {
  const calls = [];
  const request = vi.fn(async (path, init = {}) => { calls.push({ path, body: init.body }); return path.startsWith('/api/receipts/history') ? { items: [receipt, { id: 'old', targetKey: 'session:x', snapshot: { ...receipt.snapshot, settlementId: undefined } }], total: 2, pageSize: 20 } : {}; });
  const view = render(<ReceiptManager request={request} branchId={1} canAdjust manager />);
  await act(async () => {});
  await click(view.container.querySelector('[data-rm-open="1"]'));
  expect(document.querySelectorAll('[data-receipt-action]').length).toBe(0);
  document.querySelector('.receipt-dialog [data-close]').click();
  await click(view.container.querySelector('[data-rm-open="0"]'));
  await click(document.querySelector('[data-receipt-action="refund"]'));
  expect(dialog().querySelector('[data-approval]')).toBeNull();
  expect(dialog().querySelector('[data-refund="method"]').value).toBe('POS_CARD');
  await setValue(dialog().querySelector('[data-refund="reason"]'), 'Khách phản ánh');
  await click(dialog().querySelector('[data-confirm="accept"]'));
  expect(calls.find(call => call.path.endsWith('/refund')).body).toEqual({ branchId: 1, reason: 'Khách phản ánh', refundMethod: 'POS_CARD' });
});

test('the daily summary shows money by method and the cancelled dishes', async () => {
  const report = { day: '2026-12-12', collected: 150000, refunded: 50000, net: 100000, writtenOff: 30000, bills: 3, partialBills: 1, change: 20000, discount: 5000, surcharge: 7000,
    methods: [{ method: 'CASH', amount: 100000, count: 2 }, { method: 'POS_CARD', amount: 50000, count: 1 }], refunds: [], writeOffs: [],
    voids: { portions: 2, amount: 80000, wastedPortions: 1, reasons: [], items: [{ at: '2026-12-12T11:00:00Z', product: 'Lẩu', quantity: 1, amount: 40000, reason: 'Món lỗi', wasted: true, by: 'An' }] } };
  const request = vi.fn(async () => report);
  const view = render(<DailyReport request={request} branchId={1} />);
  await act(async () => {});
  expect(request.mock.calls[0][0]).toMatch(/\/api\/staff\/reports\/daily\?branchId=1&day=\d{4}-\d{2}-\d{2}/);
  expect(view.container.querySelector('[data-dr-method="CASH"]').textContent).toMatch(/Tiền mặt.*2.*100\.000/);
  expect(view.container.textContent).toMatch(/3 \(1 trả riêng\)/);
  expect(view.container.textContent).toMatch(/Lẩu · hao hụt/);
});

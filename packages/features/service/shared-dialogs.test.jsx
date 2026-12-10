import { act } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { showQrPreview } from './qr-preview.jsx';
import { showVnpayPayment } from './vnpay-payment.jsx';
import { openReceipt } from '../receipt/receipt.jsx';

if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { if (this.open) { this.open = false; this.dispatchEvent(new Event('close')); } };
}
URL.createObjectURL ||= () => 'blob:qr'; URL.revokeObjectURL ||= () => {};
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
afterEach(async () => { vi.useRealTimers(); document.querySelectorAll('dialog').forEach(d => d.open && d.close()); await settle(); document.body.innerHTML = ''; });

test('the table QR refuses a non-web menu link and offers open and download', async () => {
  expect(() => showQrPreview({ svg: '<svg/>', tableName: 'Bàn 1', branchName: 'Q1', url: 'javascript:alert(1)' })).toThrow('Đường dẫn thực đơn không hợp lệ');
  expect(document.querySelector('dialog')).toBeNull();
  act(() => showQrPreview({ svg: '<svg/>', tableName: 'Bàn 1/A', branchName: 'Dusko Q1', url: 'https://dusko.io.vn/m?t=1' }));
  const dialog = document.querySelector('dialog.qr-preview');
  expect(dialog.getAttribute('aria-labelledby')).toBe('qr-preview-title');
  expect(dialog.querySelector('h2').textContent).toBe('QR · Bàn 1/A');
  expect(dialog.querySelector('.qr-preview-open').href).toBe('https://dusko.io.vn/m?t=1');
  expect(dialog.querySelector('.qr-preview-download').getAttribute('download')).toBe('QR-Bàn-1-A.svg');
  act(() => dialog.querySelector('.qr-preview-close').click());
  await settle();
  expect(document.querySelector('dialog')).toBeNull();
});

test('VNPay checks the link and image, polls until paid and stops when closed', async () => {
  const payment = { id: 'P1', paymentUrl: 'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?x', qrDataUrl: 'data:image/png;base64,AA', amount: 265000, expiresAt: '2026-12-10T08:15:00Z' };
  expect(() => showVnpayPayment({ ...payment, paymentUrl: 'https://evil.test/paymentv2/vpcpay.html' }, vi.fn())).toThrow('Không mở được trang thanh toán VNPay');
  expect(() => showVnpayPayment({ ...payment, qrDataUrl: 'https://x/qr.png' }, vi.fn())).toThrow('Ảnh QR không hợp lệ');
  const answers = [{ status: 'PENDING' }, { status: 'SUCCEEDED' }];
  const request = vi.fn(async () => answers.shift());
  const onPaid = vi.fn();
  vi.useFakeTimers();
  let stop;
  act(() => { stop = showVnpayPayment(payment, request, onPaid); });
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  const status = document.querySelector('dialog.vnpay-payment .vnpay-status');
  expect(status.textContent).toBe('Đang chờ VNPay xác nhận thanh toán…');
  await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
  expect(status.textContent).toBe('Thanh toán thành công. Hóa đơn đã được cập nhật.');
  expect(onPaid).toHaveBeenCalledTimes(1);
  await act(async () => { await vi.advanceTimersByTimeAsync(9000); });
  expect(request).toHaveBeenCalledTimes(2);
  act(() => stop());
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  expect(document.querySelector('dialog.vnpay-payment')).toBeNull();
});

test('a failed receipt offers a retry that opens the receipt', async () => {
  let fail = true;
  const request = vi.fn(async () => { if (fail) throw Error('Máy chủ bận'); return { snapshot: { restaurantName: 'DUSKO', address: 'Q1', code: 'HD-1', tableName: 'Bàn 2', openedAt: '2026-10-18T10:00:00Z', issuedAt: '2026-10-18T11:00:00Z', cashier: 'Thu ngân', paymentMethods: ['CASH'], items: [], subtotal: 0, discount: 0, total: 0 } }; });
  await act(async () => { await openReceipt(request, 'order', 7); });
  const error = document.querySelector('dialog.receipt-history');
  expect(error.querySelector('p').textContent).toBe('Chưa tạo được hóa đơn: Máy chủ bận. Giao dịch đã thanh toán không bị thay đổi.');
  fail = false;
  act(() => [...error.querySelectorAll('button')].find(b => b.textContent === 'Thử lại').click());
  await settle(); await settle();
  const dialog = document.querySelector('dialog.receipt-dialog');
  expect(dialog.getAttribute('aria-label')).toBe('Hóa đơn thanh toán');
  expect(dialog.querySelector('.receipt-preview').shadowRoot.textContent).toMatch(/HD-1/);
  expect(request).toHaveBeenCalledWith('/api/receipts/order/7', { method: 'POST', body: {} });
});

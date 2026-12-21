// VNPay QR payment in a modal (React; same markup and vnpay-payment.css as before). Polls the
// payment every 3 s until it settles; closing the modal stops polling but never cancels the payment.
import './vnpay-payment.css';
import { useEffect, useRef, useState } from 'react';
import { ModalDialog, openDialog } from '@dusko/ui/react/dialog.jsx';

const SETTLED = {
  SUCCEEDED: 'Thanh toán thành công. Hóa đơn đã được cập nhật.',
  FAILED: 'Giao dịch không thành công hoặc đã hủy. Có thể đóng và tạo yêu cầu mới.',
  EXPIRED: 'Mã thanh toán đã hết hạn. Vui lòng kiểm tra giao dịch trước khi thanh toán lại.',
  REVIEW: 'Giao dịch cần kiểm tra. Vui lòng liên hệ thu ngân trước khi thanh toán lại.',
};

import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';

function VnpayPayment({ dispose, payment, href, request, onPaid, onCancelled, handle }) {
  const ref = useRef(null);
  const [status, setStatus] = useState('Đang chờ thanh toán…');
  const [pendingCancel, setPendingCancel] = useState(false);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    let stopped = false, busy = false, controller;
    const stop = () => { stopped = true; clearInterval(timer); controller?.abort(); };
    async function poll() {
      if (stopped || busy) return;
      busy = true; controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const result = await request(`/api/payments/vnpay/${encodeURIComponent(payment.id)}`, { signal: controller.signal });
        if (stopped) return;
        if (SETTLED[result.status]) { setSettled(true); setStatus(SETTLED[result.status]); stop(); if (result.status === 'SUCCEEDED') await onPaid(); }
        else setStatus('Đang chờ VNPay xác nhận thanh toán…');
      } catch (error) { if (!stopped) setStatus(`Chưa kiểm tra được trạng thái: ${error.message}. Không thu tiền lần hai.`); }
      finally { busy = false; clearTimeout(timeout); }
    }
    const timer = setInterval(poll, 3000);
    handle.stop = stop;
    handle.dialog = () => ref.current;
    poll();
    return stop;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function cancelQr() {
    if (pendingCancel || settled) return;
    if (!await confirmDialog({ title: 'Hủy QR VNPay đang chờ?', message: 'Chỉ hủy khi khách chưa chuyển khoản. Sau khi hủy bạn có thể thu tiền mặt, quẹt thẻ hoặc gọi thêm món.', confirmLabel: 'Hủy QR VNPay', tone: 'warning' })) return;
    setPendingCancel(true);
    try {
      await request(`/api/payments/vnpay/${encodeURIComponent(payment.id)}/cancel`, { method: 'POST', body: {} });
      handle.stop?.();
      ref.current?.close();
      await onCancelled?.();
    } catch (error) {
      setStatus(`Không hủy được QR: ${error.message}`);
      setPendingCancel(false);
    }
  }
  return (
    <ModalDialog dialogRef={ref} className="vnpay-payment" aria-labelledby="vnpay-payment-title" onClose={() => { handle.stop?.(); dispose(); }}>
      <button type="button" className="vnpay-close" aria-label="Đóng" onClick={() => ref.current?.close()}>×</button>
      <span className="vnpay-badge">DUSKO · THANH TOÁN</span>
      <h2 id="vnpay-payment-title">Thanh toán qua VNPay</h2>
      <p className="vnpay-caption">Số tiền cần thanh toán</p>
      <strong className="vnpay-amount">{new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(payment.amount)}</strong>
      <img width="300" height="300" alt="Mã QR mở trang thanh toán VNPay" src={payment.qrDataUrl} />
      <a target="_blank" rel="noopener noreferrer" href={href}>Mở trang thanh toán ↗</a>
      <p className="vnpay-expiry">{`Hết hạn lúc ${new Date(payment.expiresAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`}</p>
      <p className="vnpay-status" role="status">{status}</p>
      {!settled ? <button type="button" className="vnpay-cancel" data-vnpay-cancel="" disabled={pendingCancel} onClick={cancelQr}>{pendingCancel ? 'Đang hủy…' : 'Hủy QR để đổi cách thanh toán'}</button> : null}
      <small>Đóng cửa sổ chỉ tạm ẩn mã QR. Nếu khách đổi sang tiền mặt hoặc thẻ, bấm Hủy QR ở trên.</small>
    </ModalDialog>
  );
}

/** Returns a function that stops polling and closes the modal. */
export function showVnpayPayment(payment, request, onPaid = () => {}, onCancelled = () => {}) {
  const url = new URL(payment.paymentUrl);
  if (url.origin !== 'https://sandbox.vnpayment.vn' || url.pathname !== '/paymentv2/vpcpay.html') throw Error('Không mở được trang thanh toán VNPay');
  if (!String(payment.qrDataUrl).startsWith('data:image/png;base64,')) throw Error('Ảnh QR không hợp lệ');
  const handle = {};
  const dispose = openDialog(close => <VnpayPayment dispose={close} payment={payment} href={url.href} request={request} onPaid={onPaid} onCancelled={onCancelled} handle={handle} />);
  return () => { handle.stop?.(); const dialog = handle.dialog?.(); if (dialog?.open) dialog.close(); else dispose(); };
}

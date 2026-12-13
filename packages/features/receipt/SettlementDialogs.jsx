// After payment: give money back for a bill, or fix the money lines entered by mistake.
// Both need a manager; a cashier names one and the manager types their PIN here.
import '../service/service-styles.js';
import { useState } from 'react';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { AdjustDialog, ApprovalFields, approvalBody, approvalReady, NO_APPROVAL, PaymentLines } from '../service/AdjustDialogs.jsx';
import { paymentBody, paymentState } from '../service/service-adjust.js';

const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value || 0);
const METHODS = [['CASH', 'Tiền mặt'], ['POS_CARD', 'Thẻ'], ['QR_BANKING', 'Chuyển khoản / VNPay']];

/** The payment a receipt was printed for, when it can still be changed. */
export function receiptSettlement(receipt) {
  const bill = receipt?.snapshot || {};
  const id = bill.settlementId || (receipt?.targetKey?.startsWith('settlement:') ? receipt.targetKey.slice(11) : null);
  if (!id || bill.refundedAt || bill.kind === 'WRITE_OFF') return null;
  const payments = Array.isArray(bill.payments) ? bill.payments : [];
  return { id, total: bill.total, code: bill.code, payments, fixable: payments.length > 0 && !payments.some(line => line.method === 'QR_BANKING') };
}

function RefundDialog({ dispose, request, branchId, manager, settlement, onDone }) {
  const largest = [...settlement.payments].sort((a, b) => b.amount - a.amount)[0]?.method || 'CASH';
  const [reason, setReason] = useState(''), [method, setMethod] = useState(largest), [approval, setApproval] = useState(NO_APPROVAL);
  return (
    <AdjustDialog dispose={dispose} tone="danger" title={`Hoàn tiền · ${settlement.code}`} detailsFirst confirmLabel={`Hoàn ${money(settlement.total)}`}
      details={[['Số tiền hoàn', money(settlement.total)]]}
      ready={reason.trim().length >= 2 && (manager || approvalReady(approval))}
      submit={async () => { await request(`/api/staff/settlements/${settlement.id}/refund`, { method: 'POST', body: { branchId, reason: reason.trim(), refundMethod: method, ...(manager ? {} : { approval: approvalBody(approval) }) } }); onDone?.(`Đã hoàn ${money(settlement.total)}.`); }}>
      <label className="sw-adjust-field">Hoàn bằng<select data-refund="method" value={method} onChange={event => setMethod(event.target.value)}>{METHODS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="sw-adjust-field">Lý do<input data-refund="reason" maxLength={200} value={reason} onChange={event => setReason(event.target.value)} /></label>
      {manager ? null : <ApprovalFields request={request} branchId={branchId} value={approval} onChange={setApproval} />}
    </AdjustDialog>
  );
}

function FixPaymentsDialog({ dispose, request, branchId, manager, settlement, onDone }) {
  const [lines, setLines] = useState(() => settlement.payments.map(line => ({ method: line.method, amount: line.amount, tendered: line.tendered ?? '' })));
  const [reason, setReason] = useState(''), [approval, setApproval] = useState(NO_APPROVAL);
  return (
    <AdjustDialog dispose={dispose} title={`Sửa phương thức · ${settlement.code}`} detailsFirst confirmLabel="Lưu"
      details={[['Tổng đã thu', money(settlement.total)]]}
      ready={paymentState(lines, settlement.total).valid && reason.trim().length >= 2 && (manager || approvalReady(approval))}
      submit={async () => { await request(`/api/staff/settlements/${settlement.id}/payments`, { method: 'POST', body: { branchId, payments: paymentBody(lines), reason: reason.trim(), ...(manager ? {} : { approval: approvalBody(approval) }) } }); onDone?.('Đã sửa phương thức thanh toán.'); }}>
      <PaymentLines due={settlement.total} lines={lines} onChange={setLines} />
      <label className="sw-adjust-field">Lý do<input data-refund="reason" maxLength={200} value={reason} onChange={event => setReason(event.target.value)} /></label>
      {manager ? null : <ApprovalFields request={request} branchId={branchId} value={approval} onChange={setApproval} />}
    </AdjustDialog>
  );
}

export const openRefund = props => openDialog(dispose => <RefundDialog dispose={dispose} {...props} />);
export const openFixPayments = props => openDialog(dispose => <FixPaymentsDialog dispose={dispose} {...props} />);

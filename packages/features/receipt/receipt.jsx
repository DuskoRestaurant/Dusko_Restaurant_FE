// Receipt modal (React; same markup and receipt.css as before). The receipt itself is the printable
// document from receipt-format.js, drawn in a shadow root so the app's header/table styles never
// reach it, and printed from a hidden frame.
import { receiptMarkup, receiptPrintStyle } from '@dusko/core/receipt-format.js';
import { createSingleFlight } from '@dusko/core/single-flight.js';
import './receipt.css';
import { useLayoutEffect, useRef } from 'react';
import { ModalDialog, openDialog } from '@dusko/ui/react/dialog.jsx';

const previewStyle = ':host{display:block;min-width:0;color:#111;font-family:Arial,sans-serif}.receipt-paper{width:100%;max-width:380px;padding:16px;background:#fff;font-size:12px;overflow-wrap:anywhere}.receipt-paper table{table-layout:fixed;font-size:11px}.receipt-paper th:first-child,.receipt-paper td:first-child{width:36%}.receipt-paper th:nth-child(2){width:10%}.receipt-paper th:nth-child(3),.receipt-paper th:nth-child(4){width:27%}.receipt-paper td{overflow-wrap:anywhere}.receipt-totals b{text-align:right}';

function printReceipt(receipt) {
  const frame = document.createElement('iframe');
  frame.title = 'In hóa đơn';
  frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10000px;border:0';
  frame.onload = () => { frame.contentWindow.onafterprint = () => frame.remove(); frame.contentWindow.focus(); frame.contentWindow.print(); };
  frame.srcdoc = `<!doctype html><html lang="vi"><meta charset="utf-8"><title>${String(receipt.snapshot.code).replace(/[^A-Za-z0-9-]/g, '')}</title><style>${receiptPrintStyle}</style>${receiptMarkup(receipt)}</html>`;
  document.body.append(frame);
}

function ReceiptPreview({ receipt }) {
  const host = useRef(null);
  useLayoutEffect(() => {
    const root = host.current.shadowRoot || host.current.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${receiptPrintStyle}${previewStyle}</style>${receiptMarkup(receipt)}`;
  }, [receipt]);
  return <div className="receipt-preview" ref={host} />;
}

function ReceiptDialog({ dispose, receipt, handle, actions = [] }) {
  const ref = useRef(null);
  handle.dialog = () => ref.current;
  const preBill = receipt.snapshot?.kind === 'PREBILL';
  return (
    <ModalDialog dialogRef={ref} className="receipt-dialog" aria-label={preBill ? 'Phiếu tạm tính' : 'Hóa đơn thanh toán'} onClose={dispose}>
      <div className="receipt-actions"><button type="button" data-print="" onClick={() => printReceipt(receipt)}>{preBill ? 'In phiếu' : 'In hóa đơn'}</button>{actions.map(action => <button key={action.id} type="button" data-receipt-action={action.id} onClick={() => { ref.current?.close(); action.run(); }}>{action.label}</button>)}<button type="button" data-close="" onClick={() => ref.current?.close()}>Đóng</button></div>
      <ReceiptPreview receipt={receipt} />
    </ModalDialog>
  );
}

/** Returns a function that closes the modal. */
export function showReceipt(receipt, actions = []) {
  const handle = {};
  openDialog(dispose => <ReceiptDialog dispose={dispose} receipt={receipt} handle={handle} actions={actions} />);
  return () => handle.dialog?.()?.close();
}

// One in-flight receipt request at a time. `openReceipt` issues a mutating
// POST, and a double click would create two receipts for one paid order.
const openReceiptOnce = createSingleFlight();

export function openReceipt(request, kind, id) {
  return openReceiptOnce(`${kind}:${id}`, async () => {
    try { const receipt = await request(`/api/receipts/${kind}/${encodeURIComponent(id)}`, { method: 'POST', body: {} }); showReceipt(receipt); return receipt; }
    catch (error) { showReceiptError(request, kind, id, error); return null; }
  });
}

function ReceiptError({ dispose, message, retry }) {
  const ref = useRef(null);
  return (
    <ModalDialog dialogRef={ref} className="receipt-history" onClose={dispose}>
      <p>{`Chưa tạo được hóa đơn: ${message}. Giao dịch đã thanh toán không bị thay đổi.`}</p>
      <button type="button" onClick={() => { ref.current?.close(); retry(); }}>Thử lại</button>
      <button type="button" onClick={() => ref.current?.close()}>Đóng</button>
    </ModalDialog>
  );
}
function showReceiptError(request, kind, id, error) {
  openDialog(dispose => <ReceiptError dispose={dispose} message={error.message} retry={() => openReceipt(request, kind, id)} />);
}

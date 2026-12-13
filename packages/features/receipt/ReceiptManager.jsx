// Issued receipts of one branch: search, date range, server pages of 20, open a receipt.
// Same markup as the previous mountReceiptManager() (receipt-manager.css applies unchanged).
import './receipt.css';
import './receipt-manager.css';
import { useEffect, useRef, useState } from 'react';
import { Icon, Pager, SearchField, DateRangeField, ClearFiltersButton } from '@dusko/ui/react/components.jsx';
import { showReceipt } from './receipt.jsx';
import { openFixPayments, openRefund, receiptSettlement } from './SettlementDialogs.jsx';

const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value || 0);
const date = value => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'short' });
const EMPTY = { q: '', from: '', to: '' };

export function ReceiptManager({ request, branchId, branchName = '', canAdjust = false, manager = false, onNotice }) {
  const [filters, setFilters] = useState(EMPTY);
  const [form, setForm] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState({ loading: true, status: 'Đang tải hóa đơn…', items: [], total: 0, pageSize: 20, pages: 1 });
  const [dateError, setDateError] = useState(false);
  const closeReceipt = useRef(null);

  useEffect(() => {
    let current = true;
    setResult(r => ({ ...r, loading: true, status: 'Đang tải hóa đơn…', items: [] }));
    (async () => {
      try {
        const params = new URLSearchParams({ branchId: String(branchId), page: String(page), ...filters });
        const data = await request(`/api/receipts/history?${params}`);
        if (!current) return;
        const pages = Math.max(1, Math.ceil(data.total / data.pageSize));
        if (page > pages) { setPage(pages); return; }
        setResult({ loading: false, items: data.items, total: data.total, pageSize: data.pageSize, pages, status: `${data.total} hóa đơn${filters.q || filters.from || filters.to ? ' phù hợp bộ lọc' : ''} · ${branchName || `Chi nhánh ${branchId}`}` });
      } catch (error) {
        if (current) setResult(r => ({ ...r, loading: false, failed: true, status: `Không tải được hóa đơn: ${error.message}. Nhấn Làm mới để thử lại.` }));
      }
    })();
    return () => { current = false; };
  }, [request, branchId, page, filters, reload]);
  useEffect(() => () => closeReceipt.current?.(), []);

  const invalid = values => Boolean(values.from && values.to && values.from > values.to);
  const edit = event => { const next = { ...form, [event.target.name]: event.target.value }; setForm(next); if (dateError) setDateError(invalid(next)); };
  // Filters apply by themselves: the search after typing pauses, the dates when the range is applied.
  function apply(next) {
    setForm(next);
    const bad = invalid(next); setDateError(bad); if (bad) return;
    setFilters({ q: next.q.trim(), from: next.from.trim(), to: next.to.trim() }); setPage(1);
  }
  function reset() { setForm(EMPTY); setDateError(false); setFilters(EMPTY); setPage(1); setReload(n => n + 1); }

  // Paid bills can be refunded or have their money lines fixed; the list reloads afterwards.
  function actionsFor(receipt) {
    const settlement = canAdjust ? receiptSettlement(receipt) : null;
    if (!settlement) return [];
    const done = message => { onNotice?.(message); setReload(n => n + 1); };
    const props = { request, branchId, manager, settlement, onDone: done };
    return [...(settlement.fixable ? [{ id: 'fix', label: 'Sửa phương thức', run: () => openFixPayments(props) }] : []), { id: 'refund', label: 'Hoàn tiền', run: () => openRefund(props) }];
  }
  const { loading, items, total, pageSize, pages, failed } = result;
  return (
    <div className="rm-manager">
      <div className="rm-heading"><div><h2>Quản lý hóa đơn</h2></div><button type="button" data-rm-refresh="" onClick={() => setReload(n => n + 1)}><Icon name="refresh" />Làm mới</button></div>
      <form className="rm-filters" onSubmit={event => event.preventDefault()}>
        <SearchField className="rm-search" label="Tìm hóa đơn" placeholder="Tìm theo mã hóa đơn, tên bàn" name="q" maxLength={100} value={form.q} onChange={q => apply({ ...form, q })} />
        <DateRangeField label="Khoảng ngày hóa đơn" value={{ from: form.from, to: form.to }} onChange={range => apply({ ...form, ...range })} />
        <p id="receipt-date-error" className="rm-date-error" role="alert" hidden={!dateError}>{dateError ? 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc.' : ''}</p>
        <ClearFiltersButton data-rm-reset="" disabled={!Object.values(form).some(Boolean) && !Object.values(filters).some(Boolean)} onClick={reset} />
      </form>
      <p data-rm-status="" role="status">{result.status}</p>
      <div data-rm-results="" aria-busy={loading ? 'true' : undefined}>
        {loading || failed ? null : items.length ? (
          <div className="rm-list"><div className="rm-table-head" aria-hidden="true"><span>Hóa đơn / thời gian</span><span>Bàn</span><span>Thu ngân</span><span>Tổng tiền</span><span>Chi tiết</span></div>
            {items.map((receipt, index) => { const bill = receipt.snapshot; return (
              <button key={receipt.id ?? index} type="button" className="rm-row" data-rm-open={index} onClick={() => { closeReceipt.current?.(); closeReceipt.current = showReceipt(items[index], actionsFor(items[index])); }}>
                <span className="rm-reference"><strong>{bill.code}</strong><small>{date(bill.issuedAt)}</small></span><span className="rm-table">{bill.tableName}</span><span className="rm-staff">{bill.staffName || bill.cashier}</span><span className="rm-amount"><strong>{money(bill.total)}</strong>{bill.refundedAt ? <small data-rm-refunded="">Đã hoàn tiền</small> : null}</span><span className="rm-open">Xem chi tiết</span>
              </button>
            ); })}
          </div>
        ) : <div className="rm-empty"><h3>Không có hóa đơn</h3><p>Chưa phát hành hóa đơn hoặc không có kết quả phù hợp. Hãy thử đổi bộ lọc.</p></div>}
      </div>
      {/* The server fixes the page size (20): numbered pages from the total, no rows-per-page selector. */}
      <Pager className="rm-pagination mod-pager" data-rm-pager="" hidden={failed || !total} page={page} pages={pages} total={total} size={pageSize} sizes={null} unit="hóa đơn" pageAttr="data-rm-goto" disabled={loading} onPage={setPage} />
    </div>
  );
}

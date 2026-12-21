// Kho of the selected branch: metric cards, then tabs Tồn kho / Gợi ý nhập / Lịch sử in the shared filter row and table.
// Reserved stock is a column of the stock table. Stock changes stay engine actions.
import { useEffect, useState } from 'react';
import { dateTime } from '@dusko/core/api.js';
import { Icon, MetricCard, MetricGrid, RowMenu, SearchField, StatusBadge, Tabs, FilterSelect, ClearFiltersButton, DateField } from '@dusko/ui/react/components.jsx';
import { Btn, Empty, PageTitle, PagedTable } from './kit.jsx';

const number = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(Number(value) || 0);
const OPERATION = { ADJUST_STOCK: 'Cập nhật sau khi đếm', RECEIVE_STOCK: 'Nhập hàng', SALE_STOCK: 'Trừ khi bếp nấu', WASTE_STOCK: 'Hao hủy (hủy món đã nấu)', RESTORE_STOCK: 'Trả lại kho' };
const STOCK = { short: ['Thiếu hàng', 'danger'], low: ['Cần bổ sung', 'warning'], ok: ['Đủ hàng', 'success'] };
const stockState = i => Number(i.shortage) > 0 ? 'short' : Number(i.availableStock ?? i.currentStock) <= Number(i.minStock) ? 'low' : 'ok';
const pct2 = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(Number(value) || 0);
const searchText = value => String(value || '').toLocaleLowerCase('vi');

function historyEntry(log, items) {
  let d = {};
  try { d = JSON.parse(log.details || '{}'); } catch { /* keep the row without details */ }
  const i = items.find(item => item.id === log.entityId), unit = i?.unit || '';
  const change = log.action === 'ADJUST_STOCK' ? `${number(d.before)} → ${number(d.after)} ${unit}` : log.action === 'RECEIVE_STOCK' ? `+${number(d.quantity)} ${unit}` : `${Number(d.quantity) >= 0 ? '+' : '−'}${number(Math.abs(Number(d.quantity) || 0))} ${unit}`;
  return { log, name: i?.name || `Nguyên liệu #${log.entityId}`, change, note: d.reason || d.reference || '—' };
}

function StockTab({ items, admin, manager }) {
  const [search, setSearch] = useState(''), [filter, setFilter] = useState('all');
  const query = searchText(search.trim());
  const rows = items.map(i => {
    const state = stockState(i), [label, tone] = STOCK[state];
    const match = searchText(i.name).includes(query) && (filter === 'all' || (filter === 'low' ? state !== 'ok' : filter === 'reserved' ? Number(i.committedStock) > 0 : state === filter));
    return {
      key: i.id, filtered: !match,
      props: { 'data-inventory-row': '', 'data-name': searchText(i.name), 'data-low': String(state !== 'ok') },
      cellClass: [, 'mod-desktop-only ui-numeric', 'mod-desktop-only ui-numeric', 'mod-desktop-only ui-numeric', 'mod-desktop-only ui-numeric', 'mod-desktop-only', , 'mod-actions-cell'],
      cells: [
        <><strong>{i.name}</strong><span className="mod-mobile-only">{`Còn dùng ${number(i.availableStock ?? i.currentStock)} ${i.unit} · nhắc ở ${number(i.minStock)} ${i.unit}`}</span></>,
        `${number(i.currentStock)} ${i.unit}`,
        Number(i.committedStock) > 0 ? `${number(i.committedStock)} ${i.unit}` : '—',
        <>{`${number(i.availableStock ?? i.currentStock)} ${i.unit}`}{Number(i.shortage) > 0 ? <small className="cell-sub inventory-short">{`Thiếu ${number(i.shortage)} ${i.unit}`}</small> : null}</>,
        `${number(i.minStock)} ${i.unit}`,
        <details><summary>{`${i.recipes?.length || 0} món`}</summary>{(i.recipes || []).map(r => <div key={r.product.id} className="inventory-recipe-link"><Btn plain kind="text" action="inventory-recipe" data-id={r.product.id} label={r.product.name} /><small>{`${number(r.quantity)} ${i.unit}/suất`}</small></div>)}</details>,
        i.isActive === false ? <StatusBadge tone="neutral">Ngừng dùng</StatusBadge> : <StatusBadge tone={tone}>{label}</StatusBadge>,
        manager ? <RowMenu label={`Thao tác cho ${i.name}`} items={[
          { action: 'receive-stock', label: 'Nhập hàng', icon: 'download', props: { 'data-id': i.id } },
          { action: 'adjust-stock', label: 'Đếm kho', icon: 'box', props: { 'data-id': i.id } },
          { action: 'edit-ingredient', label: admin ? 'Sửa thông tin' : 'Sửa mức tồn', icon: 'edit', props: { 'data-id': i.id } },
          ...(admin ? [{ action: 'ingredient-toggle', label: i.isActive === false ? 'Dùng lại' : 'Ngừng dùng', icon: 'power', danger: i.isActive !== false, props: { 'data-id': i.id } }] : []),
        ]} /> : null,
      ],
    };
  });
  const visible = rows.filter(row => !row.filtered).length;
  return <>
    <div className="mod-filters filter-row">
      <SearchField id="inventory-search" placeholder="Tìm theo tên nguyên liệu" label="Tìm nguyên liệu" value={search} onChange={setSearch} />
      <FilterSelect label="Tình trạng" id="inventory-filter" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Tất cả nguyên liệu</option><option value="low">Cần bổ sung</option><option value="short">Thiếu hàng</option><option value="reserved">Đang giữ cho đơn</option></FilterSelect>
      <ClearFiltersButton className="mod-clear" id="inventory-clear" disabled={!search.trim() && filter === 'all'} onClick={() => { setSearch(''); setFilter('all'); }} />
      {admin ? <Btn label="Thêm nguyên liệu" action="new-ingredient" className="btn primary filter-row-end" /> : null}
    </div>
    {items.length ? <>
      <PagedTable compact headers={['Nguyên liệu', 'Tồn kho', 'Đang giữ cho món', 'Còn dùng được', 'Mức nhắc', 'Món dùng', 'Tình trạng', 'Thao tác']} rows={rows} resetKey={`${query}|${filter}`} />
      <p id="inventory-no-results" className="inventory-no-results" hidden={visible > 0}>Không có nguyên liệu phù hợp.</p>
    </> : <Empty title="Chưa có nguyên liệu" detail="Thêm nguyên liệu rồi dùng Nhập hàng để ghi số lượng nhận được." />}
  </>;
}

/**
 * Restock suggestion of the branch shown: average daily use from the last 14 days of paid
 * sales converted through the recipes, compared with available stock and safety stock.
 * R = max(0, daily use × T + safety stock − available). Read only: stock rises when a receipt is recorded.
 */
function RestockTab({ engine, manager }) {
  const branch = engine.state.branch;
  const [days, setDays] = useState(7), [windowDays, setWindowDays] = useState(14), [asOf, setAsOf] = useState(''), [data, setData] = useState(null), [error, setError] = useState('');
  useEffect(() => {
    let live = true; setError('');
    const params = new URLSearchParams({ branchId: String(branch), days: String(days), windowDays: String(windowDays), ...(asOf ? { asOf } : {}) });
    engine.api(`/api/inventory/restock-suggestions?${params}`).then(result => { if (live) setData(result); }, failure => { if (live) { setData(null); setError(failure.message); } });
    return () => { live = false; };
  }, [branch, days, windowDays, asOf]);
  const items = data?.items || [];
  const whole = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(Number(value) || 0);
  const fmtDay = value => value ? String(value).split('-').reverse().join('/') : '';
  const rows = items.map(r => ({
    key: r.ingredientId, cellClass: [, 'mod-desktop-only ui-numeric', 'mod-desktop-only ui-numeric', 'mod-desktop-only ui-numeric', 'ui-numeric', 'mod-desktop-only', 'mod-actions-cell'],
    cells: [
      <><strong>{r.name}</strong><span className="mod-mobile-only">{`Dùng ${whole(r.dailyUse)} ${r.unit}/ngày · còn ${whole(r.availableStock)} ${r.unit}`}</span></>,
      `${whole(r.dailyUse)} ${r.unit}`, `${whole(r.availableStock)} ${r.unit}`, `${whole(r.safetyStock)} ${r.unit}`,
      <strong>{`${whole(r.suggestedQuantity)} ${r.unit}`}</strong>,
      r.daysOfCover === null ? 'Chưa bán trong kỳ' : r.daysOfCover < days ? <StatusBadge tone="warning">{`Đủ ${whole(r.daysOfCover)} ngày`}</StatusBadge> : `Đủ ${whole(r.daysOfCover)} ngày`,
      manager ? <Btn label="Nhập" action="receive-stock" kind="small" data-id={r.ingredientId} data-suggested={r.suggestedQuantity} /> : null,
    ],
  }));
  const noSales = data && Number(data.soldPortions) === 0;
  return <>
    <div className="mod-filters filter-row">
      <FilterSelect label="Số ngày cần dự trữ" id="restock-days" value={days} onChange={event => setDays(Number(event.target.value))}>{[3, 5, 7, 10, 14, 21, 30].map(n => <option key={n} value={n}>{`${n} ngày`}</option>)}</FilterSelect>
      <FilterSelect label="Dữ liệu bán tham chiếu" id="restock-window" value={windowDays} onChange={event => setWindowDays(Number(event.target.value))}>{[7, 14, 30, 60, 90].map(n => <option key={n} value={n}>{`${n} ngày`}</option>)}</FilterSelect>
      <ClearFiltersButton className="mod-clear" disabled={!asOf} onClick={() => setAsOf('')} />
      {noSales && data.latestPaidDate && asOf !== data.latestPaidDate ? (
        <button type="button" className="btn secondary filter-row-end" data-restock-latest="" onClick={() => setAsOf(data.latestPaidDate)}>
          {`Tính đến ngày có đơn gần nhất (${fmtDay(data.latestPaidDate)})`}
        </button>
      ) : null}
    </div>
    {data ? <p className="mod-sub inventory-cover-note">{`Dựa trên ${whole(data.soldPortions)} suất đã bán từ ${dateTime(data.from)} đến ${dateTime(data.to)}.`}</p> : null}
    {error ? <Empty title="Chưa tải được gợi ý nhập" detail={error} />
      : rows.length ? <PagedTable compact headers={['Nguyên liệu', 'Tiêu thụ/ngày', 'Còn dùng được', 'Tồn an toàn', 'Gợi ý nhập', 'Đủ dùng', 'Thao tác']} rows={rows} resetKey={`${branch}|${days}|${windowDays}|${asOf}`} />
      : noSales ? <Empty title="Chưa có dữ liệu bán trong kỳ này" detail={data.latestPaidDate ? `Đơn đã thanh toán gần nhất là ngày ${fmtDay(data.latestPaidDate)}.` : 'Chi nhánh chưa có đơn đã thanh toán.'} />
      : <Empty title={data ? 'Chưa cần nhập thêm' : 'Đang tính gợi ý…'} detail={data ? `Tồn kho đủ cho ${days} ngày tới và không dưới mức an toàn.` : ''} />}
  </>;
}

/** Saved MRP plans created from AI demand forecasts: view, approve, and receive against the approved plan. */
function PlanTab({ engine, manager }) {
  const { state } = engine, branch = state.branch;
  const [targetDate, setTargetDate] = useState(state.date || new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [rowsData, setRowsData] = useState(null), [error, setError] = useState(''), [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true; setError('');
    engine.api(`/api/inventory/plan?branchId=${branch}&targetDate=${encodeURIComponent(targetDate)}`)
      .then(list => {
        if (!live) return;
        const arr = Array.isArray(list) ? list : [];
        state.data.plan = arr;
        setRowsData(arr);
      }, failure => { if (live) { setRowsData([]); setError(failure.message); } });
    return () => { live = false; };
  }, [branch, targetDate, reload]); // eslint-disable-line react-hooks/exhaustive-deps
  const approve = async id => {
    try {
      await engine.api(`/api/inventory/plan/${id}/approve`, { method: 'POST' });
      engine.toast('Đã duyệt kế hoạch nguyên liệu.');
      setReload(n => n + 1);
    } catch (failure) { engine.toast(failure.message, true); }
  };
  const rows = (rowsData || []).map(p => {
    const unit = p.ingredient?.unit || '';
    const remaining = Math.max(0, Number(((p.suggestedOrderQty || 0) - (p.receivedQuantity || 0)).toFixed(3)));
    return {
      key: p.id, cellClass: [, 'mod-desktop-only ui-numeric', 'mod-desktop-only ui-numeric', 'mod-desktop-only ui-numeric', 'ui-numeric', 'mod-desktop-only ui-numeric', , 'mod-actions-cell'],
      cells: [
        <strong>{p.ingredient?.name || `Nguyên liệu #${p.ingredientId}`}</strong>,
        `${number(p.grossDemand)} ${unit}`,
        `${number(p.currentStock)} ${unit}`,
        `${number(p.safetyStock)} ${unit}`,
        <strong>{`${number(p.suggestedOrderQty)} ${unit}`}</strong>,
        `${number(p.receivedQuantity || 0)} ${unit}`,
        p.approvedByUser ? <StatusBadge tone="success">Đã duyệt</StatusBadge> : <StatusBadge tone="warning">Chờ duyệt</StatusBadge>,
        manager ? (!p.approvedByUser
          ? <button type="button" className="btn secondary" data-plan-approve={p.id} onClick={() => approve(p.id)}>Duyệt</button>
          : remaining > 0 ? <Btn label="Nhập" action="receive-stock" kind="small" data-id={p.ingredientId} data-plan={p.id} data-suggested={remaining} /> : null) : null,
      ],
    };
  });
  return <>
    <div className="mod-filters filter-row">
      <div className="ui-filter-group">
        <span className="ui-filter-label">Ngày kế hoạch</span>
        <DateField id="plan-date" label="Ngày kế hoạch" value={targetDate} onChange={next => next && setTargetDate(next)} required />
      </div>
      <Btn label="Lập dự trù MRP" action="plan" className="btn primary filter-row-end" />
    </div>
    {error ? <Empty title="Chưa tải được dự trù MRP" detail={error} />
      : rowsData === null ? <p role="status">Đang tải kế hoạch…</p>
      : rows.length ? <PagedTable compact headers={['Nguyên liệu', 'Cần cho món', 'Tồn khả dụng', 'Tồn an toàn', 'Gợi ý mua', 'Đã nhận', 'Trạng thái', 'Thao tác']} rows={rows} resetKey={`${branch}|${targetDate}`} />
      : <Empty title="Chưa có dự trù MRP cho ngày này" detail="Cần chạy dự báo nhu cầu món tại mục Dự báo AI cho đúng ngày này rồi mới bấm Lập dự trù MRP.">
          <Btn label="Mở Dự báo AI" action="goto-forecast" kind="secondary" />
        </Empty>}
  </>;
}

/**
 * Stock count (kiểm kê) of the branch: for each ingredient the system stock, what moved since the
 * previous count (received, used by the kitchen, waste), the counted quantity typed by staff and
 * the difference. A difference past the branch threshold needs a reason; saved counts are listed
 * with their lines so each variance can be traced.
 */
function CountTab({ engine, manager }) {
  const branch = engine.state.branch;
  const [sheet, setSheet] = useState(null), [counts, setCounts] = useState([]), [detail, setDetail] = useState(null);
  const [values, setValues] = useState({}), [reasons, setReasons] = useState({}), [note, setNote] = useState('');
  const [error, setError] = useState(''), [saving, setSaving] = useState(false), [query, setQuery] = useState('');
  const load = () => Promise.all([engine.api(`/api/inventory/counts/sheet?branchId=${branch}`), engine.api(`/api/inventory/counts?branchId=${branch}`)]).then(([s, c]) => { setSheet(s); setCounts(c); }, failure => setError(failure.message));
  useEffect(() => { load(); }, [branch]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!sheet) return error ? <Empty title="Chưa tải được phiếu kiểm kê" detail={error} /> : <p role="status">Đang tải phiếu kiểm kê…</p>;
  const threshold = sheet.thresholdPercent;
  const lineOf = item => {
    const raw = values[item.ingredientId];
    if (raw === undefined || raw === '') return null;
    const counted = Number(raw), difference = Number((counted - item.expected).toFixed(3));
    const pct = Math.abs(difference) / Math.max(item.expected, item.used, 1) * 100;
    return { counted, difference, pct, flagged: pct > threshold };
  };
  const typed = sheet.items.filter(item => lineOf(item));
  const missingReason = typed.filter(item => lineOf(item).flagged && (reasons[item.ingredientId] || '').trim().length < 3);
  async function save() {
    setError(''); setSaving(true);
    try {
      const result = await engine.api('/api/inventory/counts', { method: 'POST', body: { branchId: branch, note: note.trim(), lines: typed.map(item => ({ ingredientId: item.ingredientId, counted: Number(values[item.ingredientId]), reason: (reasons[item.ingredientId] || '').trim() })) } });
      engine.toast(`Đã lưu phiếu kiểm kê #${result.countId}${result.flagged ? `, ${result.flagged} dòng chênh lệch lớn` : ''}.`);
      setValues({}); setReasons({}); setNote(''); await load();
    } catch (failure) { setError(failure.message); } finally { setSaving(false); }
  }
  const q = searchText(query.trim());
  const rows = sheet.items.map(item => {
    const line = lineOf(item);
    return {
      key: item.ingredientId, filtered: !searchText(item.name).includes(q), cellClass: [, 'ui-numeric', 'mod-desktop-only ui-numeric', 'mod-desktop-only ui-numeric', , 'ui-numeric', ],
      cells: [
        <><strong>{item.name}</strong><span className="mod-sub">{item.previousCountAt ? `Kiểm lần trước ${dateTime(item.previousCountAt)}` : 'Chưa kiểm lần nào'}</span></>,
        `${number(item.expected)} ${item.unit}`,
        `+${number(item.received)} / −${number(item.used)}`,
        item.wasted ? `${number(item.wasted)} ${item.unit}` : '—',
        <input type="number" min="0" step="any" aria-label={`Số đếm ${item.name}`} data-count={item.ingredientId} disabled={!manager} value={values[item.ingredientId] ?? ''} onChange={e => setValues(v => ({ ...v, [item.ingredientId]: e.target.value }))} placeholder="Số đếm" />,
        line ? <span className={line.flagged ? 'count-diff is-flagged' : 'count-diff'}>{`${line.difference > 0 ? '+' : ''}${number(line.difference)} ${item.unit} (${pct2(line.pct)}%)`}</span> : '—',
        line?.flagged ? <input aria-label={`Lý do chênh lệch ${item.name}`} data-count-reason={item.ingredientId} value={reasons[item.ingredientId] ?? ''} onChange={e => setReasons(r => ({ ...r, [item.ingredientId]: e.target.value }))} placeholder="Lý do (bắt buộc)" /> : null,
      ],
    };
  });
  return <>
    <div className="mod-filters filter-row">
      <SearchField id="count-search" placeholder="Tìm nguyên liệu" label="Tìm nguyên liệu" value={query} onChange={setQuery} />
      <p className="mod-sub">{`Tồn hệ thống = tồn sau lần kiểm trước + nhập − bếp dùng. Chênh lệch trên ${threshold}% cần ghi lý do (chỉnh ngưỡng ở Cấu hình chi nhánh).`}</p>
    </div>
    <PagedTable compact headers={['Nguyên liệu', 'Tồn hệ thống', 'Nhập / bếp dùng từ lần kiểm trước', 'Trong đó hao hủy', 'Số đếm thực tế', 'Chênh lệch', 'Lý do']} rows={rows} resetKey={q} />
    {manager ? <div className="count-save">
      <input aria-label="Ghi chú phiếu kiểm kê" placeholder="Ghi chú phiếu (ca, người đếm…)" value={note} onChange={e => setNote(e.target.value)} />
      <Btn label={saving ? 'Đang lưu…' : `Lưu phiếu kiểm kê (${typed.length} dòng)`} action="count-save" disabled={saving || !typed.length || missingReason.length > 0} onClick={save} />
      {missingReason.length ? <small className="count-diff is-flagged">{`Cần lý do cho: ${missingReason.map(i => i.name).join(', ')}`}</small> : null}
    </div> : null}
    {error ? <p className="ui-alert ui-alert--danger" role="alert">{error}</p> : null}
    <h3 className="count-history-title">Các phiếu đã lưu</h3>
    {counts.length ? <ul className="count-history">{counts.map(c => <li key={c.id}><button type="button" className="mod-code" data-count-open={c.id} onClick={() => engine.api(`/api/inventory/counts/${c.id}?branchId=${branch}`).then(setDetail)}>{`Phiếu #${c.id}`}</button><span>{`${dateTime(c.createdAt)} · ${c.countedBy} · ${c.lines} dòng · ${c.differences} dòng lệch`}</span>{c.flagged ? <StatusBadge tone="warning">{`${c.flagged} cảnh báo`}</StatusBadge> : <StatusBadge tone="success">Không cảnh báo</StatusBadge>}</li>)}</ul> : <p className="mod-sub">Chưa có phiếu kiểm kê.</p>}
    {detail ? <section className="panel count-detail" data-count-detail={detail.id}><h3>{`Phiếu #${detail.id} · ${dateTime(detail.createdAt)} · ${detail.countedBy}`}{detail.note ? ` · ${detail.note}` : ''}</h3>
      <ul>{detail.lines.map(l => <li key={l.id}><strong>{l.ingredient.name}</strong>{` hệ thống ${number(l.expected)} → đếm ${number(l.counted)} ${l.ingredient.unit} (${l.difference > 0 ? '+' : ''}${number(l.difference)}${l.variancePct !== null ? `, ${number(l.variancePct)}%` : ''}); nhập ${number(l.received)}, bếp dùng ${number(l.used)}, hao hủy ${number(l.wasted)}`}{l.reason ? ` · Lý do: ${l.reason}` : ''}{l.flagged ? <>{" "}<StatusBadge tone="warning">Vượt ngưỡng</StatusBadge></> : null}</li>)}</ul>
    </section> : null}
  </>;
}

function HistoryTab({ entries }) {
  const [search, setSearch] = useState(''), [operation, setOperation] = useState('');
  const query = searchText(search.trim());
  const rows = entries.map(({ log, name, change, note }) => ({
    key: log.id ?? `${log.createdAt}-${log.entityId}`, filtered: !(searchText(`${name} ${note}`).includes(query) && (!operation || log.action === operation)),
    cellClass: ['mod-desktop-only', , 'mod-desktop-only', 'ui-numeric', 'mod-desktop-only'],
    cells: [dateTime(log.createdAt), <><strong>{name}</strong><span className="mod-mobile-only">{`${dateTime(log.createdAt)} · ${OPERATION[log.action] || log.action}`}</span></>, OPERATION[log.action] || log.action, change, note],
  }));
  return <>
    <div className="mod-filters filter-row">
      <SearchField id="inventory-history-search" placeholder="Tìm theo nguyên liệu, ghi chú" label="Tìm trong lịch sử" value={search} onChange={setSearch} />
      <FilterSelect label="Hoạt động" id="inventory-history-filter" value={operation} onChange={event => setOperation(event.target.value)}><option value="">Tất cả hoạt động</option>{Object.entries(OPERATION).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</FilterSelect>
      <ClearFiltersButton className="mod-clear" disabled={!query && !operation} onClick={() => { setSearch(''); setOperation(''); }} />
    </div>
    {entries.length ? <PagedTable compact headers={['Thời gian', 'Nguyên liệu', 'Hoạt động', 'Thay đổi', 'Ghi chú']} rows={rows} resetKey={`${query}|${operation}`} />
      : <Empty title="Chưa có giao dịch" detail="Các lần nhập hàng, đếm kho và thanh toán sẽ hiện ở đây." />}
  </>;
}

export function InventoryPage({ engine }) {
  const { state } = engine;
  const admin = engine.access(['ADMIN']), manager = engine.access(['ADMIN', 'MANAGER']);
  const items = state.data.ingredients || [];
  const branchName = (state.branches || []).find(b => b.id === state.branch)?.name || `Chi nhánh #${state.branch}`;
  // The tab lives on the engine state so a page reload stays on the same tab.
  const [tab, setTabState] = useState(state.inventoryTab || 'stock');
  const setTab = next => { state.inventoryTab = next; setTabState(next); };
  const entries = (state.data.history || []).map(log => historyEntry(log, items));
  const low = items.filter(i => stockState(i) !== 'ok').length, short = items.filter(i => stockState(i) === 'short').length;
  const reserved = items.filter(i => Number(i.committedStock) > 0).length;
  const belowSafety = items.filter(i => i.isActive !== false && Number(i.availableStock) < Number(i.safetyStock)).length;
  return <>
    <PageTitle heading={`Kho · ${branchName}`} tools={<>{manager ? <Btn label="Nhập Excel" action="open-inventory-import" kind="secondary" /> : null}<Btn label="Làm mới" action="reload" kind="secondary" /></>} />
    <MetricGrid>
      <MetricCard label="Nguyên liệu" value={String(items.length)} icon={<Icon name="box" />} layout="badge" tint="teal" />
      <MetricCard label="Cần bổ sung" value={String(low)} description={short ? `${short} đang thiếu hàng` : ''} icon={<Icon name="alert" />} layout="badge" tint="amber" />
      <MetricCard label="Đang giữ cho món đã xác nhận" value={String(reserved)} icon={<Icon name="receipt" />} layout="badge" tint="blue" />
      <MetricCard label="Dưới tồn an toàn" value={String(belowSafety)} icon={<Icon name="download" />} layout="badge" tint="violet" />
    </MetricGrid>
    <Tabs className="inventory-tabs" label="Kho" idPrefix="inventory-tab" value={tab} onChange={setTab}
      items={[{ id: 'stock', label: `Tồn kho (${items.length})` }, { id: 'restock', label: 'Gợi ý nhập' }, ...(manager ? [{ id: 'plan', label: 'Dự trù MRP' }, { id: 'count', label: 'Kiểm kê & hao hụt' }] : []), { id: 'history', label: `Lịch sử (${entries.length})` }]} />
    <section className="inventory-panel" role="tabpanel" aria-labelledby={`inventory-tab-${tab}`}>
      {tab === 'stock' ? <StockTab items={items} admin={admin} manager={manager} /> : tab === 'restock' ? <RestockTab engine={engine} manager={manager} /> : tab === 'plan' ? <PlanTab engine={engine} manager={manager} /> : tab === 'count' ? <CountTab engine={engine} manager={manager} /> : <HistoryTab entries={entries} />}
    </section>
  </>;
}

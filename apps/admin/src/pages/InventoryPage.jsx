// Kho: metric cards, then tabs Tồn kho / Cần mua / Lịch sử in the shared filter row and table.
// Reserved stock is a column of the stock table. Stock changes stay engine actions.
import { useState } from 'react';
import { dateTime } from '@dusko/core/api.js';
import { Icon, MetricCard, MetricGrid, RowMenu, SearchField, StatusBadge, Tabs, FilterSelect, ClearFiltersButton } from '@dusko/ui/react/components.jsx';
import { Btn, Empty, PageTitle, PagedTable } from './kit.jsx';

const number = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(Number(value) || 0);
const OPERATION = { ADJUST_STOCK: 'Cập nhật sau khi đếm', RECEIVE_STOCK: 'Nhập hàng', SALE_STOCK: 'Trừ khi thanh toán' };
const STOCK = { short: ['Thiếu hàng', 'danger'], low: ['Cần bổ sung', 'warning'], ok: ['Đủ hàng', 'success'] };
const stockState = i => Number(i.shortage) > 0 ? 'short' : Number(i.availableStock ?? i.currentStock) <= Number(i.minStock) ? 'low' : 'ok';
const searchText = value => String(value || '').toLocaleLowerCase('vi');

function historyEntry(log, items) {
  let d = {};
  try { d = JSON.parse(log.details || '{}'); } catch { /* keep the row without details */ }
  const i = items.find(item => item.id === log.entityId), unit = i?.unit || '';
  const change = log.action === 'ADJUST_STOCK' ? `${number(d.before)} → ${number(d.after)} ${unit}` : log.action === 'RECEIVE_STOCK' ? `+${number(d.quantity)} ${unit}` : `−${number(Math.abs((d.after || 0) - (d.before || 0)))} ${unit}`;
  return { log, name: i?.name || `Nguyên liệu #${log.entityId}`, change, note: d.reason || d.reference || '—' };
}

function StockTab({ items, admin }) {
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
        admin ? <RowMenu label={`Thao tác cho ${i.name}`} items={[
          { action: 'receive-stock', label: 'Nhập hàng', icon: 'download', props: { 'data-id': i.id } },
          { action: 'adjust-stock', label: 'Đếm kho', icon: 'box', props: { 'data-id': i.id } },
          { action: 'edit-ingredient', label: 'Sửa thông tin', icon: 'edit', props: { 'data-id': i.id } },
          { action: 'ingredient-toggle', label: i.isActive === false ? 'Dùng lại' : 'Ngừng dùng', icon: 'power', danger: i.isActive !== false, props: { 'data-id': i.id } },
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
      <PagedTable compact headers={['Nguyên liệu', 'Tồn kho', 'Đang giữ cho đơn', 'Còn dùng được', 'Mức nhắc', 'Món dùng', 'Tình trạng', 'Thao tác']} rows={rows} resetKey={`${query}|${filter}`} />
      <p id="inventory-no-results" className="inventory-no-results" hidden={visible > 0}>Không có nguyên liệu phù hợp.</p>
    </> : <Empty title="Chưa có nguyên liệu" detail="Thêm nguyên liệu rồi dùng Nhập hàng để ghi số lượng nhận được." />}
  </>;
}

function PlanTab({ plan, date, admin }) {
  const rows = (plan || []).map(p => {
    const unit = p.ingredient.unit, received = Number(p.receivedQuantity || 0), done = p.approvedByUser && received >= Number(p.suggestedOrderQty);
    return {
      key: p.id, cellClass: [, 'mod-desktop-only ui-numeric', 'ui-numeric', 'mod-desktop-only ui-numeric', , 'mod-actions-cell'],
      cells: [
        <><strong>{p.ingredient.name}</strong><span className="mod-mobile-only">{`Cần ${number(p.grossDemand)} ${unit} · đã nhận ${number(received)} ${unit}`}</span></>,
        `${number(p.grossDemand)} ${unit}`, <strong>{`${number(p.suggestedOrderQty)} ${unit}`}</strong>, `${number(received)} ${unit}`,
        !p.approvedByUser ? <StatusBadge tone="warning">Chờ duyệt</StatusBadge> : done ? <StatusBadge tone="success">Đã nhận đủ</StatusBadge> : <StatusBadge tone="info">Chờ giao</StatusBadge>,
        !p.approvedByUser ? <Btn label="Duyệt" action="approve" kind="small" data-id={p.id} /> : admin && !done ? <Btn label="Nhập hàng" action="receive-stock" kind="small" data-id={p.ingredientId} data-plan={p.id} /> : null,
      ],
    };
  });
  return <>
    <div className="mod-filters filter-row">
      <input id="plan-date" type="date" className="inventory-plan-date" aria-label="Ngày cần chuẩn bị" defaultValue={date} />
      <Btn label="Xem dự báo" action="goto-forecast" kind="secondary" />
      <Btn label="Tính lượng cần mua" action="plan" className="btn primary filter-row-end" />
    </div>
    {rows.length ? <PagedTable compact headers={['Nguyên liệu', 'Nhu cầu dự kiến', 'Nên mua', 'Đã nhận', 'Tình trạng', 'Thao tác']} rows={rows} />
      : <Empty title={plan ? 'Không cần mua thêm' : 'Chưa tính lượng cần mua'} detail={plan ? 'Tồn kho đủ cho ngày đã chọn.' : 'Chọn ngày rồi bấm Tính lượng cần mua.'} />}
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
  const admin = engine.access(['ADMIN']);
  const items = state.data.ingredients || [], plan = state.data.plan;
  // The tab lives on the engine state so recalculating the plan (a page reload) stays on "Cần mua".
  const [tab, setTabState] = useState(state.inventoryTab || 'stock');
  const setTab = next => { state.inventoryTab = next; setTabState(next); };
  const entries = (state.data.history || []).map(log => historyEntry(log, items));
  const low = items.filter(i => stockState(i) !== 'ok').length, short = items.filter(i => stockState(i) === 'short').length;
  const reserved = items.filter(i => Number(i.committedStock) > 0).length;
  const toBuy = (plan || []).filter(p => Number(p.suggestedOrderQty) > Number(p.receivedQuantity || 0)).length;
  return <>
    <PageTitle heading="Kho" tools={<>{admin ? <Btn label="Nhập Excel" action="open-inventory-import" kind="secondary" /> : null}<Btn label="Làm mới" action="reload" kind="secondary" /></>} />
    <MetricGrid>
      <MetricCard label="Nguyên liệu" value={String(items.length)} icon={<Icon name="box" />} layout="badge" tint="teal" />
      <MetricCard label="Cần bổ sung" value={String(low)} description={short ? `${short} đang thiếu hàng` : ''} icon={<Icon name="alert" />} layout="badge" tint="amber" />
      <MetricCard label="Đang giữ cho đơn" value={String(reserved)} icon={<Icon name="receipt" />} layout="badge" tint="blue" />
      <MetricCard label="Cần mua" value={plan ? String(toBuy) : '—'} description={plan ? '' : 'Chưa tính'} icon={<Icon name="download" />} layout="badge" tint="violet" />
    </MetricGrid>
    <Tabs className="inventory-tabs" label="Kho" idPrefix="inventory-tab" value={tab} onChange={setTab}
      items={[{ id: 'stock', label: `Tồn kho (${items.length})` }, { id: 'plan', label: 'Cần mua' }, { id: 'history', label: `Lịch sử (${entries.length})` }]} />
    <section className="inventory-panel" role="tabpanel" aria-labelledby={`inventory-tab-${tab}`}>
      {tab === 'stock' ? <StockTab items={items} admin={admin} /> : tab === 'plan' ? <PlanTab plan={plan} date={state.date} admin={admin} /> : <HistoryTab entries={entries} />}
    </section>
  </>;
}

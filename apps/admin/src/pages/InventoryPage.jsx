// Kho hiện tại: stock, reserved stock, purchase plan and history. Stock changes stay engine actions.
import { useState } from 'react';
import { dateTime } from '@dusko/core/api.js';
import { RowMenu, SearchField, StatusBadge } from '@dusko/ui/react/components.jsx';
import { Btn, Empty, Field, PageTitle, PagedTable, SimpleTable } from './kit.jsx';

const number = value => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 }).format(Number(value) || 0);
const OPERATION = { ADJUST_STOCK: 'Cập nhật sau khi đếm', RECEIVE_STOCK: 'Nhập hàng', SALE_STOCK: 'Trừ khi thanh toán' };

function historyRow(log, items) {
  let d = {};
  try { d = JSON.parse(log.details || '{}'); } catch { /* keep the row without details */ }
  const i = items.find(item => item.id === log.entityId), unit = i?.unit || '';
  const change = log.action === 'ADJUST_STOCK' ? `${number(d.before)} → ${number(d.after)} ${unit}` : log.action === 'RECEIVE_STOCK' ? `+${number(d.quantity)} ${unit}` : `−${number(Math.abs((d.after || 0) - (d.before || 0)))} ${unit}`;
  return [dateTime(log.createdAt), i?.name || `Nguyên liệu #${log.entityId}`, OPERATION[log.action] || log.action, change, d.reason || d.reference || '—'];
}

function PlanTools({ date }) {
  return <div className="inventory-toolbar"><Field label="Ngày dự báo"><input id="plan-date" type="date" defaultValue={date} /></Field><Btn label="Tính lượng cần mua" action="plan" />{' '}<Btn label="Xem dự báo" action="goto-forecast" kind="secondary" /></div>;
}

export function InventoryPage({ engine }) {
  const { state } = engine;
  const admin = engine.access(['ADMIN']);
  const items = state.data.ingredients, plan = state.data.plan;
  const [search, setSearch] = useState(''), [filter, setFilter] = useState('all');
  const query = search.trim().toLocaleLowerCase('vi');
  const low = i => Number(i.shortage) > 0 || Number(i.availableStock) <= Number(i.minStock);
  const rows = items.map(i => {
    const isLow = low(i);
    return {
      key: i.id, filtered: !(i.name.toLocaleLowerCase('vi').includes(query) && (filter !== 'low' || isLow)),
      props: { 'data-inventory-row': '', 'data-name': i.name.toLocaleLowerCase('vi'), 'data-low': String(isLow) },
      cellClass: [, 'mod-desktop-only', , 'mod-desktop-only', 'mod-actions-cell'],
      cells: [
        <><strong>{i.name}</strong><small className="cell-sub mod-desktop-meta">{`Mức nhắc bổ sung ${number(i.minStock)} ${i.unit}`}</small><span className="mod-mobile-only">{`Còn ${number(i.currentStock)} ${i.unit} · nhắc ở ${number(i.minStock)} ${i.unit}`}</span></>,
        <strong>{`${number(i.currentStock)} ${i.unit}`}</strong>,
        isLow ? <StatusBadge tone="warning">Cần kiểm tra</StatusBadge> : <StatusBadge tone="success">Đủ theo mức đặt</StatusBadge>,
        <details><summary>{`${i.recipes?.length || 0} món`}</summary>{(i.recipes || []).map(r => <div key={r.product.id} className="inventory-recipe-link"><Btn plain kind="text" action="inventory-recipe" data-id={r.product.id} label={r.product.name} /><small>{`${number(r.quantity)} ${i.unit}/suất`}</small></div>)}</details>,
        admin ? <RowMenu label={`Thao tác cho ${i.name}`} items={[
          { action: 'receive-stock', label: 'Nhập hàng', icon: 'download', props: { 'data-id': i.id } },
          { action: 'adjust-stock', label: 'Đếm kho', icon: 'box', props: { 'data-id': i.id } },
          { action: 'edit-ingredient', label: 'Sửa thông tin', icon: 'edit', props: { 'data-id': i.id } },
        ]} /> : <small>Chỉ quản trị viên</small>,
      ],
    };
  });
  const visible = rows.filter(row => !row.filtered).length;
  const reserved = items.filter(i => Number(i.committedStock) > 0 || Number(i.shortage) > 0).map(i => ({
    key: i.id, cellClass: [, 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only'],
    cells: [
      <><strong>{i.name}</strong><span className="mod-mobile-only">{`Giữ ${number(i.committedStock)} ${i.unit} · còn ${number(i.availableStock)} ${i.unit}${i.shortage ? ` · thiếu ${number(i.shortage)} ${i.unit}` : ''}`}</span></>,
      <strong>{`${number(i.committedStock)} ${i.unit}`}</strong>, `${number(i.currentStock)} ${i.unit}`,
      <><strong>{`${number(i.availableStock)} ${i.unit}`}</strong>{i.shortage ? <small className="cell-sub">{`Thiếu ${number(i.shortage)} ${i.unit}`}</small> : null}</>,
      i.shortage ? <StatusBadge tone="danger" className="stock-status shortage">Thiếu hàng</StatusBadge> : <StatusBadge tone="success" className="stock-status">Đủ giữ đơn</StatusBadge>,
    ],
  }));
  const history = (state.data.history || []).map(log => historyRow(log, items));
  const planRows = (plan || []).map(p => [p.ingredient.name, `${number(p.grossDemand)} ${p.ingredient.unit}`, `${number(p.suggestedOrderQty)} ${p.ingredient.unit}`, `${number(p.receivedQuantity || 0)} ${p.ingredient.unit}`,
    !p.approvedByUser ? <Btn label="Duyệt đề xuất" action="approve" kind="small" data-id={p.id} /> : admin && p.suggestedOrderQty > (p.receivedQuantity || 0) ? <Btn label="Nhập hàng đã giao" action="receive-stock" kind="small" data-id={p.ingredientId} data-plan={p.id} /> : 'Đã nhận đủ']);
  return <>
    <PageTitle heading="Kho hiện tại" text="Kho chung · Tất cả chi nhánh" tools={<>{admin ? <><Btn label="Nhập Excel" action="open-inventory-import" kind="secondary" /><Btn label="Thêm nguyên liệu" action="new-ingredient" /></> : null}<Btn label="Làm mới" action="reload" kind="secondary" /></>} />
    <section className="panel inventory-panel">
      <div className="panel-head"><div><h2>Hàng đang có trong kho</h2><p>{`${items.length} nguyên liệu`}</p></div></div>
      <div className="mod-filters">
        <SearchField id="inventory-search" placeholder="Gõ tên nguyên liệu" label="Tìm nguyên liệu" value={search} onChange={setSearch} />
        <select id="inventory-filter" aria-label="Hiển thị" value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Tất cả nguyên liệu</option><option value="low">Cần bổ sung</option></select>
        <button type="button" className="mod-clear" id="inventory-clear" disabled={!search.trim() && filter === 'all'} onClick={() => { setSearch(''); setFilter('all'); }}>Xóa bộ lọc</button>
      </div>
      {items.length ? <>
        <PagedTable compact headers={['Nguyên liệu', 'Tồn trong kho', 'Mức tồn', 'Món dùng', '']} rows={rows} resetKey={`${query}|${filter}`} />
        <p id="inventory-no-results" className="inventory-no-results" hidden={visible > 0}>Không tìm thấy nguyên liệu phù hợp.</p>
      </> : <Empty title="Chưa có nguyên liệu" detail="Thêm nguyên liệu rồi dùng Nhập hàng để ghi số lượng nhận được." />}
    </section>
    <section className="panel space-top"><div className="panel-head"><div><h2>Đã giữ cho đơn chưa thanh toán</h2></div></div>
      {reserved.length ? <PagedTable compact headers={['Nguyên liệu', 'Đang giữ cho đơn', 'Tồn trước khi trừ', 'Còn sau khi giao', 'Tình trạng']} rows={reserved} /> : <Empty title="Chưa có nguyên liệu giữ cho đơn" detail="Khi có đơn chờ thanh toán, định lượng món sẽ hiện tại đây." />}
    </section>
    <details className="inventory-advanced"><summary>Tính lượng cần mua theo dự báo</summary>
      {plan ? <section className="panel space-top"><div className="panel-head"><div><h2>Dự trù cần mua</h2></div></div><PlanTools date={state.date} />
        {plan.length ? <SimpleTable headers={['Nguyên liệu', 'Nhu cầu dự kiến', 'Nên mua', 'Đã nhận', '']} rows={planRows} /> : <Empty title="Chưa có đề xuất" detail="Tính lượng cần mua để xem nguyên liệu nào sắp thiếu." />}
      </section> : <PlanTools date={state.date} />}
    </details>
    <details className="inventory-advanced"><summary>{`Lịch sử kho gần đây (${history.length} giao dịch)`}</summary>
      {history.length ? <SimpleTable headers={['Thời gian', 'Nguyên liệu', 'Hoạt động', 'Thay đổi số lượng', 'Ghi chú']} rows={history} /> : <Empty title="Chưa có giao dịch" detail="Các lần nhập hàng, đếm kho và thanh toán sẽ hiện ở đây." />}
    </details>
  </>;
}

// Chi nhánh, bàn và QR: branches, tables with their QR codes, search and paging.
// Editing branches/tables and QR actions stay engine actions (data-action + data-id).
import { useState } from 'react';
import { number } from '@dusko/core/api.js';
import { normalizePageSize } from '@dusko/ui/components/admin-components.js';
import { Pager, RowMenu, SearchField, FilterSelect, ClearFiltersButton } from '@dusko/ui/react/components.jsx';
import { Btn, PageTitle } from './kit.jsx';

const STATUS = { EMPTY: 'Trống', SERVING: 'Đang phục vụ', RESERVED: 'Đã đặt' };
const Small = ({ label, action, id }) => <Btn kind="small" action={action} data-id={id} label={label} />;
const normalize = value => value.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
const dateLabel = value => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));

function TableCard({ table: t, token, canManageQr, hidden }) {
  const id = { 'data-id': t.id };
  return (
    <article className="location-table" data-location-table="" data-name={t.tableName} data-status={t.status} hidden={hidden}>
      <header className="location-table-heading"><strong>{t.tableName}</strong>{t.isActive === false ? <span className="location-status location-status-stopped">Ngừng dùng</span> : <span className={`location-status location-status-${t.status.toLowerCase()}`}>{STATUS[t.status] || t.status}</span>}</header>
      <div className="location-table-facts"><div><span>Sức chứa</span><strong>{`${number(t.seatingCapacity)} chỗ`}</strong></div><div><span>Mã QR</span><strong>{!token ? 'Chưa tạo' : token.isActive ? 'Đang hoạt động' : 'Đã khóa'}</strong></div></div>
      {t.unconfirmedOrderCount ? <p className="location-pending">{`${number(t.unconfirmedOrderCount)} yêu cầu chờ xác nhận`}</p> : null}
      <footer className="manage-actions">
        {token?.lastUsedAt ? <small className="location-last-used">{`QR dùng gần nhất ${dateLabel(token.lastUsedAt)}`}</small> : <span></span>}
        <div className="location-actions">
          {canManageQr ? (token?.isActive ? <Small label="Xem QR" action="qr-view" id={t.id} /> : <Small label={token ? 'Mở lại QR' : 'Tạo QR'} action="qr-create" id={t.id} />) : null}
          <RowMenu label={`Thao tác cho ${t.tableName}`} items={[
            { action: 'edit-table', label: 'Sửa bàn', icon: 'edit', props: id },
            { action: 'table-toggle', label: t.isActive === false ? 'Dùng lại bàn' : 'Ngừng dùng bàn', icon: 'power', danger: t.isActive !== false, props: id },
            canManageQr && token?.isActive && { action: 'qr-revoke', label: 'Khóa QR', icon: 'ban', danger: true, props: id },
            canManageQr && token && { action: 'qr-reissue', label: 'Cấp mã QR mới', icon: 'refresh', props: id },
          ]} />
        </div>
      </footer>
    </article>
  );
}

export function LocationsManager({ branches, tables, qr = [], branchId, admin, canManageQr = false }) {
  const [query, setQuery] = useState(''), [status, setStatus] = useState('ALL');
  const [page, setPage] = useState(1), [size, setSize] = useState(normalizePageSize(10));
  const branch = branches.find(b => b.id === branchId);
  const term = normalize(query);
  const matches = tables.filter(t => normalize(t.tableName).includes(term) && (status === 'ALL' || t.status === status));
  const pages = Math.max(1, Math.ceil(matches.length / size)), current = Math.max(1, Math.min(page, pages));
  const shown = new Set(matches.slice((current - 1) * size, current * size));
  return (
    <div id="locations-manager">
      <details className="panel location-branches"><summary>{`Quản lý chi nhánh (${branches.length})`}</summary>
        {branches.map(b => <div key={b.id} className="manage-row" data-stopped={b.isActive === false ? 'true' : undefined}><div><strong>{b.name}{b.isActive === false ? <span className="location-status location-status-stopped">Ngừng dùng</span> : null}</strong><small>{`${b.code} · ${b.address || 'Chưa có địa chỉ'}`}</small></div>{admin ? <span className="manage-row-actions"><Small label="Sửa" action="edit-branch" id={b.id} /><Small label={b.isActive === false ? 'Dùng lại' : 'Ngừng dùng'} action="branch-toggle" id={b.id} /></span> : null}</div>)}
        {admin ? <Small label="Thêm chi nhánh" action="new-branch" id="" /> : null}
      </details>
      <section className="panel">
        <div className="panel-head"><h2>{`Bàn và QR · ${branch?.name || 'Chi nhánh ' + branchId}`}</h2><Small label="Thêm bàn" action="new-table" id="" /></div>
        <div className="location-toolbar">
          <SearchField label="Tìm bàn" placeholder="Tìm theo tên bàn" data-location-search="" value={query} onChange={value => { setQuery(value); setPage(1); }} />
          <FilterSelect label="Trạng thái" data-location-status="" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="ALL">Tất cả trạng thái</option><option value="EMPTY">Trống</option><option value="SERVING">Đang phục vụ</option><option value="RESERVED">Đã đặt</option></FilterSelect>
          <ClearFiltersButton disabled={!query && status === 'ALL'} onClick={() => { setQuery(''); setStatus('ALL'); setPage(1); }} />
        </div>
        <p data-location-count="" role="status">{`${matches.length} / ${tables.length} bàn`}</p>
        <div className="location-table-list" data-location-list="">{tables.map(t => <TableCard key={t.id} table={t} token={qr.find(q => q.id === t.id)?.qrToken} canManageQr={canManageQr} hidden={!shown.has(t)} />)}</div>
        <p data-location-empty="" hidden={matches.length > 0}>Không có bàn phù hợp. Thử đổi tên hoặc trạng thái.</p>
        <Pager className="mod-pager location-pager" data-location-pager="" hidden={!matches.length} page={current} pages={pages} total={matches.length} size={size} pageAttr="data-location-goto" sizeProps={{ 'data-location-size': '' }}
          onPage={setPage} onSize={value => { setSize(normalizePageSize(value)); setPage(1); }} />
      </section>
    </div>
  );
}

export function LocationsPage({ engine }) {
  const { state } = engine;
  const admin = engine.access(['ADMIN']);
  return <>
    <PageTitle heading="Chi nhánh, bàn và QR" tools={<Btn label="Làm mới" action="reload" kind="secondary" />} />
    <LocationsManager key={state.branch} branches={admin ? state.data.branches : state.data.branches.filter(b => b.id === state.branch)} tables={state.data.tables} qr={state.data.qr || []}
      branchId={state.branch} admin={admin} canManageQr={engine.access(['ADMIN', 'MANAGER'])} />
  </>;
}

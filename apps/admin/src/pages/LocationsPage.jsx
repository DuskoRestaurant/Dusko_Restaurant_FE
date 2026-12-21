// Chi nhánh, bàn và QR: metric summary, underline tabs (Bàn & QR / Chi nhánh),
// shared filter toolbar, shared PagedTable for both tables and branches, StatusBadge + RowMenu.
// Editing branches/tables, QR actions and branch settings stay engine actions (data-action + data-id).
import { useState } from 'react';
import { number } from '@dusko/core/api.js';
import { ClearFiltersButton, FilterSelect, Icon, MetricCard, MetricGrid, RowMenu, SearchField, StatusBadge, Tabs } from '@dusko/ui/react/components.jsx';
import { Btn, Empty, PageTitle, PagedTable } from './kit.jsx';

const STATUS = {
  EMPTY: ['Trống', 'success'],
  SERVING: ['Đang phục vụ', 'info'],
  RESERVED: ['Đã đặt', 'warning'],
};
const Small = ({ label, action, id }) => <Btn kind="small" action={action} data-id={id} label={label} />;
const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
const dateLabel = value => new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value));

function BranchesTab({ branches, branchId, admin, canConfigure }) {
  const [search, setSearch] = useState(''), [activeFilter, setActiveFilter] = useState('all');
  const q = normalize(search);
  const rows = branches.map(b => {
    const isStopped = b.isActive === false;
    const match = normalize(`${b.name} ${b.code} ${b.address || ''}`).includes(q)
      && (activeFilter === 'all' || (activeFilter === 'active' ? !isStopped : isStopped));
    const menuItems = [
      canConfigure && (admin || b.id === branchId) && { action: 'branch-settings', label: 'Cấu hình', icon: 'settings', props: { 'data-id': b.id } },
      admin && { action: 'edit-branch', label: 'Sửa thông tin', icon: 'edit', props: { 'data-id': b.id } },
      admin && { action: 'branch-toggle', label: isStopped ? 'Dùng lại' : 'Ngừng dùng', icon: 'power', danger: !isStopped, props: { 'data-id': b.id } },
    ].filter(Boolean);
    return {
      key: b.id,
      filtered: !match,
      cellClass: [, 'mod-desktop-only', 'mod-desktop-only', , 'mod-actions-cell'],
      cells: [
        <><strong>{b.name}</strong><span className="mod-mobile-only">{`${b.code} · ${b.address || 'Chưa có địa chỉ'}`}</span></>,
        b.code,
        b.address || 'Chưa có địa chỉ',
        isStopped ? <StatusBadge tone="neutral">Ngừng dùng</StatusBadge> : <StatusBadge tone="success">Đang hoạt động</StatusBadge>,
        menuItems.length ? <RowMenu label={`Thao tác cho ${b.name}`} items={menuItems} /> : null,
      ],
    };
  });
  return (
    <section className="location-tab-panel" role="tabpanel" aria-labelledby="locations-tab-branches">
      <div className="mod-filters filter-row">
        <SearchField id="branch-search" label="Tìm chi nhánh" placeholder="Tìm theo tên, mã hoặc địa chỉ" value={search} onChange={setSearch} />
        <FilterSelect label="Trạng thái chi nhánh" id="branch-status-filter" value={activeFilter} onChange={e => setActiveFilter(e.target.value)}>
          <option value="all">Tất cả trạng thái</option>
          <option value="active">Đang hoạt động</option>
          <option value="stopped">Ngừng dùng</option>
        </FilterSelect>
        <ClearFiltersButton className="mod-clear" disabled={!q && activeFilter === 'all'} onClick={() => { setSearch(''); setActiveFilter('all'); }} />
        {admin ? <Btn label="Thêm chi nhánh" action="new-branch" className="btn primary filter-row-end" /> : null}
      </div>
      {branches.length ? (
        <PagedTable compact headers={['Chi nhánh', 'Mã', 'Địa chỉ', 'Trạng thái', 'Thao tác']} rows={rows} resetKey={`${q}|${activeFilter}`} />
      ) : <Empty title="Chưa có chi nhánh" detail="Thêm chi nhánh để bắt đầu quản lý bàn và mã QR." />}
    </section>
  );
}

export function LocationsManager({ branches, tables, qr = [], branchId, admin, canManageQr = false, initialTab = 'tables', onTabChange }) {
  const [tab, setTabState] = useState(initialTab);
  const setTab = next => { setTabState(next); onTabChange?.(next); };
  const [query, setQuery] = useState(''), [status, setStatus] = useState('ALL');
  const branch = branches.find(b => b.id === branchId);
  const term = normalize(query);
  const rows = tables.map(t => {
    const token = qr.find(q => q.id === t.id)?.qrToken;
    const id = { 'data-id': t.id };
    const [statusLabel, statusTone] = t.isActive === false ? ['Ngừng dùng', 'neutral'] : (STATUS[t.status] || [t.status, 'neutral']);
    const qrLabel = !token ? 'Chưa tạo' : token.isActive ? 'Đang hoạt động' : 'Đã khóa';
    const qrTone = !token ? 'neutral' : token.isActive ? 'success' : 'warning';
    const filtered = !(normalize(t.tableName).includes(term) && (status === 'ALL' || t.status === status));
    return {
      key: t.id,
      filtered,
      props: { className: `location-table-row${t.isActive === false ? ' is-stopped' : ''}`, 'data-location-table': '', 'data-name': t.tableName, 'data-status': t.status },
      cellClass: [, 'mod-desktop-only ui-numeric', , 'mod-desktop-only', 'mod-desktop-only', 'mod-actions-cell'],
      cells: [
        <>
          <strong>{t.tableName}</strong>
          <span className="mod-mobile-only">{`${number(t.seatingCapacity)} chỗ · QR: ${qrLabel}`}</span>
          {t.unconfirmedOrderCount ? <small className="cell-sub location-pending">{`${number(t.unconfirmedOrderCount)} yêu cầu chờ xác nhận`}</small> : null}
        </>,
        `${number(t.seatingCapacity)} chỗ`,
        <StatusBadge tone={statusTone}>{statusLabel}</StatusBadge>,
        <StatusBadge tone={qrTone}>{qrLabel}</StatusBadge>,
        token?.lastUsedAt ? dateLabel(token.lastUsedAt) : '—',
        <div className="location-actions">
          {canManageQr ? (token?.isActive ? <Small label="Xem QR" action="qr-view" id={t.id} /> : <Small label={token ? 'Mở lại QR' : 'Tạo QR'} action="qr-create" id={t.id} />) : null}
          <RowMenu label={`Thao tác cho ${t.tableName}`} items={[
            { action: 'edit-table', label: 'Sửa bàn', icon: 'edit', props: id },
            { action: 'table-toggle', label: t.isActive === false ? 'Dùng lại bàn' : 'Ngừng dùng bàn', icon: 'power', danger: t.isActive !== false, props: id },
            canManageQr && token?.isActive && { action: 'qr-revoke', label: 'Khóa QR', icon: 'ban', danger: true, props: id },
            canManageQr && token && { action: 'qr-reissue', label: 'Cấp mã QR mới', icon: 'refresh', props: id },
          ]} />
        </div>,
      ],
    };
  });
  const matchCount = rows.filter(row => !row.filtered).length;
  const activeQrCount = tables.filter(t => qr.find(q => q.id === t.id)?.qrToken?.isActive).length;
  const emptyCount = tables.filter(t => t.isActive !== false && t.status === 'EMPTY').length;
  const servingCount = tables.filter(t => t.isActive !== false && t.status === 'SERVING').length;
  return (
    <div id="locations-manager">
      <MetricGrid>
        <MetricCard label="Tổng số bàn" value={String(tables.length)} description={branch?.name || `Chi nhánh #${branchId}`} icon={<Icon name="table" />} layout="badge" tint="teal" />
        <MetricCard label="Bàn trống" value={String(emptyCount)} icon={<Icon name="check" />} layout="badge" tint="green" />
        <MetricCard label="Đang phục vụ" value={String(servingCount)} icon={<Icon name="users" />} layout="badge" tint="blue" />
        <MetricCard label="Mã QR hoạt động" value={String(activeQrCount)} description={`/${tables.length} bàn`} icon={<Icon name="key" />} layout="badge" tint="violet" />
      </MetricGrid>
      <Tabs className="location-tabs" label="Chi nhánh và bàn" idPrefix="locations-tab" value={tab} onChange={setTab}
        items={[
          { id: 'tables', label: `Bàn & QR (${tables.length})` },
          { id: 'branches', label: `Chi nhánh (${branches.length})` },
        ]} />
      {tab === 'branches' ? (
        <BranchesTab branches={branches} branchId={branchId} admin={admin} canConfigure={canManageQr} />
      ) : (
        <section className="location-tab-panel" role="tabpanel" aria-labelledby="locations-tab-tables">
          <div className="mod-filters filter-row">
            <SearchField label="Tìm bàn" placeholder="Tìm theo tên bàn" data-location-search="" value={query} onChange={setQuery} />
            <FilterSelect label="Trạng thái" data-location-status="" value={status} onChange={event => setStatus(event.target.value)}>
              <option value="ALL">Tất cả trạng thái</option>
              <option value="EMPTY">Trống</option>
              <option value="SERVING">Đang phục vụ</option>
              <option value="RESERVED">Đã đặt</option>
            </FilterSelect>
            <ClearFiltersButton className="mod-clear" disabled={!query && status === 'ALL'} onClick={() => { setQuery(''); setStatus('ALL'); }} />
            <Btn label="Thêm bàn" action="new-table" className="btn primary filter-row-end" />
          </div>
          <p className="mod-sub location-count" data-location-count="" role="status">{`${matchCount} / ${tables.length} bàn`}</p>
          <div hidden={!matchCount}>
            <PagedTable compact headers={['Tên bàn', 'Sức chứa', 'Trạng thái', 'Mã QR', 'Dùng QR gần nhất', 'Thao tác']} rows={rows} resetKey={`${term}|${status}`} pagerProps={{ 'data-location-pager': '' }} />
          </div>
          <div className="empty" data-location-empty="" hidden={matchCount > 0}>
            <strong>Không có bàn phù hợp</strong>
            <p>Thử đổi tên bàn hoặc trạng thái lọc.</p>
          </div>
        </section>
      )}
    </div>
  );
}

export function LocationsPage({ engine }) {
  const { state } = engine;
  const admin = engine.access(['ADMIN']);
  return <>
    <PageTitle heading="Chi nhánh, bàn và QR" tools={<Btn label="Làm mới" action="reload" kind="secondary" />} />
    <LocationsManager key={state.branch} branches={admin ? state.data.branches : state.data.branches.filter(b => b.id === state.branch)} tables={state.data.tables} qr={state.data.qr || []}
      branchId={state.branch} admin={admin} canManageQr={engine.access(['ADMIN', 'MANAGER'])} initialTab={state.locationsTab || 'tables'} onTabChange={next => { state.locationsTab = next; }} />
  </>;
}

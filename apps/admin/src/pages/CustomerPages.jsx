// Khách hàng, Hạng thành viên, Khuyến mãi (with detail pages ?page=…&id=…).
// The engine loads the data (state.data) before showing a page; promotion filters reload through the engine.
// Backend enforces ADMIN for tiers/promotions, ADMIN/MANAGER for customer reads. No birthday fields.
import { useEffect, useRef, useState } from 'react';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { DetailList, Icon, MetricCard, MetricGrid, RowMenu, SearchField, StatusBadge, ToneBadge, FilterSelect, ClearFiltersButton } from '@dusko/ui/react/components.jsx';
import { PromotionPage } from './PromotionPage.jsx';
import { Btn, Empty, PageTitle, PagedTable } from './kit.jsx';

export const money = v => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(v) || 0);
const date = v => v ? new Date(v).toLocaleDateString('vi-VN') : '—';
export const typeLabel = t => ({ PERCENTAGE: 'Giảm %', FIXED: 'Giảm tiền', ITEM_PERCENTAGE: 'Giảm % món', ITEM_FIXED: 'Giảm tiền món', CATEGORY_PERCENTAGE: 'Giảm % nhóm', GIFT: 'Tặng món' }[t] || t);
const TYPE_TONE = { PERCENTAGE: 'primary', FIXED: 'info', ITEM_PERCENTAGE: 'violet', ITEM_FIXED: 'warning', CATEGORY_PERCENTAGE: 'neutral', GIFT: 'success' };
const TIER_CYCLE = ['neutral', 'primary', 'info', 'warning', 'violet', 'success'];
const foldText = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().trim();
const tierTone = (tier, index = 0) => {
  const key = foldText(typeof tier === 'string' ? tier : `${tier?.code || ''} ${tier?.name || ''}`);
  if (/(kim\s*cuong|diamond|vip)/.test(key)) return 'violet';
  if (/(bach\s*kim|platinum)/.test(key)) return 'info';
  if (/(vang|gold)/.test(key)) return 'warning';
  if (/(bac|silver)/.test(key)) return 'neutral';
  if (/(dong|bronze|thanh\s*vien|member|thuong)/.test(key)) return 'primary';
  return TIER_CYCLE[Math.abs(Number(tier?.sortOrder ?? index)) % TIER_CYCLE.length];
};
const customerStatus = s => ({ ACTIVE: ['Hoạt động', 'success'], BLOCKED: ['Đã khóa', 'danger'], INACTIVE: ['Ngừng hoạt động', 'neutral'] }[s] || [s || '—', 'neutral']);
const tierName = c => c.tier?.name || '—';
const Back = ({ label, page, engine }) => <button type="button" className="mod-back" data-mod-back={page} onClick={() => engine.goTo(page)}><Icon name="back" />{label}</button>;

function CustomerDetail({ engine, customer: c }) {
  const back = <Back engine={engine} page="customers" label="Quay lại danh sách khách hàng" />;
  if (!c) return <>{back}<Empty title="Không tìm thấy khách hàng" detail="Khách hàng này không còn trong danh sách của chi nhánh." /></>;
  const [label, tone] = customerStatus(c.status);
  return <>
    {back}
    <PageTitle heading={c.fullName} text={`${c.phone} · Hạng ${tierName(c)}`} tools={<><ToneBadge tone={tierTone(c.tier || tierName(c))}>{tierName(c)}</ToneBadge><StatusBadge tone={tone}>{label}</StatusBadge></>} />
    <div className="mod-detail-grid">
      <section className="panel mod-detail-card"><h2>Thông tin khách hàng</h2><DetailList pairs={[['Họ tên', c.fullName], ['Số điện thoại', c.phone], ['Hạng hiện tại', <ToneBadge tone={tierTone(c.tier || tierName(c))}>{tierName(c)}</ToneBadge>], ['Trạng thái', <StatusBadge tone={tone}>{label}</StatusBadge>], ['Lần ghé gần nhất', c.lastVisitAt ? date(c.lastVisitAt) : '—']]} /></section>
      <section className="panel mod-detail-card"><h2>Hoạt động</h2><DetailList pairs={[['Lượt ghé', String(c.totalVisits)], ['Số đơn', String(c.totalOrders)], ['Tổng chi tiêu', money(c.totalSpent)]]} /></section>
    </div>
  </>;
}

export function CustomersPage({ engine }) {
  const { state } = engine;
  const items = state.data.customers || [];
  const [search, setSearch] = useState(''), [tier, setTier] = useState(''), [status, setStatus] = useState('');
  if (state.detailId) return <CustomerDetail engine={engine} customer={items.find(x => String(x.id) === String(state.detailId))} />;
  const open = id => engine.goTo('customers', { detailId: id });
  const active = items.filter(c => c.status === 'ACTIVE').length;
  const tierNames = [...new Set(items.map(tierName).filter(n => n !== '—'))];
  const q = search.trim().toLocaleLowerCase('vi');
  const rows = items.map(c => {
    const [label, tone] = customerStatus(c.status);
    const match = `${c.fullName} ${c.phone}`.toLocaleLowerCase('vi').includes(q) && (!tier || tierName(c) === tier) && (!status || (status === 'ACTIVE' ? c.status === 'ACTIVE' : c.status !== 'ACTIVE'));
    return {
      key: c.id, filtered: !match, cellClass: [, 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', , 'mod-actions-cell'],
      props: { 'data-search': `${c.fullName} ${c.phone}`.toLocaleLowerCase('vi'), 'data-tier': tierName(c), 'data-status': c.status },
      cells: [
        <><button type="button" className="mod-code" data-customer-open={c.id} onClick={() => open(c.id)}>{c.fullName}</button><span className="mod-mobile-only">{`${c.phone} · ${tierName(c)} · ${money(c.totalSpent)}`}</span></>,
        c.phone, <ToneBadge tone={tierTone(c.tier || tierName(c))}>{tierName(c)}</ToneBadge>, String(c.totalVisits ?? 0), String(c.totalOrders ?? 0), money(c.totalSpent), c.lastVisitAt ? date(c.lastVisitAt) : '—',
        <StatusBadge tone={tone}>{label}</StatusBadge>,
        <RowMenu label={`Thao tác cho ${c.fullName}`} items={[{ action: 'customer-detail', label: 'Xem chi tiết', icon: 'eye', props: { 'data-id': c.id }, onSelect: () => open(c.id) }]} />,
      ],
    };
  });
  return <>
    <PageTitle heading="Quản lý khách hàng" tools={<Btn label="Làm mới" action="reload" kind="secondary" />} />
    <MetricGrid>
      <MetricCard label="Tổng khách hàng" value={String(items.length)} icon={<Icon name="users" />} layout="badge" tint="teal" />
      <MetricCard label="Đang hoạt động" value={String(active)} icon={<Icon name="userCheck" />} layout="badge" tint="green" />
      <MetricCard label="Đã khóa / ngừng" value={String(items.length - active)} icon={<Icon name="ban" />} layout="badge" tint="rose" />
      <MetricCard label="Tổng chi tiêu" value={money(items.reduce((sum, c) => sum + (Number(c.totalSpent) || 0), 0))} icon={<Icon name="wallet" />} layout="badge" tint="blue" />
    </MetricGrid>
    {items.length ? <>
      <div className="mod-filters">
        <SearchField id="customer-search" placeholder="Tìm theo tên, số điện thoại" value={search} onChange={setSearch} />
        <FilterSelect label="Lọc theo hạng" id="customer-tier" value={tier} onChange={event => setTier(event.target.value)}><option value="">Tất cả hạng</option>{tierNames.map(n => <option key={n} value={n}>{n}</option>)}</FilterSelect>
        <FilterSelect label="Lọc theo trạng thái" id="customer-status" value={status} onChange={event => setStatus(event.target.value)}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Hoạt động</option><option value="OTHER">Đã khóa / ngừng</option></FilterSelect>
        <ClearFiltersButton className="mod-clear" id="customer-clear" disabled={!q && !tier && !status} onClick={() => { setSearch(''); setTier(''); setStatus(''); }} />
      </div>
      <PagedTable compact headers={['Họ tên', 'Số điện thoại', 'Hạng', 'Lượt ghé', 'Số đơn', 'Tổng chi tiêu', 'Lần cuối', 'Trạng thái', 'Thao tác']} rows={rows} resetKey={`${q}|${tier}|${status}`} />
    </> : <Empty title="Chưa có khách hàng" detail="Khách đăng ký từ QR hoặc do nhân viên tạo sẽ xuất hiện ở đây." />}
  </>;
}

/** Create / edit a membership tier in the shared form popup; the code is fixed once created. */
function tierForm(engine, tier) {
  const { api, branchId, formModal } = engine.promotionContext();
  const f = (key, label, value, more = {}) => ({ key, label, value, ...more });
  const count = (value, label) => { const n = Number(value); if (!Number.isFinite(n) || n < 0) throw new Error(`${label} phải là số không âm.`); return n; };
  formModal(tier ? `Sửa hạng ${tier.name}` : 'Thêm hạng', [
    ...(tier ? [] : [f('code', 'Mã hạng', '', { required: true, placeholder: 'VANG' })]),
    f('name', 'Tên hạng', tier?.name || '', { required: true, placeholder: 'Vàng' }),
    f('minSpent', 'Chi tiêu tối thiểu (đ)', tier?.minSpent ?? 0, { type: 'number', min: 0, step: 'any', required: true }),
    f('minOrders', 'Số đơn tối thiểu', tier?.minOrders ?? 0, { type: 'number', min: 0, required: true }),
    f('minVisits', 'Lượt đến tối thiểu', tier?.minVisits ?? 0, { type: 'number', min: 0, required: true }),
    f('sortOrder', 'Thứ tự (hạng thấp trước)', tier?.sortOrder ?? 0, { type: 'number', min: 0, required: true }),
  ], async v => {
    const name = String(v.name || '').trim(); if (!name) throw new Error('Nhập tên hạng.');
    const body = { name, minSpent: count(v.minSpent, 'Chi tiêu tối thiểu'), minOrders: count(v.minOrders, 'Số đơn tối thiểu'), minVisits: count(v.minVisits, 'Lượt đến tối thiểu'), sortOrder: count(v.sortOrder, 'Thứ tự') };
    if (!tier) { const code = String(v.code || '').trim().toUpperCase(); if (!code) throw new Error('Nhập mã hạng.'); body.code = code; }
    return api(tier ? `/api/customer-tiers/${tier.id}?branchId=${branchId}` : `/api/customer-tiers?branchId=${branchId}`, { method: tier ? 'PATCH' : 'POST', body });
  });
}
async function toggleTier(engine, tier) {
  const stop = tier.isActive !== false;
  if (!await confirmDialog({ title: `${stop ? 'Ngừng áp dụng' : 'Áp dụng lại'} hạng ${tier.name}?`, message: stop ? 'Khách không được xếp vào hạng này nữa; khách đang ở hạng này giữ nguyên tới lần xếp hạng sau.' : 'Hạng được dùng lại khi xếp hạng khách.', confirmLabel: stop ? 'Ngừng áp dụng' : 'Áp dụng lại', tone: stop ? 'warning' : 'primary' })) return;
  try { await engine.api(`/api/customer-tiers/${tier.id}?branchId=${engine.state.branch}`, { method: 'PATCH', body: { isActive: !stop } }); engine.toast(stop ? 'Đã ngừng áp dụng hạng.' : 'Đã áp dụng lại hạng.'); await engine.reload(); }
  catch (error) { engine.toast(error.message, true, 'Chưa cập nhật được hạng'); }
}

/** One membership tier: its thresholds and the members currently in it. */
function TierDetail({ engine, tier: t, admin }) {
  const back = <Back engine={engine} page="tiers" label="Quay lại danh sách hạng" />;
  if (!t) return <>{back}<Empty title="Không tìm thấy hạng" detail="Hạng này không còn trong danh sách của chi nhánh." /></>;
  const members = (engine.state.data.customers || []).filter(c => c.tierId === t.id || c.tier?.id === t.id);
  const active = t.isActive !== false;
  return <>
    {back}
    <PageTitle heading={`Hạng ${t.name} · ${t.code}`} text={`Thứ tự ${t.sortOrder ?? 0} · ${members.length} khách đang ở hạng này`} tools={<>{active ? <StatusBadge tone="success">Đang áp dụng</StatusBadge> : <StatusBadge tone="neutral">Ngừng áp dụng</StatusBadge>}{admin ? <Btn label="Sửa hạng" action="tier-edit-detail" kind="secondary" onClick={() => tierForm(engine, t)} /> : null}</>} />
    <div className="mod-detail-grid">
      <section className="panel mod-detail-card"><h2>Điều kiện xếp hạng</h2><DetailList pairs={[['Chi tiêu tối thiểu', money(t.minSpent)], ['Số đơn tối thiểu', String(t.minOrders ?? 0)], ['Lượt đến tối thiểu', String(t.minVisits ?? 0)], ['Trạng thái', active ? 'Đang áp dụng' : 'Ngừng áp dụng']]} /></section>
      <section className="panel mod-detail-card"><h2>Khách trong hạng</h2><ul className="mod-usage">{members.length ? members.map(c => <li key={c.id}><button type="button" className="mod-code" onClick={() => engine.goTo('customers', { detailId: c.id })}>{c.fullName}<span className="mod-sub">{c.phone}</span></button><strong>{money(c.totalSpent)}</strong></li>) : <li>Chưa có khách ở hạng này.</li>}</ul></section>
    </div>
  </>;
}

export function TiersPage({ engine }) {
  const items = engine.state.data.tiers || [];
  const admin = engine.access(['ADMIN']);
  const [search, setSearch] = useState(''), [status, setStatus] = useState('');
  if (engine.state.detailId) return <TierDetail engine={engine} admin={admin} tier={items.find(x => String(x.id) === String(engine.state.detailId))} />;
  const openTier = id => engine.goTo('tiers', { detailId: id });
  const sorted = [...items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const top = sorted.at(-1);
  const q = search.trim().toLocaleLowerCase('vi');
  // Same list pattern as the other pages: search, status filter, then the shared paged table.
  const rows = sorted.map((t, index) => {
    const active = t.isActive !== false;
    const match = `${t.code || ''} ${t.name || ''}`.toLocaleLowerCase('vi').includes(q) && (!status || (status === 'ACTIVE') === active);
    return {
      key: t.id ?? t.code, filtered: !match, cellClass: [, , 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only'],
      props: { 'data-tier-row': t.code || t.id },
      cells: [<><button type="button" className="mod-code" data-tier-open={t.id} onClick={() => openTier(t.id)}>{t.code}</button><span className="mod-mobile-only">{`Từ ${money(t.minSpent)} · ${t.minOrders} đơn · ${t.minVisits} lượt`}</span></>, <ToneBadge tone={tierTone(t, index)}>{t.name}</ToneBadge>, money(t.minSpent), String(t.minOrders), String(t.minVisits), t.discountPercent ? `${t.discountPercent}%` : '—', active ? <StatusBadge tone="success">Đang áp dụng</StatusBadge> : <StatusBadge tone="neutral">Ngừng áp dụng</StatusBadge>,
        <RowMenu label={`Thao tác cho hạng ${t.name}`} items={[
          { action: 'tier-detail', label: 'Xem chi tiết', icon: 'eye', onSelect: () => openTier(t.id) },
          ...(admin ? [{ action: 'tier-edit', label: 'Sửa hạng', icon: 'edit', onSelect: () => tierForm(engine, t) },
            { action: 'tier-toggle', label: active ? 'Ngừng áp dụng' : 'Áp dụng lại', icon: 'power', danger: active, onSelect: () => toggleTier(engine, t) }] : []),
        ]} />],
    };
  });
  return <>
    <PageTitle heading="Quản lý hạng khách hàng" tools={<><Btn label="Làm mới" action="reload" kind="secondary" />{admin ? <Btn label="Thêm hạng" action="tier-new" onClick={() => tierForm(engine, null)} /> : null}</>} />
    <MetricGrid className="three-metrics">
      <MetricCard label="Số hạng" value={String(items.length)} icon={<Icon name="star" />} layout="badge" tint="teal" />
      <MetricCard label="Hạng cao nhất" value={top?.name || '—'} description={top ? `Từ ${money(top.minSpent)}` : 'Chưa có hạng'} icon={<Icon name="shield" />} layout="badge" tint="violet" />
      <MetricCard label="Chi tiêu tối thiểu cao nhất" value={money(Math.max(0, ...items.map(t => Number(t.minSpent) || 0)))} icon={<Icon name="wallet" />} layout="badge" tint="amber" />
    </MetricGrid>
    {items.length ? <>
      <div className="mod-filters">
        <SearchField id="tier-search" label="Tìm hạng" placeholder="Tìm theo mã, tên hạng" value={search} onChange={setSearch} />
        <FilterSelect label="Lọc theo trạng thái" id="tier-status" value={status} onChange={event => setStatus(event.target.value)}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Đang áp dụng</option><option value="OFF">Ngừng áp dụng</option></FilterSelect>
        <ClearFiltersButton className="mod-clear" id="tier-clear" disabled={!q && !status} onClick={() => { setSearch(''); setStatus(''); }} />
      </div>
      <PagedTable compact headers={['Mã', 'Tên hạng', 'Chi tiêu tối thiểu', 'Số đơn tối thiểu', 'Lượt tối thiểu', 'Ưu đãi', 'Trạng thái', 'Thao tác']} rows={rows} resetKey={`${q}|${status}`} />
    </> : <Empty title="Chưa có hạng thành viên" detail={admin ? 'Bấm Thêm hạng để tạo hạng đầu tiên.' : 'Hạng do quản trị viên tạo sẽ xuất hiện ở đây.'} />}
  </>;
}

const promoValue = p => p.type.includes('PERCENTAGE') ? `${p.value}%` : money(p.value);
// A promotion switched on but past its end date no longer applies: say so instead of "Đang chạy".
const expired = p => Boolean(p.endsAt) && new Date(p.endsAt).getTime() < Date.now();
const PromoStatus = ({ p }) => p.isDraft ? <StatusBadge tone="neutral">Bản nháp</StatusBadge> : p.isActive && expired(p) ? <StatusBadge tone="neutral">Đã hết hạn</StatusBadge> : p.isActive ? <StatusBadge tone="success">Đang chạy</StatusBadge> : <StatusBadge tone="warning">Đã tắt</StatusBadge>;

async function deletePromotion(engine, p) {
  if (!await confirmDialog({ title: `Xóa khuyến mãi ${p.code}?`, message: 'Khuyến mãi biến khỏi danh sách và không áp cho đơn mới. Lượt dùng và hóa đơn cũ vẫn được giữ.', details: [['Tên', p.name], ['Lượt đã dùng', String(p.usageCount ?? 0)]], confirmLabel: 'Xóa khuyến mãi', danger: true })) return;
  try { await engine.api(`/api/promotions/${p.id}?branchId=${engine.state.branch}`, { method: 'DELETE' }); engine.toast(`Đã xóa ${p.code}.`, false, 'Đã xóa khuyến mãi'); if (engine.state.detailId) engine.goTo('promotions'); else engine.reload(); }
  catch (error) { engine.toast(error.message, true, 'Chưa xóa được khuyến mãi'); }
}

async function togglePromotion(engine, p) {
  if (!await confirmDialog({
    title: p.isActive ? 'Tắt khuyến mãi?' : 'Bật khuyến mãi?',
    message: p.isActive ? 'Khuyến mãi sẽ không áp cho đơn mới, nhưng đơn đã áp không bị thay đổi.' : 'Khuyến mãi sẽ áp cho đơn mới nếu đủ điều kiện.',
    details: [['Mã', p.code], ['Tên', p.name], ['Giá trị', `${typeLabel(p.type)} · ${promoValue(p)}`], ['Hiệu lực', `${date(p.startsAt)} → ${date(p.endsAt)}`], ['Lượt đã dùng', String(p.usageCount ?? 0)]],
    confirmLabel: p.isActive ? 'Tắt' : 'Bật', danger: p.isActive,
  })) return;
  await engine.api(`/api/promotions/${p.id}/status?branchId=${engine.state.branch}`, { method: 'PATCH', body: { isActive: !p.isActive } });
  engine.toast(p.isActive ? 'Khuyến mãi không còn áp dụng cho khách.' : 'Khuyến mãi đã được áp dụng cho khách.', false, p.isActive ? 'Đã tắt khuyến mãi' : 'Đã bật khuyến mãi');
  engine.reload();
}
const editPromotion = (engine, p) => engine.goTo('promotions', { detailId: `edit-${p.id}` });

function PromotionDetail({ engine }) {
  const { promotion: p, promotionError } = engine.state.data;
  const back = <Back engine={engine} page="promotions" label="Quay lại danh sách khuyến mãi" />;
  if (promotionError) return <>{back}<Empty title="Không tải được khuyến mãi" detail={promotionError} /></>;
  // Opening a detail renders once with the list's data before the promotion arrives: wait for it
  // (and never show a previously opened promotion under a new id).
  if (!p || String(p.id) !== String(engine.state.detailId)) return <>{back}<Empty title="Đang tải khuyến mãi…" detail="Thông tin chi tiết sẽ hiện ngay khi tải xong." /></>;
  const scope = (p.scopes || []).map(s => s.product ? `Món: ${s.product.name}` : s.category ? `Nhóm: ${s.category.name}` : s.scopeType).join(', ') || 'Toàn đơn';
  return <>
    {back}
    <PageTitle heading={`${p.name} · ${p.code}`} text={p.description || 'Không có mô tả.'} tools={<><PromoStatus p={p} /><Btn label="Sửa" action="promo-edit-detail" kind="secondary" onClick={() => editPromotion(engine, p)} /><Btn label={p.isActive ? 'Tắt khuyến mãi' : 'Bật khuyến mãi'} action="promo-toggle-detail" kind={p.isActive ? 'secondary' : 'primary'} onClick={() => togglePromotion(engine, p)} /></>} />
    <MetricGrid className="three-metrics">
      <MetricCard label="Lượt dùng" value={String(p.usageCount ?? 0)} description={p.totalLimit ? `Giới hạn ${p.totalLimit} lượt` : 'Không giới hạn tổng lượt'} icon={<Icon name="tag" />} layout="badge" tint="teal" />
      <MetricCard label="Tổng tiền đã giảm" value={money(p.totalDiscount)} icon={<Icon name="wallet" />} layout="badge" tint="amber" />
      <MetricCard label="Mỗi khách tối đa" value={String(p.perCustomerLimit ?? '∞')} description={p.perCustomerLimit ? 'lượt cho mỗi khách' : 'Không giới hạn'} icon={<Icon name="users" />} layout="badge" tint="blue" />
    </MetricGrid>
    <div className="mod-detail-grid">
      <section className="panel mod-detail-card"><h2>Điều kiện áp dụng</h2><DetailList pairs={[
        ['Loại', <ToneBadge tone={TYPE_TONE[p.type] || 'neutral'}>{typeLabel(p.type)}</ToneBadge>], ['Giá trị', promoValue(p)], ['Giảm tối đa', p.maxDiscount ? money(p.maxDiscount) : 'Không giới hạn'], ['Đơn tối thiểu', money(p.minOrderAmount)],
        ['Hạng áp dụng', p.eligibleTiers?.length ? p.eligibleTiers.map(t => t.tier?.name || t.tierId).join(', ') : 'Mọi hạng'], ['Khách vãng lai', p.allowGuest ? 'Có' : 'Không'],
        ['Cộng dồn', p.stackingAllowed ? 'Có' : 'Không'], ['Phạm vi', scope], ['Hiệu lực', `${date(p.startsAt)} → ${date(p.endsAt)}`],
      ]} /></section>
      <section className="panel mod-detail-card"><h2>Lượt dùng gần nhất</h2><ul className="mod-usage">{(p.recentUsages || []).length ? p.recentUsages.map((u, index) => <li key={index}><span>{`${u.order?.orderCode || ''} · ${u.customer?.fullName || 'Khách'}`}<span className="mod-sub">{date(u.usedAt)}</span></span><strong>{`−${money(u.amount)}`}</strong></li>) : <li>Chưa có lượt dùng.</li>}</ul></section>
    </div>
  </>;
}

const TYPE_OPTIONS = [['PERCENTAGE', 'Giảm %'], ['FIXED', 'Giảm tiền'], ['ITEM_PERCENTAGE', 'Giảm % món'], ['ITEM_FIXED', 'Giảm tiền món'], ['CATEGORY_PERCENTAGE', 'Giảm % nhóm'], ['GIFT', 'Tặng món']];

export function PromotionsPage({ engine }) {
  const { state } = engine;
  const filter = engine.promotionFilter();
  if (state.detailId === 'new' || String(state.detailId || '').startsWith('edit-')) return <PromotionPage key={state.detailId} engine={engine} id={state.detailId === 'new' ? 'new' : state.detailId.slice(5)} />;
  if (state.detailId) return <PromotionDetail engine={engine} />;
  const promos = state.data.promotions || [];
  const running = promos.filter(p => p.isActive && !p.isDraft && !expired(p)).length;
  const filtered = filter.search || filter.type || filter.isActive;
  const apply = patch => engine.setPromotionFilter({ ...filter, ...patch });
  const open = id => engine.goTo('promotions', { detailId: id });
  const rows = promos.map(p => ({
    key: p.id, cellClass: [, 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only ui-numeric', 'mod-desktop-only ui-numeric', , 'mod-actions-cell'],
    cells: [
      <><button type="button" className="mod-code" data-promo-open={p.id} onClick={() => open(p.id)}>{p.code}</button><span className="mod-mobile-only">{`${p.name} · ${typeLabel(p.type)} ${promoValue(p)}`}</span></>,
      p.name, <ToneBadge tone={TYPE_TONE[p.type] || 'neutral'}>{typeLabel(p.type)}</ToneBadge>, <>{promoValue(p)}{p.maxDiscount ? <span className="mod-sub">{`Tối đa ${money(p.maxDiscount)}`}</span> : null}</>, money(p.minOrderAmount),
      `${date(p.startsAt)} → ${date(p.endsAt)}`, String(p.usageCount ?? 0), money(p.totalDiscount ?? 0), <PromoStatus p={p} />,
      <RowMenu label={`Thao tác cho ${p.code}`} items={[
        { action: 'promo-detail', label: 'Xem chi tiết', icon: 'eye', props: { 'data-id': p.id }, onSelect: () => open(p.id) },
        { action: 'promo-edit', label: p.isDraft ? 'Tiếp tục soạn' : 'Sửa khuyến mãi', icon: 'edit', props: { 'data-id': p.id }, onSelect: () => editPromotion(engine, p) },
        !p.isDraft && { action: 'promo-toggle', label: p.isActive ? 'Tắt khuyến mãi' : 'Bật khuyến mãi', icon: 'power', danger: p.isActive, props: { 'data-id': p.id }, onSelect: () => togglePromotion(engine, p) },
        { action: 'promo-delete', label: 'Xóa khuyến mãi', icon: 'trash', danger: true, props: { 'data-id': p.id }, onSelect: () => deletePromotion(engine, p) },
      ]} />,
    ],
  }));
  return <>
    <PageTitle heading="Quản lý khuyến mãi" tools={<><Btn label="Làm mới" action="reload" kind="secondary" /><Btn label="Tạo khuyến mãi" action="new-promotion" onClick={() => engine.goTo('promotions', { detailId: 'new' })} /></>} />
    <MetricGrid>
      <MetricCard label="Khuyến mãi" value={String(promos.length)} description={filtered ? 'Theo bộ lọc hiện tại' : 'Tất cả chương trình'} icon={<Icon name="tag" />} layout="badge" tint="teal" />
      <MetricCard label="Đang chạy" value={String(running)} icon={<Icon name="play" />} layout="badge" tint="green" />
      <MetricCard label="Đã tắt hoặc hết hạn" value={String(promos.length - running)} icon={<Icon name="power" />} layout="badge" tint="rose" />
      <MetricCard label="Tổng tiền đã giảm" value={money(promos.reduce((sum, p) => sum + (Number(p.totalDiscount) || 0), 0))} description={`${promos.reduce((sum, p) => sum + (Number(p.usageCount) || 0), 0)} lượt dùng`} icon={<Icon name="wallet" />} layout="badge" tint="amber" />
    </MetricGrid>
    <div className="mod-filters catalog-filters">
      <SearchField id="promo-search" placeholder="Tìm theo mã, tên khuyến mãi" value={filter.search} onChange={value => apply({ search: value.trim() })} />
      <FilterSelect label="Lọc theo loại" id="promo-type" value={filter.type} onChange={event => apply({ type: event.target.value })}><option value="">Tất cả loại</option>{TYPE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</FilterSelect>
      <FilterSelect label="Lọc theo trạng thái" id="promo-active" value={filter.isActive} onChange={event => apply({ isActive: event.target.value })}><option value="">Tất cả trạng thái</option><option value="true">Đang chạy</option><option value="false">Đã tắt</option></FilterSelect>
      <ClearFiltersButton id="promo-clear" disabled={!filtered} onClick={() => apply({ search: '', type: '', isActive: '' })} />
    </div>
    {promos.length ? <PagedTable compact headers={['Mã', 'Tên', 'Loại', 'Giá trị', 'Đơn tối thiểu', 'Hiệu lực', 'Lượt dùng', 'Tổng giảm', 'Trạng thái', 'Thao tác']} rows={rows} />
      : <Empty title="Chưa có khuyến mãi" detail={filtered ? 'Không có khuyến mãi khớp bộ lọc.' : 'Tạo khuyến mãi đầu tiên bằng nút ở trên.'} />}
  </>;
}

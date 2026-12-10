// Khách hàng, Hạng thành viên, Khuyến mãi (with detail pages ?page=…&id=…).
// The engine loads the data (state.data) before showing a page; promotion filters reload through the engine.
// Backend enforces ADMIN for tiers/promotions, ADMIN/MANAGER for customer reads. No birthday fields.
import { useEffect, useRef, useState } from 'react';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { DetailList, Icon, MetricCard, MetricGrid, RowMenu, SearchField, StatusBadge } from '@dusko/ui/react/components.jsx';
import { promotionForm } from './promotion-form.js';
import { Btn, Empty, PageTitle, PagedTable } from './kit.jsx';

export const money = v => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(v) || 0);
const date = v => v ? new Date(v).toLocaleDateString('vi-VN') : '—';
export const typeLabel = t => ({ PERCENTAGE: 'Giảm %', FIXED: 'Giảm tiền', ITEM_PERCENTAGE: 'Giảm % món', ITEM_FIXED: 'Giảm tiền món', CATEGORY_PERCENTAGE: 'Giảm % nhóm', GIFT: 'Tặng món' }[t] || t);
const customerStatus = s => ({ ACTIVE: ['Hoạt động', 'success'], BLOCKED: ['Đã khóa', 'danger'], INACTIVE: ['Ngừng hoạt động', 'neutral'] }[s] || [s || '—', 'neutral']);
const tierName = c => c.tier?.name || '—';
const Back = ({ label, page, engine }) => <button type="button" className="mod-back" data-mod-back={page} onClick={() => engine.goTo(page)}><Icon name="back" />{label}</button>;

function CustomerDetail({ engine, customer: c }) {
  const back = <Back engine={engine} page="customers" label="Quay lại danh sách khách hàng" />;
  if (!c) return <>{back}<Empty title="Không tìm thấy khách hàng" detail="Khách hàng này không còn trong danh sách của chi nhánh." /></>;
  const [label, tone] = customerStatus(c.status);
  return <>
    {back}
    <PageTitle heading={c.fullName} text={`${c.phone} · Hạng ${tierName(c)}`} tools={<StatusBadge tone={tone}>{label}</StatusBadge>} />
    <div className="mod-detail-grid">
      <section className="panel mod-detail-card"><h2>Thông tin khách hàng</h2><DetailList pairs={[['Họ tên', c.fullName], ['Số điện thoại', c.phone], ['Hạng hiện tại', tierName(c)], ['Trạng thái', <StatusBadge tone={tone}>{label}</StatusBadge>], ['Lần ghé gần nhất', c.lastVisitAt ? date(c.lastVisitAt) : '—']]} /></section>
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
      key: c.id, filtered: !match, cellClass: [, 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', , 'mod-actions-cell'],
      props: { 'data-search': `${c.fullName} ${c.phone}`.toLocaleLowerCase('vi'), 'data-tier': tierName(c), 'data-status': c.status },
      cells: [
        <><button type="button" className="mod-code" data-customer-open={c.id} onClick={() => open(c.id)}>{c.fullName}</button><span className="mod-mobile-only">{`${c.phone} · ${tierName(c)} · ${money(c.totalSpent)}`}</span></>,
        c.phone, <StatusBadge tone="info">{tierName(c)}</StatusBadge>, `${c.totalVisits} / ${c.totalOrders} / ${money(c.totalSpent)}`, c.lastVisitAt ? date(c.lastVisitAt) : '—',
        <StatusBadge tone={tone}>{label}</StatusBadge>,
        <RowMenu label={`Thao tác cho ${c.fullName}`} items={[{ action: 'customer-detail', label: 'Xem chi tiết', icon: 'eye', props: { 'data-id': c.id }, onSelect: () => open(c.id) }]} />,
      ],
    };
  });
  return <>
    <PageTitle heading="Quản lý khách hàng" text="Khách hàng theo chi nhánh. Số điện thoại là định danh chính, chỉ nhân viên xác nhận tại bàn mới kích hoạt ưu đãi." tools={<Btn label="Làm mới" action="reload" kind="secondary" />} />
    <MetricGrid>
      <MetricCard label="Tổng khách hàng" value={String(items.length)} description="Theo chi nhánh đang chọn" icon={<Icon name="users" />} layout="badge" tint="teal" />
      <MetricCard label="Đang hoạt động" value={String(active)} description="Có thể nhận ưu đãi" icon={<Icon name="userCheck" />} layout="badge" tint="green" />
      <MetricCard label="Đã khóa / ngừng" value={String(items.length - active)} description="Không áp dụng ưu đãi" icon={<Icon name="ban" />} layout="badge" tint="rose" />
      <MetricCard label="Tổng chi tiêu" value={money(items.reduce((sum, c) => sum + (Number(c.totalSpent) || 0), 0))} description="Cộng dồn của các khách trên" icon={<Icon name="wallet" />} layout="badge" tint="blue" />
    </MetricGrid>
    {items.length ? <>
      <div className="mod-filters">
        <SearchField id="customer-search" placeholder="Tìm tên hoặc số điện thoại" value={search} onChange={setSearch} />
        <select id="customer-tier" aria-label="Lọc theo hạng" value={tier} onChange={event => setTier(event.target.value)}><option value="">Tất cả hạng</option>{tierNames.map(n => <option key={n} value={n}>{n}</option>)}</select>
        <select id="customer-status" aria-label="Lọc theo trạng thái" value={status} onChange={event => setStatus(event.target.value)}><option value="">Tất cả trạng thái</option><option value="ACTIVE">Hoạt động</option><option value="OTHER">Đã khóa / ngừng</option></select>
        <button type="button" className="mod-clear" id="customer-clear" disabled={!q && !tier && !status} onClick={() => { setSearch(''); setTier(''); setStatus(''); }}>Xóa bộ lọc</button>
      </div>
      <PagedTable compact headers={['Họ tên', 'Số điện thoại', 'Hạng', 'Lượt / Đơn / Chi tiêu', 'Lần cuối', 'Trạng thái', '']} rows={rows} resetKey={`${q}|${tier}|${status}`} />
    </> : <Empty title="Chưa có khách hàng" detail="Khách đăng ký từ QR hoặc do nhân viên tạo sẽ xuất hiện ở đây." />}
  </>;
}

export function TiersPage({ engine }) {
  const items = engine.state.data.tiers || [];
  const sorted = [...items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
  const top = sorted.at(-1);
  return <>
    <PageTitle heading="Quản lý hạng khách hàng" text="Hạng được đánh lại từ chi tiêu, số đơn và lượt thăm của chi nhánh. Mọi ngưỡng đều phải đạt." tools={<Btn label="Làm mới" action="reload" kind="secondary" />} />
    <MetricGrid className="three-metrics">
      <MetricCard label="Số hạng" value={String(items.length)} description="Đang cấu hình cho chi nhánh" icon={<Icon name="star" />} layout="badge" tint="teal" />
      <MetricCard label="Hạng cao nhất" value={top?.name || '—'} description={top ? `Từ ${money(top.minSpent)}` : 'Chưa có hạng'} icon={<Icon name="shield" />} layout="badge" tint="violet" />
      <MetricCard label="Chi tiêu tối thiểu cao nhất" value={money(Math.max(0, ...items.map(t => Number(t.minSpent) || 0)))} description="Ngưỡng để lên hạng cao nhất" icon={<Icon name="wallet" />} layout="badge" tint="amber" />
    </MetricGrid>
    {items.length ? <PagedTable compact headers={['Mã', 'Tên hạng', 'Chi tiêu tối thiểu', 'Số đơn tối thiểu', 'Lượt tối thiểu', 'Thứ tự']} rows={sorted.map(t => ({
      key: t.id ?? t.code, cellClass: [, , 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only'],
      cells: [<><span className="mod-code">{t.code}</span><span className="mod-mobile-only">{`Từ ${money(t.minSpent)} · ${t.minOrders} đơn · ${t.minVisits} lượt`}</span></>, <StatusBadge tone="info">{t.name}</StatusBadge>, money(t.minSpent), String(t.minOrders), String(t.minVisits), String(t.sortOrder)],
    }))} /> : <Empty title="Chưa có hạng thành viên" detail="Hạng do quản trị viên cấu hình ở máy chủ sẽ xuất hiện ở đây." />}
  </>;
}

const promoValue = p => p.type.includes('PERCENTAGE') ? `${p.value}%` : money(p.value);
const PromoStatus = ({ p }) => p.isActive ? <StatusBadge tone="success">Đang chạy</StatusBadge> : <StatusBadge tone="neutral">Đã tắt</StatusBadge>;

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
const editPromotion = async (engine, p) => promotionForm({ ...engine.promotionContext(), ...(await engine.loadPromotionOptions()) }, p);

function PromotionDetail({ engine }) {
  const { promotion: p, promotionError } = engine.state.data;
  const back = <Back engine={engine} page="promotions" label="Quay lại danh sách khuyến mãi" />;
  if (promotionError) return <>{back}<Empty title="Không tải được khuyến mãi" detail={promotionError} /></>;
  const scope = (p.scopes || []).map(s => s.product ? `Món: ${s.product.name}` : s.category ? `Nhóm: ${s.category.name}` : s.scopeType).join(', ') || 'Toàn đơn';
  return <>
    {back}
    <PageTitle heading={`${p.name} · ${p.code}`} text={p.description || 'Không có mô tả.'} tools={<><PromoStatus p={p} /><Btn label="Sửa" action="promo-edit-detail" kind="secondary" onClick={() => editPromotion(engine, p)} /><Btn label={p.isActive ? 'Tắt khuyến mãi' : 'Bật khuyến mãi'} action="promo-toggle-detail" kind={p.isActive ? 'secondary' : 'primary'} onClick={() => togglePromotion(engine, p)} /></>} />
    <MetricGrid className="three-metrics">
      <MetricCard label="Lượt dùng" value={String(p.usageCount ?? 0)} description={p.totalLimit ? `Giới hạn ${p.totalLimit} lượt` : 'Không giới hạn tổng lượt'} icon={<Icon name="tag" />} layout="badge" tint="teal" />
      <MetricCard label="Tổng tiền đã giảm" value={money(p.totalDiscount)} description="Tính ở máy chủ khi thanh toán" icon={<Icon name="wallet" />} layout="badge" tint="amber" />
      <MetricCard label="Mỗi khách tối đa" value={String(p.perCustomerLimit ?? '∞')} description={p.perCustomerLimit ? 'lượt cho mỗi khách' : 'Không giới hạn'} icon={<Icon name="users" />} layout="badge" tint="blue" />
    </MetricGrid>
    <div className="mod-detail-grid">
      <section className="panel mod-detail-card"><h2>Điều kiện áp dụng</h2><DetailList pairs={[
        ['Loại', typeLabel(p.type)], ['Giá trị', promoValue(p)], ['Giảm tối đa', p.maxDiscount ? money(p.maxDiscount) : 'Không giới hạn'], ['Đơn tối thiểu', money(p.minOrderAmount)],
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
  const searchBox = useRef(null), timer = useRef(null);
  useEffect(() => {
    // Typing in the search reloads the page; the caret goes back into the box.
    if (filter.focus && searchBox.current) { const input = searchBox.current.querySelector('input'); input.focus(); input.setSelectionRange(input.value.length, input.value.length); filter.focus = false; }
    return () => clearTimeout(timer.current);
  }, [filter]);
  if (state.detailId) return <PromotionDetail engine={engine} />;
  const promos = state.data.promotions || [];
  const running = promos.filter(p => p.isActive).length;
  const filtered = filter.search || filter.type || filter.isActive;
  const apply = (patch, focus = false) => engine.setPromotionFilter({ ...filter, ...patch, focus });
  const open = id => engine.goTo('promotions', { detailId: id });
  const rows = promos.map(p => ({
    key: p.id, cellClass: [, 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', , 'mod-actions-cell'],
    cells: [
      <><button type="button" className="mod-code" data-promo-open={p.id} onClick={() => open(p.id)}>{p.code}</button><span className="mod-mobile-only">{`${p.name} · ${typeLabel(p.type)} ${promoValue(p)}`}</span></>,
      p.name, typeLabel(p.type), <>{promoValue(p)}{p.maxDiscount ? <span className="mod-sub">{`Tối đa ${money(p.maxDiscount)}`}</span> : null}</>, money(p.minOrderAmount),
      `${date(p.startsAt)} → ${date(p.endsAt)}`, `${p.usageCount ?? 0} / ${money(p.totalDiscount ?? 0)}`, <PromoStatus p={p} />,
      <RowMenu label={`Thao tác cho ${p.code}`} items={[
        { action: 'promo-detail', label: 'Xem chi tiết', icon: 'eye', props: { 'data-id': p.id }, onSelect: () => open(p.id) },
        { action: 'promo-edit', label: 'Sửa khuyến mãi', icon: 'edit', props: { 'data-id': p.id }, onSelect: async () => promotionForm({ ...engine.promotionContext(), ...state.data }, await engine.api(`/api/promotions/${p.id}?branchId=${state.branch}`)) },
        { action: 'promo-toggle', label: p.isActive ? 'Tắt khuyến mãi' : 'Bật khuyến mãi', icon: 'power', danger: p.isActive, props: { 'data-id': p.id }, onSelect: () => togglePromotion(engine, p) },
      ]} />,
    ],
  }));
  return <>
    <PageTitle heading="Quản lý khuyến mãi" text="Tạo, sửa, bật/tắt và xem thống kê sử dụng. Giảm giá chỉ tính ở máy chủ; trang này không tự tính tiền." tools={<><Btn label="Làm mới" action="reload" kind="secondary" /><Btn label="Tạo khuyến mãi" action="new-promotion" onClick={() => promotionForm({ ...engine.promotionContext(), ...state.data }, null)} /></>} />
    <MetricGrid>
      <MetricCard label="Khuyến mãi" value={String(promos.length)} description={filtered ? 'Theo bộ lọc hiện tại' : 'Tất cả chương trình'} icon={<Icon name="tag" />} layout="badge" tint="teal" />
      <MetricCard label="Đang chạy" value={String(running)} description="Áp cho đơn mới đủ điều kiện" icon={<Icon name="play" />} layout="badge" tint="green" />
      <MetricCard label="Đã tắt" value={String(promos.length - running)} description="Không áp cho đơn mới" icon={<Icon name="power" />} layout="badge" tint="rose" />
      <MetricCard label="Tổng tiền đã giảm" value={money(promos.reduce((sum, p) => sum + (Number(p.totalDiscount) || 0), 0))} description={`${promos.reduce((sum, p) => sum + (Number(p.usageCount) || 0), 0)} lượt dùng`} icon={<Icon name="wallet" />} layout="badge" tint="amber" />
    </MetricGrid>
    <div className="mod-filters catalog-filters" ref={searchBox}>
      <SearchField id="promo-search" placeholder="Tìm mã hoặc tên khuyến mãi" defaultValue={filter.search} value={undefined} onChange={value => { clearTimeout(timer.current); timer.current = setTimeout(() => apply({ search: value.trim() }, true), 400); }} />
      <select id="promo-type" aria-label="Lọc theo loại" defaultValue={filter.type} onChange={event => apply({ type: event.target.value })}><option value="">Tất cả loại</option>{TYPE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      <select id="promo-active" aria-label="Lọc theo trạng thái" defaultValue={filter.isActive} onChange={event => apply({ isActive: event.target.value })}><option value="">Tất cả trạng thái</option><option value="true">Đang chạy</option><option value="false">Đã tắt</option></select>
      <button type="button" className="mod-clear" id="promo-clear" disabled={!filtered} onClick={() => apply({ search: '', type: '', isActive: '' })}>Xóa bộ lọc</button>
    </div>
    {promos.length ? <PagedTable compact headers={['Mã', 'Tên', 'Loại', 'Giá trị', 'Đơn tối thiểu', 'Hiệu lực', 'Lượt dùng / Tổng giảm', 'Trạng thái', '']} rows={rows} />
      : <Empty title="Chưa có khuyến mãi" detail={filtered ? 'Không có khuyến mãi khớp bộ lọc.' : 'Tạo khuyến mãi đầu tiên bằng nút ở trên.'} />}
  </>;
}

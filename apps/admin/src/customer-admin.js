// Admin pages: Customers / Tiers / Promotions (full promotion CRUD).
// Backend enforces ADMIN for tiers/promotions, ADMIN/MANAGER for customer reads.
// No birthday fields anywhere — explicitly out of scope.
// Layout follows the Backup page: stat cards, one-line filter row, table card
// with status pills, ⋮ row menu and footer, and detail pages (?page=…&id=…).
import { metricCard, metricGrid, statusBadge } from '@dusko/ui/components/admin-components.js';
import { icon, rowMenu, searchField, detailList } from '@dusko/ui/components/module-kit.js';

export function createCustomerAdmin({ api, branchId, e, title, table, row, btn, empty, access, formModal, confirmDialog, toast, reload, detailId = null, goTo = () => reload() }) {
  const money = v => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(v) || 0);
  const date = v => v ? new Date(v).toLocaleDateString('vi-VN') : '—';
  const typeLabel = t => ({ PERCENTAGE: 'Giảm %', FIXED: 'Giảm tiền', ITEM_PERCENTAGE: 'Giảm % món', ITEM_FIXED: 'Giảm tiền món', CATEGORY_PERCENTAGE: 'Giảm % nhóm', GIFT: 'Tặng món' }[t] || t);
  const customerStatus = s => ({ ACTIVE: ['Hoạt động', 'success'], BLOCKED: ['Đã khóa', 'danger'], INACTIVE: ['Ngừng hoạt động', 'neutral'] }[s] || [s || '—', 'neutral']);
  const backButton = (label, page) => `<button type="button" class="mod-back" data-mod-back="${page}">${icon('back')}${e(label)}</button>`;
  const wireBack = () => document.querySelectorAll('[data-mod-back]').forEach(b => { b.onclick = () => goTo(b.dataset.modBack); });
  // Client-side filter over rows tagged with data-search / data-* values.
  const filterRows = (test) => {
    const frame = document.querySelector('#page .ui-table-frame.mod-paged');
    frame?.querySelectorAll('tbody tr').forEach(tr => { tr.dataset.filtered = test(tr) ? '' : '1'; });
    frame?.pager?.refresh();
  };

  async function customers() {
    const data = await api(`/api/customers?branchId=${branchId}`);
    const items = data.items || [];
    const tierName = c => c.tier?.name || '—';
    if (detailId) {
      const c = items.find(x => String(x.id) === String(detailId));
      setTimeout(wireBack, 0);
      if (!c) return backButton('Quay lại danh sách khách hàng', 'customers') + empty('Không tìm thấy khách hàng', 'Khách hàng này không còn trong danh sách của chi nhánh.');
      const [label, tone] = customerStatus(c.status);
      return backButton('Quay lại danh sách khách hàng', 'customers') + title('KHÁCH HÀNG', e(c.fullName), `${e(c.phone)} · Hạng ${e(tierName(c))}`, statusBadge(label, { tone })) +
        `<div class="mod-detail-grid"><section class="panel mod-detail-card"><h2>Thông tin khách hàng</h2>${detailList([['Họ tên', e(c.fullName)], ['Số điện thoại', e(c.phone)], ['Hạng hiện tại', e(tierName(c))], ['Trạng thái', statusBadge(label, { tone })], ['Lần ghé gần nhất', c.lastVisitAt ? date(c.lastVisitAt) : '—']])}</section>` +
        `<section class="panel mod-detail-card"><h2>Hoạt động</h2>${detailList([['Lượt ghé', e(c.totalVisits)], ['Số đơn', e(c.totalOrders)], ['Tổng chi tiêu', money(c.totalSpent)]])}</section></div>`;
    }
    const active = items.filter(c => c.status === 'ACTIVE').length;
    const tierNames = [...new Set(items.map(tierName).filter(n => n !== '—'))];
    const html = title('KHÁCH HÀNG', 'Quản lý khách hàng', 'Khách hàng theo chi nhánh. Số điện thoại là định danh chính, chỉ nhân viên xác nhận tại bàn mới kích hoạt ưu đãi.', btn('Làm mới', 'reload', 'secondary')) +
      metricGrid([
        metricCard({ label: 'Tổng khách hàng', value: items.length, description: 'Theo chi nhánh đang chọn', iconHtml: icon('users'), layout: 'badge', tint: 'teal' }),
        metricCard({ label: 'Đang hoạt động', value: active, description: 'Có thể nhận ưu đãi', iconHtml: icon('userCheck'), layout: 'badge', tint: 'green' }),
        metricCard({ label: 'Đã khóa / ngừng', value: items.length - active, description: 'Không áp dụng ưu đãi', iconHtml: icon('ban'), layout: 'badge', tint: 'rose' }),
        metricCard({ label: 'Tổng chi tiêu', value: money(items.reduce((sum, c) => sum + (Number(c.totalSpent) || 0), 0)), description: 'Cộng dồn của các khách trên', iconHtml: icon('wallet'), layout: 'badge', tint: 'blue' }),
      ]) +
      (items.length ? `<div class="mod-filters">${searchField({ id: 'customer-search', placeholder: 'Tìm tên hoặc số điện thoại' })}<select id="customer-tier" aria-label="Lọc theo hạng"><option value="">Tất cả hạng</option>${tierNames.map(n => `<option value="${e(n)}">${e(n)}</option>`).join('')}</select><select id="customer-status" aria-label="Lọc theo trạng thái"><option value="">Tất cả trạng thái</option><option value="ACTIVE">Hoạt động</option><option value="OTHER">Đã khóa / ngừng</option></select><button type="button" class="mod-clear" id="customer-clear" disabled>Xóa bộ lọc</button></div>` : '') +
      (items.length ? table(['Họ tên', 'Số điện thoại', 'Hạng', 'Lượt / Đơn / Chi tiêu', 'Lần cuối', 'Trạng thái', ''], items.map(c => {
        const [label, tone] = customerStatus(c.status);
        return `<tr data-search="${e(`${c.fullName} ${c.phone}`.toLocaleLowerCase('vi'))}" data-tier="${e(tierName(c))}" data-status="${e(c.status)}"><td><button type="button" class="mod-code" data-customer-open="${e(c.id)}">${e(c.fullName)}</button><span class="mod-mobile-only">${e(c.phone)} · ${e(tierName(c))} · ${money(c.totalSpent)}</span></td><td class="mod-desktop-only">${e(c.phone)}</td><td class="mod-desktop-only">${statusBadge(tierName(c), { tone: 'info' })}</td><td class="mod-desktop-only">${e(c.totalVisits)} / ${e(c.totalOrders)} / ${money(c.totalSpent)}</td><td class="mod-desktop-only">${c.lastVisitAt ? date(c.lastVisitAt) : '—'}</td><td>${statusBadge(label, { tone })}</td><td class="mod-actions-cell">${rowMenu([{ action: 'customer-detail', label: 'Xem chi tiết', icon: 'eye', attrs: `data-id="${e(c.id)}"` }], { label: `Thao tác cho ${c.fullName}` })}</td></tr>`;
      }), { paged: true, compact: true }) : empty('Chưa có khách hàng', 'Khách đăng ký từ QR hoặc do nhân viên tạo sẽ xuất hiện ở đây.'));
    setTimeout(() => {
      const search = document.querySelector('#customer-search'), tier = document.querySelector('#customer-tier'), status = document.querySelector('#customer-status'), clear = document.querySelector('#customer-clear');
      document.querySelectorAll('[data-customer-open],[data-action="customer-detail"]').forEach(b => { b.onclick = () => goTo('customers', b.dataset.customerOpen || b.dataset.id); });
      if (!search) return;
      const apply = () => {
        const q = search.value.trim().toLocaleLowerCase('vi');
        filterRows(tr => tr.dataset.search.includes(q) && (!tier.value || tr.dataset.tier === tier.value) && (!status.value || (status.value === 'ACTIVE' ? tr.dataset.status === 'ACTIVE' : tr.dataset.status !== 'ACTIVE')));
        clear.disabled = !q && !tier.value && !status.value;
      };
      search.oninput = apply; tier.onchange = apply; status.onchange = apply;
      clear.onclick = () => { search.value = ''; tier.value = ''; status.value = ''; apply(); };
    }, 0);
    return html;
  }
  async function tiers() {
    const items = await api(`/api/customer-tiers?branchId=${branchId}`);
    const sorted = [...items].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    return title('HẠNG THÀNH VIÊN', 'Quản lý hạng khách hàng', 'Hạng được đánh lại từ chi tiêu, số đơn và lượt thăm của chi nhánh. Mọi ngưỡng đều phải đạt.', btn('Làm mới', 'reload', 'secondary')) +
      metricGrid([
        metricCard({ label: 'Số hạng', value: items.length, description: 'Đang cấu hình cho chi nhánh', iconHtml: icon('star'), layout: 'badge', tint: 'teal' }),
        metricCard({ label: 'Hạng cao nhất', value: sorted.at(-1)?.name || '—', description: sorted.at(-1) ? `Từ ${money(sorted.at(-1).minSpent)}` : 'Chưa có hạng', iconHtml: icon('shield'), layout: 'badge', tint: 'violet' }),
        metricCard({ label: 'Chi tiêu tối thiểu cao nhất', value: money(Math.max(0, ...items.map(t => Number(t.minSpent) || 0))), description: 'Ngưỡng để lên hạng cao nhất', iconHtml: icon('wallet'), layout: 'badge', tint: 'amber' }),
      ], { className: 'three-metrics' }) +
      (items.length ? table(['Mã', 'Tên hạng', 'Chi tiêu tối thiểu', 'Số đơn tối thiểu', 'Lượt tối thiểu', 'Thứ tự'], sorted.map(t => `<tr><td><span class="mod-code">${e(t.code)}</span><span class="mod-mobile-only">Từ ${money(t.minSpent)} · ${e(t.minOrders)} đơn · ${e(t.minVisits)} lượt</span></td><td>${statusBadge(t.name, { tone: 'info' })}</td><td class="mod-desktop-only">${money(t.minSpent)}</td><td class="mod-desktop-only">${e(t.minOrders)}</td><td class="mod-desktop-only">${e(t.minVisits)}</td><td>${e(t.sortOrder)}</td></tr>`), { paged: true, compact: true }) : empty('Chưa có hạng thành viên', 'Hạng do quản trị viên cấu hình ở máy chủ sẽ xuất hiện ở đây.'));
  }

  // ---- Promotions ----
  let promos = [], tiersList = [], products = [], categories = [];
  // Retest fix: filter state must survive reload(), otherwise typing a search
  // re-rendered the page with empty filters and lost the search.
  let promoFilter = { search: '', type: '', isActive: '' };
  async function loadData(search = '', type = '', isActive = '') {
    const q = new URLSearchParams({ branchId });
    if (search) q.set('search', search); if (type) q.set('type', type); if (isActive !== '') q.set('isActive', isActive);
    [promos, tiersList, products, categories] = await Promise.all([
      api(`/api/promotions?${q}`),
      api(`/api/customer-tiers?branchId=${branchId}`),
      api(`/api/catalog/products`),
      api(`/api/catalog/categories`),
    ]);
  }
  function promoForm(p) {
    const f = (key, label, value = '', more = {}) => ({ key, label, value, ...more });
    const tierOptions = [{ value: '', label: 'Tất cả hạng (kể cả khách vãng lai nếu cho phép)' }, ...tiersList.map(t => ({ value: t.id, label: `${t.name} (${t.code})` }))];
    const productOptions = [{ value: '', label: 'Không áp cho món riêng' }, ...products.filter(x => x.isActive).map(x => ({ value: x.id, label: `${x.name} · ${money(x.sellingPrice)}` }))];
    const categoryOptions = [{ value: '', label: 'Không áp cho nhóm riêng' }, ...categories.map(c => ({ value: c.id, label: c.name }))];
    const scopeProduct = p?.scopes?.find(s => s.scopeType === 'PRODUCT')?.productId || '';
    const scopeCategory = p?.scopes?.find(s => s.scopeType === 'CATEGORY')?.categoryId || '';
    const toDateInput = v => v ? new Date(v).toISOString().slice(0, 10) : '';
    formModal(p ? 'Sửa khuyến mãi' : 'Tạo khuyến mãi', [
      f('name', 'Tên khuyến mãi', p?.name || '', { required: true }),
      f('code', 'Mã khuyến mãi (2–32 ký tự, chữ hoa/số)', p?.code || '', { required: true }),
      f('description', 'Mô tả', p?.description || ''),
      f('type', 'Loại khuyến mãi', p?.type || 'PERCENTAGE', { options: [
        { value: 'PERCENTAGE', label: 'Giảm % toàn đơn' }, { value: 'FIXED', label: 'Giảm tiền toàn đơn' },
        { value: 'ITEM_PERCENTAGE', label: 'Giảm % món' }, { value: 'ITEM_FIXED', label: 'Giảm tiền món' },
        { value: 'CATEGORY_PERCENTAGE', label: 'Giảm % nhóm món' }, { value: 'GIFT', label: 'Tặng món' },
      ]}),
      f('value', 'Giá trị (% hoặc số tiền)', p?.value ?? '', { type: 'number', min: 0, step: 'any', required: true }),
      f('maxDiscount', 'Giảm tối đa (để trống = không giới hạn)', p?.maxDiscount ?? '', { type: 'number', min: 0, step: 'any' }),
      f('minOrderAmount', 'Đơn tối thiểu', p?.minOrderAmount ?? 0, { type: 'number', min: 0, step: 'any' }),
      f('tierId', 'Hạng áp dụng (để trống = mọi hạng)', p?.eligibleTiers?.[0]?.tierId || '', { options: tierOptions }),
      f('allowGuest', 'Áp dụng cho khách vãng lai (không có hạng)', p ? !!p.allowGuest : true, { type: 'checkbox' }),
      f('productId', 'Món áp dụng / món quà tặng', scopeProduct, { options: productOptions }),
      f('categoryId', 'Nhóm món áp dụng', scopeCategory, { options: categoryOptions }),
      f('startsAt', 'Bắt đầu', toDateInput(p?.startsAt), { type: 'date' }),
      f('endsAt', 'Kết thúc', toDateInput(p?.endsAt), { type: 'date' }),
      f('totalLimit', 'Giới hạn tổng lượt dùng (trống = không giới hạn)', p?.totalLimit ?? '', { type: 'number', min: 1 }),
      f('perCustomerLimit', 'Giới hạn mỗi khách (trống = không giới hạn)', p?.perCustomerLimit ?? '', { type: 'number', min: 1 }),
      f('stackingAllowed', 'Cho phép cộng dồn với khuyến mãi khác', !!p?.stackingAllowed, { type: 'checkbox' }),
      f('isActive', 'Đang hoạt động', p ? !!p.isActive : true, { type: 'checkbox' }),
    ], async v => {
      const name = String(v.name || '').trim(); if (!name) throw new Error('Tên khuyến mãi không được để trống.');
      const code = String(v.code || '').trim().toUpperCase(); if (!/^[A-Z0-9_-]{2,32}$/.test(code)) throw new Error('Mã khuyến mãi phải 2–32 ký tự chữ hoa, số, gạch ngang hoặc gạch dưới.');
      const value = Number(v.value); if (!(value > 0)) throw new Error('Giá trị khuyến mãi phải lớn hơn 0.');
      if (v.type === 'PERCENTAGE' && value > 100) throw new Error('Giảm % không vượt quá 100.');
      if (v.type === 'GIFT' && !v.productId) throw new Error('Khuyến mãi tặng món cần chọn món quà tặng.');
      if (v.type.startsWith('ITEM') && !v.productId) throw new Error('Khuyến mãi theo món cần chọn món áp dụng.');
      if (v.type === 'CATEGORY_PERCENTAGE' && !v.categoryId) throw new Error('Khuyến mãi theo nhóm cần chọn nhóm món.');
      const scopes = [];
      if (v.productId) scopes.push({ scopeType: 'PRODUCT', productId: Number(v.productId) });
      if (v.categoryId) scopes.push({ scopeType: 'CATEGORY', categoryId: Number(v.categoryId) });
      const body = { name, code, description: v.description || null, type: v.type, value, maxDiscount: v.maxDiscount === '' ? null : Number(v.maxDiscount), minOrderAmount: Number(v.minOrderAmount) || 0, startsAt: v.startsAt || null, endsAt: v.endsAt || null, totalLimit: v.totalLimit === '' ? null : Number(v.totalLimit), perCustomerLimit: v.perCustomerLimit === '' ? null : Number(v.perCustomerLimit), stackingAllowed: v.stackingAllowed === 'on', allowGuest: v.allowGuest === 'on', isActive: v.isActive === 'on', scopes, tierIds: v.tierId ? [Number(v.tierId)] : [] };
      return api(p ? `/api/promotions/${p.id}?branchId=${branchId}` : `/api/promotions?branchId=${branchId}`, { method: p ? 'PATCH' : 'POST', body });
    }, { description: 'Giảm giá chỉ tính ở máy chủ khi thanh toán; trang này không tự tính tiền. Backend kiểm tra lại mọi điều kiện: loại, giá trị, ngày, giới hạn lượt dùng và hạng.' });
  }
  const promoValue = p => p.type.includes('PERCENTAGE') ? `${p.value}%` : money(p.value);
  const promoStatus = p => p.isActive ? statusBadge('Đang chạy', { tone: 'success' }) : statusBadge('Đã tắt', { tone: 'neutral' });
  async function togglePromotion(p) {
    if (!await confirmDialog({
      title: p.isActive ? 'Tắt khuyến mãi?' : 'Bật khuyến mãi?',
      message: p.isActive ? 'Khuyến mãi sẽ không áp cho đơn mới, nhưng đơn đã áp không bị thay đổi.' : 'Khuyến mãi sẽ áp cho đơn mới nếu đủ điều kiện.',
      details: [['Mã', p.code], ['Tên', p.name], ['Giá trị', `${typeLabel(p.type)} · ${promoValue(p)}`], ['Hiệu lực', `${date(p.startsAt)} → ${date(p.endsAt)}`], ['Lượt đã dùng', String(p.usageCount ?? 0)]],
      confirmLabel: p.isActive ? 'Tắt' : 'Bật', danger: p.isActive,
    })) return;
    await api(`/api/promotions/${p.id}/status?branchId=${branchId}`, { method: 'PATCH', body: { isActive: !p.isActive } });
    toast(p.isActive ? 'Khuyến mãi không còn áp dụng cho khách.' : 'Khuyến mãi đã được áp dụng cho khách.', false, p.isActive ? 'Đã tắt khuyến mãi' : 'Đã bật khuyến mãi'); reload();
  }
  async function promotionDetail() {
    const back = backButton('Quay lại danh sách khuyến mãi', 'promotions');
    let p;
    try { p = await api(`/api/promotions/${encodeURIComponent(detailId)}?branchId=${branchId}`); }
    catch (error) { setTimeout(wireBack, 0); return back + empty('Không tải được khuyến mãi', e(error.message)); }
    setTimeout(() => {
      wireBack();
      document.querySelector('[data-action="promo-edit-detail"]')?.addEventListener('click', async () => { await loadData(); promoForm(p); });
      document.querySelector('[data-action="promo-toggle-detail"]')?.addEventListener('click', () => togglePromotion(p));
    }, 0);
    const scope = (p.scopes || []).map(s => s.product ? `Món: ${e(s.product.name)}` : s.category ? `Nhóm: ${e(s.category.name)}` : e(s.scopeType)).join(', ') || 'Toàn đơn';
    return back + title('KHUYẾN MÃI', `${e(p.name)} · ${e(p.code)}`, e(p.description || 'Không có mô tả.'), promoStatus(p) + btn('Sửa', 'promo-edit-detail', 'secondary') + btn(p.isActive ? 'Tắt khuyến mãi' : 'Bật khuyến mãi', 'promo-toggle-detail', p.isActive ? 'secondary' : 'primary')) +
      metricGrid([
        metricCard({ label: 'Lượt dùng', value: p.usageCount ?? 0, description: p.totalLimit ? `Giới hạn ${p.totalLimit} lượt` : 'Không giới hạn tổng lượt', iconHtml: icon('tag'), layout: 'badge', tint: 'teal' }),
        metricCard({ label: 'Tổng tiền đã giảm', value: money(p.totalDiscount), description: 'Tính ở máy chủ khi thanh toán', iconHtml: icon('wallet'), layout: 'badge', tint: 'amber' }),
        metricCard({ label: 'Mỗi khách tối đa', value: p.perCustomerLimit ?? '∞', description: p.perCustomerLimit ? 'lượt cho mỗi khách' : 'Không giới hạn', iconHtml: icon('users'), layout: 'badge', tint: 'blue' }),
      ], { className: 'three-metrics' }) +
      `<div class="mod-detail-grid"><section class="panel mod-detail-card"><h2>Điều kiện áp dụng</h2>${detailList([
        ['Loại', typeLabel(p.type)], ['Giá trị', promoValue(p)], ['Giảm tối đa', p.maxDiscount ? money(p.maxDiscount) : 'Không giới hạn'], ['Đơn tối thiểu', money(p.minOrderAmount)],
        ['Hạng áp dụng', p.eligibleTiers?.length ? p.eligibleTiers.map(t => e(t.tier?.name || t.tierId)).join(', ') : 'Mọi hạng'], ['Khách vãng lai', p.allowGuest ? 'Có' : 'Không'],
        ['Cộng dồn', p.stackingAllowed ? 'Có' : 'Không'], ['Phạm vi', scope], ['Hiệu lực', `${date(p.startsAt)} → ${date(p.endsAt)}`],
      ])}</section><section class="panel mod-detail-card"><h2>Lượt dùng gần nhất</h2><ul class="mod-usage">${(p.recentUsages || []).map(u => `<li><span>${e(u.order?.orderCode || '')} · ${e(u.customer?.fullName || 'Khách')}<span class="mod-sub">${date(u.usedAt)}</span></span><strong>−${money(u.amount)}</strong></li>`).join('') || '<li>Chưa có lượt dùng.</li>'}</ul></section></div>`;
  }
  async function promotions() {
    if (detailId) return promotionDetail();
    await loadData(promoFilter.search, promoFilter.type, promoFilter.isActive);
    const running = promos.filter(p => p.isActive).length;
    const typeOptions = [['PERCENTAGE', 'Giảm %'], ['FIXED', 'Giảm tiền'], ['ITEM_PERCENTAGE', 'Giảm % món'], ['ITEM_FIXED', 'Giảm tiền món'], ['CATEGORY_PERCENTAGE', 'Giảm % nhóm'], ['GIFT', 'Tặng món']];
    const filtered = promoFilter.search || promoFilter.type || promoFilter.isActive;
    const html = title('KHUYẾN MÃI', 'Quản lý khuyến mãi', 'Tạo, sửa, bật/tắt và xem thống kê sử dụng. Giảm giá chỉ tính ở máy chủ; trang này không tự tính tiền.', btn('Làm mới', 'reload', 'secondary') + btn('Tạo khuyến mãi', 'new-promotion')) +
      metricGrid([
        metricCard({ label: 'Khuyến mãi', value: promos.length, description: filtered ? 'Theo bộ lọc hiện tại' : 'Tất cả chương trình', iconHtml: icon('tag'), layout: 'badge', tint: 'teal' }),
        metricCard({ label: 'Đang chạy', value: running, description: 'Áp cho đơn mới đủ điều kiện', iconHtml: icon('play'), layout: 'badge', tint: 'green' }),
        metricCard({ label: 'Đã tắt', value: promos.length - running, description: 'Không áp cho đơn mới', iconHtml: icon('power'), layout: 'badge', tint: 'rose' }),
        metricCard({ label: 'Tổng tiền đã giảm', value: money(promos.reduce((sum, p) => sum + (Number(p.totalDiscount) || 0), 0)), description: `${promos.reduce((sum, p) => sum + (Number(p.usageCount) || 0), 0)} lượt dùng`, iconHtml: icon('wallet'), layout: 'badge', tint: 'amber' }),
      ]) +
      `<div class="mod-filters catalog-filters">${searchField({ id: 'promo-search', placeholder: 'Tìm mã hoặc tên khuyến mãi', value: promoFilter.search })}<select id="promo-type" aria-label="Lọc theo loại"><option value="">Tất cả loại</option>${typeOptions.map(([value, label]) => `<option value="${value}" ${promoFilter.type === value ? 'selected' : ''}>${label}</option>`).join('')}</select><select id="promo-active" aria-label="Lọc theo trạng thái"><option value="">Tất cả trạng thái</option><option value="true" ${promoFilter.isActive === 'true' ? 'selected' : ''}>Đang chạy</option><option value="false" ${promoFilter.isActive === 'false' ? 'selected' : ''}>Đã tắt</option></select><button type="button" class="mod-clear" id="promo-clear" ${filtered ? '' : 'disabled'}>Xóa bộ lọc</button></div>` +
      (promos.length ? table(['Mã', 'Tên', 'Loại', 'Giá trị', 'Đơn tối thiểu', 'Hiệu lực', 'Lượt dùng / Tổng giảm', 'Trạng thái', ''], promos.map(p => `<tr><td><button type="button" class="mod-code" data-promo-open="${p.id}">${e(p.code)}</button><span class="mod-mobile-only">${e(p.name)} · ${typeLabel(p.type)} ${promoValue(p)}</span></td><td class="mod-desktop-only">${e(p.name)}</td><td class="mod-desktop-only">${typeLabel(p.type)}</td><td class="mod-desktop-only">${promoValue(p)}${p.maxDiscount ? `<span class="mod-sub">Tối đa ${money(p.maxDiscount)}</span>` : ''}</td><td class="mod-desktop-only">${money(p.minOrderAmount)}</td><td class="mod-desktop-only">${date(p.startsAt)} → ${date(p.endsAt)}</td><td class="mod-desktop-only">${p.usageCount ?? 0} / ${money(p.totalDiscount ?? 0)}</td><td>${promoStatus(p)}</td><td class="mod-actions-cell">${rowMenu([
        { action: 'promo-detail', label: 'Xem chi tiết', icon: 'eye', attrs: `data-id="${p.id}"` },
        { action: 'promo-edit', label: 'Sửa khuyến mãi', icon: 'edit', attrs: `data-id="${p.id}"` },
        { action: 'promo-toggle', label: p.isActive ? 'Tắt khuyến mãi' : 'Bật khuyến mãi', icon: 'power', danger: p.isActive, attrs: `data-id="${p.id}"` },
      ], { label: `Thao tác cho ${p.code}` })}</td></tr>`), { paged: true, compact: true }) : empty('Chưa có khuyến mãi', filtered ? 'Không có khuyến mãi khớp bộ lọc.' : 'Tạo khuyến mãi đầu tiên bằng nút ở trên.'));
    // Wire after render: the caller renders, then we attach via a microtask.
    setTimeout(() => {
      const search = document.querySelector('#promo-search'), typeSel = document.querySelector('#promo-type'), activeSel = document.querySelector('#promo-active');
      if (!search) return;
      const apply = async () => { promoFilter = { search: search.value.trim(), type: typeSel.value, isActive: activeSel.value, focus: document.activeElement === search }; reload(); };
      search.oninput = () => { clearTimeout(search._t); search._t = setTimeout(apply, 400); };
      if (promoFilter.focus) { search.focus(); search.setSelectionRange(search.value.length, search.value.length); promoFilter.focus = false; }
      typeSel.onchange = apply; activeSel.onchange = apply;
      document.querySelector('#promo-clear').onclick = () => { search.value = ''; typeSel.value = ''; activeSel.value = ''; apply(); };
      document.querySelectorAll('[data-action="new-promotion"]').forEach(b => b.onclick = () => promoForm(null));
      document.querySelectorAll('[data-action="promo-edit"]').forEach(b => b.onclick = async () => { const p = await api(`/api/promotions/${b.dataset.id}?branchId=${branchId}`); promoForm(p); });
      document.querySelectorAll('[data-action="promo-detail"],[data-promo-open]').forEach(b => b.onclick = () => goTo('promotions', b.dataset.promoOpen || b.dataset.id));
      document.querySelectorAll('[data-action="promo-toggle"]').forEach(b => b.onclick = async () => {
        const p = promos.find(x => x.id === Number(b.dataset.id)); if (!p) return;
        await togglePromotion(p);
      });
    }, 0);
    return html;
  }
  return { customers, tiers, promotions };
}

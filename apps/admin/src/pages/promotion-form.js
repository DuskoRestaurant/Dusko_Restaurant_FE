// Create / edit promotion form (fields and validation), shown with the engine's form dialog.
// Discounts are computed by the server at payment; the backend re-checks every condition.
const money = v => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(v) || 0);

export function promotionForm({ api, branchId, formModal, tiers: tiersList = [], products = [], categories = [] }, p) {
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

// Tạo / sửa khuyến mãi in four steps (StepPage): details · conditions · dates and limits · review.
// "Lưu nháp" needs only the name and keeps the promotion off; "Lưu và áp dụng" checks the whole promotion
// (the server checks again) and asks for confirmation. A published promotion saves with "Lưu thay đổi".
import { useEffect, useState } from 'react';
import { money } from '@dusko/core/api.js';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { StepPage } from '@dusko/ui/react/StepPage.jsx';
import { CheckField, Field } from '@dusko/ui/react/DialogFrame.jsx';
import { ToneBadge } from '@dusko/ui/react/components.jsx';

export const PROMO_TYPES = [['PERCENTAGE', 'Giảm % toàn đơn'], ['FIXED', 'Giảm tiền toàn đơn'], ['ITEM_PERCENTAGE', 'Giảm % món'], ['ITEM_FIXED', 'Giảm tiền món'], ['CATEGORY_PERCENTAGE', 'Giảm % nhóm món'], ['GIFT', 'Tặng món']];
const STEPS = [{ key: 'info', label: 'Thông tin' }, { key: 'rules', label: 'Điều kiện áp dụng' }, { key: 'limits', label: 'Thời gian và giới hạn' }, { key: 'review', label: 'Xem lại' }];
const day = value => value ? new Date(value).toISOString().slice(0, 10) : '';

export function promotionForm(p) {
  return {
    name: p?.name || '', code: p?.code?.startsWith('NHAP-') ? '' : p?.code || '', description: p?.description || '', type: p?.type || 'PERCENTAGE',
    value: p?.value ? String(p.value) : '', maxDiscount: p?.maxDiscount ? String(p.maxDiscount) : '', minOrderAmount: String(p?.minOrderAmount ?? 0),
    tierId: String(p?.eligibleTiers?.[0]?.tierId || ''), allowGuest: p ? Boolean(p.allowGuest) : true,
    productId: String(p?.scopes?.find(s => s.scopeType === 'PRODUCT')?.productId || ''), categoryId: String(p?.scopes?.find(s => s.scopeType === 'CATEGORY')?.categoryId || ''),
    stackingAllowed: Boolean(p?.stackingAllowed), startsAt: day(p?.startsAt), endsAt: day(p?.endsAt),
    totalLimit: p?.totalLimit ? String(p.totalLimit) : '', perCustomerLimit: p?.perCustomerLimit ? String(p.perCustomerLimit) : '',
  };
}

/** Field errors of one step; the same rules as the server. */
export function promotionErrors(step, f) {
  const errors = {};
  if (step === 0) {
    if (!f.name.trim()) errors.name = 'Nhập tên khuyến mãi';
    if (!/^[A-Z0-9_-]{2,32}$/.test(f.code.trim().toUpperCase())) errors.code = '2–32 ký tự chữ, số, - hoặc _';
    if (!(Number(f.value) > 0)) errors.value = 'Giá trị phải lớn hơn 0';
    else if (f.type === 'PERCENTAGE' && Number(f.value) > 100) errors.value = 'Giảm % không vượt quá 100';
    if (f.maxDiscount !== '' && !(Number(f.maxDiscount) > 0)) errors.maxDiscount = 'Nhập số tiền lớn hơn 0 hoặc để trống';
  }
  if (step === 1) {
    if (!(Number(f.minOrderAmount) >= 0)) errors.minOrderAmount = 'Đơn tối thiểu không hợp lệ';
    if (f.type === 'GIFT' && !f.productId) errors.productId = 'Chọn món quà tặng';
    if (f.type.startsWith('ITEM') && !f.productId) errors.productId = 'Chọn món áp dụng';
    if (f.type === 'CATEGORY_PERCENTAGE' && !f.categoryId) errors.categoryId = 'Chọn nhóm món';
  }
  if (step === 2) {
    if (f.startsAt && f.endsAt && f.startsAt > f.endsAt) errors.endsAt = 'Ngày kết thúc phải sau ngày bắt đầu';
    for (const key of ['totalLimit', 'perCustomerLimit']) if (f[key] !== '' && !(Number.isInteger(Number(f[key])) && Number(f[key]) > 0)) errors[key] = 'Nhập số nguyên lớn hơn 0 hoặc để trống';
  }
  return errors;
}

export function promotionBody(f, isDraft) {
  const scopes = [];
  if (f.productId) scopes.push({ scopeType: 'PRODUCT', productId: Number(f.productId) });
  if (f.categoryId) scopes.push({ scopeType: 'CATEGORY', categoryId: Number(f.categoryId) });
  return {
    name: f.name.trim(), ...(f.code.trim() ? { code: f.code.trim().toUpperCase() } : {}), description: f.description.trim() || null, type: f.type,
    value: Number(f.value) || 0, maxDiscount: f.maxDiscount === '' ? null : Number(f.maxDiscount), minOrderAmount: Number(f.minOrderAmount) || 0,
    startsAt: f.startsAt || null, endsAt: f.endsAt || null, totalLimit: f.totalLimit === '' ? null : Number(f.totalLimit), perCustomerLimit: f.perCustomerLimit === '' ? null : Number(f.perCustomerLimit),
    stackingAllowed: f.stackingAllowed, allowGuest: f.allowGuest, scopes, tierIds: f.tierId ? [Number(f.tierId)] : [], isDraft,
  };
}

/** id: 'new' or the promotion id; options: tiers, products, categories. */
export function PromotionPage({ engine, id }) {
  const { state } = engine, branch = state.branch;
  const [promoId, setPromoId] = useState(id === 'new' ? null : Number(id));
  const [form, setForm] = useState(() => promotionForm(null)), [draft, setDraft] = useState(true), [active, setActive] = useState(false);
  const [lists, setLists] = useState({ tiers: [], products: [], categories: [] }), [load, setLoad] = useState({ loading: true, error: '' });
  const [step, setStep] = useState(0), [reached, setReached] = useState(0);
  const [errors, setErrors] = useState({}), [error, setError] = useState(''), [busy, setBusy] = useState(''), [dirty, setDirty] = useState(false);
  useEffect(() => {
    let live = true;
    Promise.all([engine.loadPromotionOptions(), promoId ? engine.api(`/api/promotions/${promoId}?branchId=${branch}`) : null]).then(([options, p]) => {
      if (!live) return;
      setLists(options);
      if (p) { setForm(promotionForm(p)); setDraft(Boolean(p.isDraft)); setActive(Boolean(p.isActive)); setReached(STEPS.length - 1); }
      setLoad({ loading: false, error: '' });
    }).catch(failure => { if (live) setLoad({ loading: false, error: failure.message }); });
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = patch => { setForm(current => ({ ...current, ...patch })); setDirty(true); setErrors({}); setError(''); };
  const goStep = index => { setStep(index); setErrors({}); setError(''); };
  const back = async () => {
    if (dirty && !await confirmDialog({ title: 'Rời trang khi chưa lưu?', message: 'Các thay đổi chưa lưu sẽ mất.', confirmLabel: 'Rời trang', cancelLabel: 'Ở lại', tone: 'warning' })) return;
    setDirty(false); engine.goTo('promotions');
  };
  /** activate: publishing a draft also switches the promotion on; editing a switched-off one keeps it off. */
  async function persist(isDraft, activate = false) {
    const body = { ...promotionBody(form, isDraft), ...(activate ? { isActive: true } : {}) };
    const saved = promoId ? await engine.api(`/api/promotions/${promoId}?branchId=${branch}`, { method: 'PATCH', body }) : await engine.api(`/api/promotions?branchId=${branch}`, { method: 'POST', body });
    if (!promoId && saved?.id) { setPromoId(saved.id); const params = new URLSearchParams(location.search); params.set('id', `edit-${saved.id}`); history.replaceState(history.state, '', `?${params}`); }
    setDraft(isDraft); setDirty(false);
    return saved;
  }
  async function saveDraft() {
    if (!form.name.trim()) { setErrors({ name: 'Nhập tên để lưu nháp' }); setStep(0); setError('Bản nháp cần có tên khuyến mãi.'); return; }
    setBusy('draft'); setError('');
    try { await persist(true); engine.toast('Đã lưu bản nháp.', false, 'Đã lưu nháp'); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(''); }
  }
  function next() {
    const found = promotionErrors(step, form);
    if (Object.keys(found).length) { setErrors(found); setError('Kiểm tra các ô được đánh dấu.'); return; }
    setReached(current => Math.max(current, step + 1)); goStep(step + 1);
  }
  async function finish() {
    for (const index of [0, 1, 2]) { const found = promotionErrors(index, form); if (Object.keys(found).length) { setErrors(found); setStep(index); setError('Còn thiếu thông tin bắt buộc.'); return; } }
    const publishing = draft;
    if (!await confirmDialog({
      title: publishing ? 'Áp dụng khuyến mãi?' : 'Lưu thay đổi khuyến mãi?',
      message: publishing ? 'Khuyến mãi bắt đầu áp cho đơn mới đủ điều kiện.' : active ? 'Thay đổi áp dụng cho đơn mới; đơn đã áp không bị thay đổi.' : 'Khuyến mãi đang tắt; thay đổi được lưu.',
      details: [['Tên', form.name], ['Mã', form.code.toUpperCase()], ['Giá trị', form.type.includes('PERCENTAGE') ? `${form.value}%` : money(Number(form.value))], ['Hiệu lực', `${form.startsAt || 'Ngay'} → ${form.endsAt || 'Không hạn'}`]],
      confirmLabel: publishing ? 'Áp dụng' : 'Lưu thay đổi',
    })) return;
    setBusy('finish'); setError('');
    try {
      await persist(false, publishing);
      engine.toast(publishing ? 'Khuyến mãi đã được áp dụng.' : 'Đã lưu thay đổi.', false, publishing ? 'Đã áp dụng' : 'Đã lưu');
      engine.goTo('promotions');
    } catch (failure) { setError(failure.message); }
    finally { setBusy(''); }
  }
  if (load.loading) return <p className="dish-loading">Đang tải…</p>;
  if (load.error) return <div className="empty"><p>{load.error}</p><button type="button" className="btn secondary" onClick={() => engine.goTo('promotions')}>Về danh sách khuyến mãi</button></div>;
  const bind = key => ({ value: form[key], 'aria-invalid': errors[key] ? true : undefined, onChange: event => set({ [key]: event.target.value }) });
  const Err = ({ name }) => errors[name] ? <p className="ui-field__error">{errors[name]}</p> : null;
  const [statusLabel, tone] = draft ? ['Bản nháp', 'neutral'] : active ? ['Đang chạy', 'success'] : ['Đã tắt', 'warning'];
  const typeName = PROMO_TYPES.find(([value]) => value === form.type)?.[1];
  return (
    <StepPage title={promoId ? form.name || 'Sửa khuyến mãi' : 'Tạo khuyến mãi'} status={promoId ? <ToneBadge tone={tone}>{statusLabel}</ToneBadge> : null} steps={STEPS} current={step} reached={reached}
      onStep={goStep} onBack={back} onPrev={() => goStep(step - 1)} onNext={next} onDraft={draft ? saveDraft : undefined} onFinish={finish}
      finishLabel={draft ? 'Lưu và áp dụng' : 'Lưu thay đổi'} busy={busy} error={error} dirty={dirty}>
      {step === 0 ? <div className="ui-form-grid">
        <Field label="Tên khuyến mãi" required><input name="name" maxLength={120} placeholder="Giảm 10% hóa đơn tối" {...bind('name')} /><Err name="name" /></Field>
        <Field label="Mã khuyến mãi" required><input name="code" maxLength={32} placeholder="TOI10" {...bind('code')} /><Err name="code" /></Field>
        <Field label="Mô tả" wide><input name="description" maxLength={300} {...bind('description')} /></Field>
        <Field label="Loại khuyến mãi" required><select name="type" {...bind('type')}>{PROMO_TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        <Field label={form.type.includes('PERCENTAGE') ? 'Giá trị (%)' : 'Giá trị (đ)'} required><input name="value" type="number" inputMode="decimal" min={0} step="any" {...bind('value')} /><Err name="value" /></Field>
        <Field label="Giảm tối đa (đ)"><input name="maxDiscount" type="number" inputMode="numeric" min={0} step="any" placeholder="Không giới hạn" {...bind('maxDiscount')} /><Err name="maxDiscount" /></Field>
      </div> : null}
      {step === 1 ? <div className="ui-form-grid">
        <Field label="Đơn tối thiểu (đ)"><input name="minOrderAmount" type="number" inputMode="numeric" min={0} step="any" {...bind('minOrderAmount')} /><Err name="minOrderAmount" /></Field>
        <Field label="Hạng áp dụng"><select name="tierId" {...bind('tierId')}><option value="">Tất cả hạng</option>{lists.tiers.map(t => <option key={t.id} value={String(t.id)}>{t.name}</option>)}</select></Field>
        <Field label={form.type === 'GIFT' ? 'Món quà tặng' : 'Món áp dụng'} required={form.type === 'GIFT' || form.type.startsWith('ITEM')}><select name="productId" {...bind('productId')}><option value="">Không áp cho món riêng</option>{lists.products.filter(p => p.isActive).map(p => <option key={p.id} value={String(p.id)}>{`${p.name} · ${money(p.sellingPrice)}`}</option>)}</select><Err name="productId" /></Field>
        <Field label="Nhóm món áp dụng" required={form.type === 'CATEGORY_PERCENTAGE'}><select name="categoryId" {...bind('categoryId')}><option value="">Không áp cho nhóm riêng</option>{lists.categories.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}</select><Err name="categoryId" /></Field>
        <CheckField label="Áp dụng cho khách vãng lai (không có hạng)" checked={form.allowGuest} onChange={event => set({ allowGuest: event.target.checked })} />
        <CheckField label="Cho phép cộng dồn với khuyến mãi khác" checked={form.stackingAllowed} onChange={event => set({ stackingAllowed: event.target.checked })} />
      </div> : null}
      {step === 2 ? <div className="ui-form-grid">
        <Field label="Bắt đầu"><input name="startsAt" type="date" {...bind('startsAt')} /></Field>
        <Field label="Kết thúc"><input name="endsAt" type="date" {...bind('endsAt')} /><Err name="endsAt" /></Field>
        <Field label="Tổng lượt dùng tối đa"><input name="totalLimit" type="number" inputMode="numeric" min={1} placeholder="Không giới hạn" {...bind('totalLimit')} /><Err name="totalLimit" /></Field>
        <Field label="Lượt dùng mỗi khách"><input name="perCustomerLimit" type="number" inputMode="numeric" min={1} placeholder="Không giới hạn" {...bind('perCustomerLimit')} /><Err name="perCustomerLimit" /></Field>
      </div> : null}
      {step === 3 ? <div className="dish-review">
        {[[0, 'Thông tin', [['Tên', form.name || '—'], ['Mã', form.code.toUpperCase() || '—'], ['Loại', typeName], ['Giá trị', form.value ? (form.type.includes('PERCENTAGE') ? `${form.value}%` : money(Number(form.value))) : '—'], ['Giảm tối đa', form.maxDiscount ? money(Number(form.maxDiscount)) : 'Không giới hạn']]],
          [1, 'Điều kiện áp dụng', [['Đơn tối thiểu', money(Number(form.minOrderAmount) || 0)], ['Hạng', lists.tiers.find(t => String(t.id) === form.tierId)?.name || 'Tất cả hạng'], ['Món', lists.products.find(p => String(p.id) === form.productId)?.name || '—'], ['Nhóm món', lists.categories.find(c => String(c.id) === form.categoryId)?.name || '—'], ['Khách vãng lai', form.allowGuest ? 'Có' : 'Không'], ['Cộng dồn', form.stackingAllowed ? 'Có' : 'Không']]],
          [2, 'Thời gian và giới hạn', [['Bắt đầu', form.startsAt || 'Ngay khi áp dụng'], ['Kết thúc', form.endsAt || 'Không hạn'], ['Tổng lượt', form.totalLimit || 'Không giới hạn'], ['Mỗi khách', form.perCustomerLimit || 'Không giới hạn']]]]
          .map(([index, title, facts]) => <section key={title} className="dish-review__section"><div className="ui-step-section__head"><h2>{title}</h2><button type="button" className="dish-review__edit" onClick={() => goStep(index)}>Sửa</button></div><dl className="dish-review__facts">{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>)}
      </div> : null}
    </StepPage>
  );
}

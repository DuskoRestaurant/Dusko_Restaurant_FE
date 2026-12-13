// Thêm / sửa món: one page in five steps (StepPage) — dish details, recipe for one portion, cooking steps,
// options, review. Cooking steps are optional; each may point at recipe ingredients so the kitchen sees batch amounts.
// "Lưu nháp" needs only the name and keeps the dish off every menu; "Lưu và áp dụng" checks every required
// field and at least one recipe row, then asks for confirmation. Editing a dish already on the menu saves
// with "Lưu thay đổi" (also confirmed) and never turns it back into a draft.
import { useEffect, useState } from 'react';
import { money, uploadProductImage } from '@dusko/core/api.js';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { StepPage, StepSection } from '@dusko/ui/react/StepPage.jsx';
import { CheckField, Field } from '@dusko/ui/react/DialogFrame.jsx';
import { ToneBadge } from '@dusko/ui/react/components.jsx';
import { openOptionGroupDialog } from './OptionGroupDialog.jsx';
import './dish-page.css';

/** Starting stations, used only when the station list cannot be loaded (stations are managed in Cấu hình bếp). */
export const STATIONS = [['WOK_STATION', 'Bếp xào'], ['STEAM_STATION', 'Bếp hấp'], ['FRY_STATION', 'Bếp chiên'], ['BAR_STATION', 'Quầy pha chế'], ['COLD_DISH', 'Món nguội']];
export const DISH_STATUS = { DRAFT: ['Bản nháp', 'neutral'], ACTIVE: ['Đang bán', 'success'], INACTIVE: ['Ngừng bán', 'warning'] };
const STEPS = [{ key: 'info', label: 'Thông tin món' }, { key: 'recipe', label: 'Định lượng' }, { key: 'cooking', label: 'Cách nấu' }, { key: 'options', label: 'Tùy chọn' }, { key: 'review', label: 'Xem lại' }];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const amount = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });
let rowKey = 0;
const cookingRow = row => ({ key: ++rowKey, text: row?.text || '', minutes: row?.minutes == null ? '' : String(row.minutes), note: row?.note || '', ingredientIds: (row?.ingredientIds || []).map(String) });
const filledStep = row => row.text.trim() || row.minutes !== '' || row.note.trim() || row.ingredientIds.length;
const recipeRow = row => ({ key: ++rowKey, ingredientId: String(row?.ingredientId || ''), quantity: row ? String(row.quantity) : '', waste: row ? String(Number((row.wasteRate * 100).toFixed(4))) : '0' });

export function emptyDish(categories) {
  return { code: '', name: '', categoryId: String(categories[0]?.id || ''), sellingPrice: '', costPrice: '', stationType: 'WOK_STATION', prepTimeMinutes: '10', requiresPreparation: true, imageUrl: '', recipe: [recipeRow(null)], cookingSteps: [cookingRow(null)], optionGroupIds: [] };
}
export function dishForm(product) {
  return {
    code: product.code?.startsWith('NHAP-') ? '' : product.code || '', name: product.name || '', categoryId: String(product.categoryId || ''),
    sellingPrice: product.sellingPrice ? String(product.sellingPrice) : '', costPrice: product.costPrice == null ? '' : String(product.costPrice),
    stationType: product.stationType || 'WOK_STATION', prepTimeMinutes: String(product.prepTimeMinutes || 10), requiresPreparation: product.requiresPreparation !== false,
    imageUrl: product.imageUrl || '', recipe: product.recipes?.length ? product.recipes.map(recipeRow) : [recipeRow(null)], optionGroupIds: product.optionGroupIds || [],
    cookingSteps: Array.isArray(product.cookingSteps) && product.cookingSteps.length ? product.cookingSteps.map(cookingRow) : [cookingRow(null)],
  };
}

/** Field errors of one step ({} when the step is complete). Step 2 needs at least one complete recipe row. */
export function stepErrors(step, form, file) {
  const errors = {};
  if (step === 0) {
    if (!form.code.trim()) errors.code = 'Nhập mã món';
    else if (form.code.trim().length > 40) errors.code = 'Mã món tối đa 40 ký tự';
    if (!form.name.trim()) errors.name = 'Nhập tên món';
    if (!form.categoryId) errors.categoryId = 'Chọn nhóm món';
    if (!(Number(form.sellingPrice) > 0)) errors.sellingPrice = 'Giá bán phải lớn hơn 0';
    if (form.costPrice !== '' && !(Number(form.costPrice) >= 0)) errors.costPrice = 'Giá vốn không hợp lệ';
    if (!(Number.isInteger(Number(form.prepTimeMinutes)) && Number(form.prepTimeMinutes) > 0)) errors.prepTimeMinutes = 'Nhập số phút lớn hơn 0';
    if (file && (!IMAGE_TYPES.includes(file.type) || file.size > 5 * 1024 * 1024)) errors.image = 'Chỉ chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB';
  }
  if (step === 1) {
    const rows = form.recipe.filter(row => row.ingredientId || row.quantity);
    if (!rows.length) errors.recipe = 'Thêm ít nhất một nguyên liệu cho 1 suất';
    rows.forEach(row => {
      if (!row.ingredientId) errors[`row-${row.key}`] = 'Chọn nguyên liệu';
      else if (!(Number(row.quantity) > 0)) errors[`row-${row.key}`] = 'Nhập lượng lớn hơn 0';
      else if (!(Number(row.waste) >= 0 && Number(row.waste) < 100)) errors[`row-${row.key}`] = 'Hao hụt từ 0 đến dưới 100%';
    });
    const ids = rows.map(row => row.ingredientId).filter(Boolean);
    if (new Set(ids).size !== ids.length) errors.recipe = 'Mỗi nguyên liệu chỉ thêm một lần';
  }
  if (step === 2) {
    form.cookingSteps.filter(filledStep).forEach(row => {
      if (!row.text.trim()) errors[`step-${row.key}`] = 'Nhập việc cần làm';
      else if (row.minutes !== '' && !(Number(row.minutes) > 0 && Number(row.minutes) <= 240)) errors[`step-${row.key}`] = 'Thời gian từ 0 đến 240 phút';
    });
  }
  return errors;
}

/** Request body for the dish API; a draft sends only what has been filled in. */
export function dishBody(form, status) {
  const rows = form.recipe.filter(row => row.ingredientId && Number(row.quantity) > 0);
  const body = {
    name: form.name.trim(), code: form.code.trim() || null, categoryId: form.categoryId ? Number(form.categoryId) : null,
    sellingPrice: form.sellingPrice === '' ? null : Number(form.sellingPrice), costPrice: form.costPrice === '' ? null : Number(form.costPrice),
    stationType: form.stationType, prepTimeMinutes: form.prepTimeMinutes === '' ? null : Number(form.prepTimeMinutes), requiresPreparation: form.requiresPreparation,
    recipe: rows.map(row => ({ ingredientId: Number(row.ingredientId), quantity: Number(row.quantity), wasteRate: Number(row.waste || 0) / 100 })),
    optionGroupIds: form.optionGroupIds,
  };
  const inRecipe = new Set(rows.map(row => row.ingredientId));
  body.cookingSteps = form.cookingSteps.filter(row => row.text.trim()).map(row => ({
    text: row.text.trim(), minutes: row.minutes === '' ? null : Number(row.minutes), note: row.note.trim() || null,
    ingredientIds: row.ingredientIds.filter(id => inRecipe.has(id)).map(Number),
  }));
  if (status) body.status = status;
  return body;
}

/** Stations a dish can go on: the active ones, plus the dish's own station if it has been turned off since. */
const stationChoices = (stations, current) => stations.filter(s => s.isActive !== false || s.code === current);

function InfoStep({ form, set, errors, categories, stations, file, setFile }) {
  const bind = key => ({ value: form[key], 'aria-invalid': errors[key] ? true : undefined, onChange: event => set({ [key]: event.target.value }) });
  const Err = ({ name }) => errors[name] ? <p className="ui-field__error">{errors[name]}</p> : null;
  return (
    <div className="ui-form-grid dish-info">
      <Field label="Mã món" required><input name="code" maxLength={40} placeholder="MON-021" {...bind('code')} /><Err name="code" /></Field>
      <Field label="Tên món" required><input name="name" maxLength={120} placeholder="Bò lúc lắc khoai tây" {...bind('name')} /><Err name="name" /></Field>
      <Field label="Nhóm món" required><select name="categoryId" {...bind('categoryId')}><option value="">Chọn nhóm món</option>{categories.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}</select><Err name="categoryId" /></Field>
      <Field label="Trạm bếp" required><select name="stationType" {...bind('stationType')}>{stationChoices(stations, form.stationType).map(s => <option key={s.code} value={s.code}>{s.isActive === false ? `${s.name} (đã tắt)` : s.name}</option>)}</select></Field>
      <Field label="Giá bán (đ)" required><input name="sellingPrice" type="number" inputMode="numeric" min={0} step={1000} placeholder="129000" {...bind('sellingPrice')} /><Err name="sellingPrice" /></Field>
      <Field label="Giá vốn tham khảo (đ)"><input name="costPrice" type="number" inputMode="numeric" min={0} step={500} placeholder="Không bắt buộc" {...bind('costPrice')} /><Err name="costPrice" /></Field>
      <Field label="Thời gian chế biến (phút)" required><input name="prepTimeMinutes" type="number" inputMode="numeric" min={1} {...bind('prepTimeMinutes')} /><Err name="prepTimeMinutes" /></Field>
      <Field label="Ảnh món" className="ui-file">
        <span className="ui-file__control"><input className="ui-file__input" type="file" name="image" accept={IMAGE_TYPES.join(',')} onChange={event => setFile(event.target.files?.[0] || null)} />
          <span className="ui-file__button" aria-hidden="true">Chọn ảnh</span><span className={`ui-file__name${file || form.imageUrl ? '' : ' is-empty'}`}>{file?.name || (form.imageUrl ? 'Đã có ảnh · chọn để thay' : 'Chưa chọn ảnh')}</span></span>
        <Err name="image" />
      </Field>
      <CheckField label="Cần bếp chế biến" name="requiresPreparation" checked={form.requiresPreparation} onChange={event => set({ requiresPreparation: event.target.checked })} />
    </div>
  );
}

function RecipeStep({ form, set, errors, ingredients }) {
  const change = (key, patch) => set({ recipe: form.recipe.map(row => row.key === key ? { ...row, ...patch } : row) });
  const usable = ingredients.filter(i => i.isActive !== false);
  return (
    <StepSection title="Nguyên liệu cho 1 suất" action={<button type="button" className="ui-step-page__button ui-step-page__button--secondary dish-add-row" data-recipe-add="" onClick={() => set({ recipe: [...form.recipe, recipeRow(null)] })}>+ Thêm nguyên liệu</button>}>
      {!usable.length ? <p className="dish-empty">Chưa có nguyên liệu. Thêm nguyên liệu trong Kho trước.</p> : null}
      <div className="dish-recipe">{form.recipe.map(row => {
        const ingredient = usable.find(i => String(i.id) === row.ingredientId), q = Number(row.quantity), w = Number(row.waste);
        const error = errors[`row-${row.key}`];
        return (
          <div className="dish-recipe__row" key={row.key} data-recipe-row="">
            <Field label="Nguyên liệu"><select value={row.ingredientId} aria-invalid={error && !row.ingredientId ? true : undefined} onChange={event => change(row.key, { ingredientId: event.target.value })}><option value="">Chọn nguyên liệu</option>{usable.map(i => <option key={i.id} value={String(i.id)}>{`${i.name} (${i.unit})`}</option>)}</select></Field>
            <Field label={`Lượng${ingredient ? ` (${ingredient.unit})` : ''}`}><input type="number" inputMode="decimal" min="0" step="any" placeholder="0,2" value={row.quantity} aria-invalid={error && row.ingredientId ? true : undefined} onChange={event => change(row.key, { quantity: event.target.value })} /></Field>
            <Field label="Hao hụt (%)"><input type="number" inputMode="decimal" min="0" max="99.9" step="any" value={row.waste} onChange={event => change(row.key, { waste: event.target.value })} /></Field>
            <button type="button" className="dish-recipe__remove" aria-label="Xóa dòng nguyên liệu" title="Xóa" disabled={form.recipe.length === 1} onClick={() => set({ recipe: form.recipe.filter(item => item.key !== row.key) })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg></button>
            <small className={`dish-recipe__note${error ? ' is-error' : ''}`}>{error || (ingredient && q > 0 && w >= 0 && w < 100 ? `Lấy kho ${amount.format(q / (1 - w / 100))} ${ingredient.unit} mỗi suất (đã tính hao hụt)` : '')}</small>
          </div>
        );
      })}</div>
      {errors.recipe ? <p className="ui-field__error">{errors.recipe}</p> : null}
    </StepSection>
  );
}

function CookingStep({ form, set, errors, ingredients }) {
  const change = (key, patch) => set({ cookingSteps: form.cookingSteps.map(row => row.key === key ? { ...row, ...patch } : row) });
  const move = (index, by) => { const rows = [...form.cookingSteps]; [rows[index], rows[index + by]] = [rows[index + by], rows[index]]; set({ cookingSteps: rows }); };
  const recipe = form.recipe.filter(row => row.ingredientId && Number(row.quantity) > 0).map(row => ({ ...row, ingredient: ingredients.find(i => String(i.id) === row.ingredientId) })).filter(row => row.ingredient);
  const last = form.cookingSteps.length - 1;
  return (
    <StepSection title="Các bước nấu cho 1 suất" action={<button type="button" className="ui-step-page__button ui-step-page__button--secondary dish-add-row" data-cooking-add="" onClick={() => set({ cookingSteps: [...form.cookingSteps, cookingRow(null)] })}>+ Thêm bước</button>}>
      <ol className="dish-steps">{form.cookingSteps.map((row, index) => {
        const error = errors[`step-${row.key}`];
        return (
          <li className="dish-step" key={row.key} data-cooking-row="">
            <span className="dish-step__number" aria-hidden="true">{index + 1}</span>
            <div className="dish-step__body">
              <div className="dish-step__main">
                <Field label="Việc cần làm"><input maxLength={300} placeholder="Xào bò lửa lớn" value={row.text} aria-invalid={error && !row.text.trim() ? true : undefined} onChange={event => change(row.key, { text: event.target.value })} /></Field>
                <Field label="Phút"><input type="number" inputMode="decimal" min="0" max="240" step="any" placeholder="—" value={row.minutes} aria-invalid={error && row.text.trim() ? true : undefined} onChange={event => change(row.key, { minutes: event.target.value })} /></Field>
              </div>
              {recipe.length ? (
                <div className="dish-step__ingredients" role="group" aria-label={`Nguyên liệu dùng ở bước ${index + 1}`}>{recipe.map(item => {
                  const on = row.ingredientIds.includes(item.ingredientId);
                  return <button type="button" key={item.ingredientId} className={`dish-step__chip${on ? ' is-on' : ''}`} aria-pressed={on}
                    onClick={() => change(row.key, { ingredientIds: on ? row.ingredientIds.filter(id => id !== item.ingredientId) : [...row.ingredientIds, item.ingredientId] })}>{`${item.ingredient.name} ${amount.format(Number(item.quantity))} ${item.ingredient.unit}`}</button>;
                })}</div>
              ) : null}
              <Field label="Lưu ý"><input maxLength={300} placeholder="Không đảo quá tay" value={row.note} onChange={event => change(row.key, { note: event.target.value })} /></Field>
              {error ? <p className="ui-field__error">{error}</p> : null}
            </div>
            <div className="dish-step__tools">
              <button type="button" aria-label="Lên trên" title="Lên trên" disabled={index === 0} onClick={() => move(index, -1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg></button>
              <button type="button" aria-label="Xuống dưới" title="Xuống dưới" disabled={index === last} onClick={() => move(index, 1)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6" /></svg></button>
              <button type="button" aria-label="Xóa bước" title="Xóa" disabled={form.cookingSteps.length === 1} onClick={() => set({ cookingSteps: form.cookingSteps.filter(item => item.key !== row.key) })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg></button>
            </div>
          </li>
        );
      })}</ol>
    </StepSection>
  );
}

function OptionsStep({ form, set, groups, onCreate }) {
  const chosen = form.optionGroupIds;
  const toggle = id => set({ optionGroupIds: chosen.includes(id) ? chosen.filter(item => item !== id) : [...chosen, id] });
  return (
    <StepSection title="Tùy chọn khi gọi món" action={<button type="button" className="ui-step-page__button ui-step-page__button--secondary" data-option-create="" onClick={onCreate}>+ Tạo nhóm tùy chọn</button>}>
      {groups.length ? <ul className="dish-options">{groups.map(group => {
        const on = chosen.includes(group.id);
        return (
          <li key={group.id}><label className={`dish-option${on ? ' is-on' : ''}`} data-option-group={group.id}>
            <input type="checkbox" checked={on} onChange={() => toggle(group.id)} />
            <span className="dish-option__body"><b>{group.name}{on ? <small>{` · thứ tự ${chosen.indexOf(group.id) + 1}`}</small> : null}</b>
              <span className="dish-option__choices">{group.choices.map(choice => <span key={choice.id} className={choice.isDefault ? 'is-default' : ''}>{choice.name}{choice.isDefault ? ' (mặc định)' : ''}</span>)}</span></span>
          </label></li>
        );
      })}</ul> : <p className="dish-empty">Chưa có nhóm tùy chọn. Món không có tùy chọn sẽ được thêm thẳng vào giỏ.</p>}
    </StepSection>
  );
}

function ReviewStep({ form, file, categories, stations, ingredients, groups, goStep }) {
  const category = categories.find(c => String(c.id) === form.categoryId)?.name || '—';
  const rows = form.recipe.filter(row => row.ingredientId && Number(row.quantity) > 0);
  const steps = form.cookingSteps.filter(row => row.text.trim());
  const picked = form.optionGroupIds.map(id => groups.find(g => g.id === id)).filter(Boolean);
  const Section = ({ title, step, children }) => <section className="dish-review__section"><div className="ui-step-section__head"><h2>{title}</h2><button type="button" className="dish-review__edit" onClick={() => goStep(step)}>Sửa</button></div>{children}</section>;
  return (
    <div className="dish-review">
      <Section title="Thông tin món" step={0}><dl className="dish-review__facts">
        {[['Mã món', form.code || '—'], ['Tên món', form.name || '—'], ['Nhóm món', category], ['Giá bán', form.sellingPrice ? money(Number(form.sellingPrice)) : '—'], ['Giá vốn tham khảo', form.costPrice ? money(Number(form.costPrice)) : '—'],
          ['Trạm bếp', stations.find(s => s.code === form.stationType)?.name || '—'], ['Thời gian chế biến', `${form.prepTimeMinutes || '—'} phút`], ['Cách phục vụ', form.requiresPreparation ? 'Bếp chế biến' : 'Phục vụ ngay'], ['Ảnh món', file?.name || (form.imageUrl ? 'Đã có ảnh' : 'Chưa có ảnh')]]
          .map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl></Section>
      <Section title={`Định lượng · ${rows.length} nguyên liệu`} step={1}>{rows.length ? <ul className="dish-review__list">{rows.map(row => {
        const ingredient = ingredients.find(i => String(i.id) === row.ingredientId);
        return <li key={row.key}><span>{ingredient?.name || '—'}</span><b>{`${amount.format(Number(row.quantity))} ${ingredient?.unit || ''}${Number(row.waste) ? ` · hao hụt ${row.waste}%` : ''}`}</b></li>;
      })}</ul> : <p className="dish-empty">Chưa có nguyên liệu.</p>}</Section>
      <Section title={`Cách nấu · ${steps.length} bước`} step={2}>{steps.length ? <ol className="dish-review__list dish-review__steps">{steps.map((row, index) => (
        <li key={row.key}><span>{`${index + 1}. ${row.text}`}{row.note ? <small>{row.note}</small> : null}</span><b>{row.minutes !== '' ? `${row.minutes} phút` : ''}</b></li>
      ))}</ol> : <p className="dish-empty">Chưa có cách nấu.</p>}</Section>
      <Section title="Tùy chọn" step={3}>{picked.length ? <ul className="dish-review__list">{picked.map(group => <li key={group.id}><span>{group.name}</span><b>{group.choices.map(c => c.name).join(' · ')}</b></li>)}</ul> : <p className="dish-empty">Không có tùy chọn.</p>}</Section>
    </div>
  );
}

/** id: dish id, or 'new'. */
export function DishPage({ engine, id }) {
  const { state } = engine;
  const categories = state.data.categories || [];
  const [dishId, setDishId] = useState(id === 'new' ? null : Number(id));
  const [load, setLoad] = useState({ loading: true, error: '' });
  const [status, setStatus] = useState('DRAFT');
  const [form, setForm] = useState(() => emptyDish(categories));
  const [file, setFile] = useState(null);
  const [lists, setLists] = useState({ ingredients: [], groups: [], stations: STATIONS.map(([code, name]) => ({ code, name })) });
  const [step, setStep] = useState(0), [reached, setReached] = useState(0);
  const [errors, setErrors] = useState({}), [error, setError] = useState(''), [busy, setBusy] = useState(''), [dirty, setDirty] = useState(false);
  useEffect(() => {
    let live = true;
    const stationList = engine.api('/api/kds/stations').then(list => Array.isArray(list) && list.length ? list : null).catch(() => null);
    Promise.all([engine.api('/api/inventory/ingredients'), engine.api('/api/catalog/option-groups'), dishId ? engine.api(`/api/catalog/products/${dishId}/manage`) : null, stationList])
      .then(([ingredients, groups, product, stations]) => {
        if (!live) return;
        setLists(current => ({ ingredients: ingredients || [], groups: groups || [], stations: stations || current.stations }));
        const first = stations?.find(s => s.isActive !== false)?.code;
        if (!product && first && !stations.some(s => s.code === 'WOK_STATION' && s.isActive !== false)) setForm(current => ({ ...current, stationType: first }));
        if (product) { setForm(dishForm(product)); setStatus(product.status || (product.isActive ? 'ACTIVE' : 'INACTIVE')); setReached(STEPS.length - 1); }
        setLoad({ loading: false, error: '' });
      })
      .catch(failure => { if (live) setLoad({ loading: false, error: failure.message }); });
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const set = patch => { setForm(current => ({ ...current, ...patch })); setDirty(true); setErrors({}); setError(''); };
  const goStep = index => { setStep(index); setErrors({}); setError(''); window.scrollTo?.({ top: 0 }); };
  const back = async () => {
    if (dirty && !await confirmDialog({ title: 'Rời trang khi chưa lưu?', message: 'Các thay đổi chưa lưu sẽ mất.', confirmLabel: 'Rời trang', cancelLabel: 'Ở lại', tone: 'warning' })) return;
    setDirty(false); engine.goTo('catalog');
  };
  const draft = status === 'DRAFT';
  async function persist(nextStatus) {
    const body = dishBody(form, nextStatus);
    const result = dishId ? await engine.api(`/api/catalog/products/${dishId}`, { method: 'PATCH', body }) : await engine.api('/api/catalog/products', { method: 'POST', body });
    const savedId = result?.id ?? dishId;
    if (file && savedId) { await uploadProductImage(savedId, file, state.token); setFile(null); }
    if (!dishId && savedId) { setDishId(savedId); const params = new URLSearchParams(location.search); params.set('id', String(savedId)); history.replaceState(history.state, '', `?${params}`); }
    if (result?.code) setForm(current => ({ ...current, code: result.code.startsWith('NHAP-') ? current.code : result.code }));
    setStatus(result?.status || nextStatus || status); setDirty(false);
    return result;
  }
  async function saveDraft() {
    if (!form.name.trim()) { setErrors({ name: 'Nhập tên món để lưu nháp' }); setStep(0); setError('Bản nháp cần có tên món.'); return; }
    setBusy('draft'); setError('');
    try { await persist('DRAFT'); engine.toast('Đã lưu bản nháp.', false, 'Đã lưu nháp'); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(''); }
  }
  function next() {
    const found = stepErrors(step, form, file);
    if (Object.keys(found).length) { setErrors(found); setError('Kiểm tra các ô được đánh dấu.'); return; }
    const target = step + 1; setReached(current => Math.max(current, target)); goStep(target);
  }
  async function finish() {
    for (const index of [0, 1, 2]) {
      const found = stepErrors(index, form, file);
      if (Object.keys(found).length) { setErrors(found); setStep(index); setError('Còn thiếu thông tin bắt buộc.'); return; }
    }
    const rows = form.recipe.filter(row => row.ingredientId && Number(row.quantity) > 0).length;
    const options = form.optionGroupIds.map(gid => lists.groups.find(g => g.id === gid)?.name).filter(Boolean);
    const publishing = draft;
    const accepted = await confirmDialog({
      title: publishing ? 'Áp dụng món lên thực đơn?' : 'Lưu thay đổi món?',
      message: publishing ? 'Món sẽ hiện ngay trên thực đơn khách và app nhân viên.' : status === 'ACTIVE' ? 'Thay đổi áp dụng ngay cho các lượt gọi món mới.' : 'Món đang ngừng bán; thay đổi được lưu, món chưa hiện trên thực đơn.',
      details: [['Món', form.name], ['Giá bán', money(Number(form.sellingPrice))], ['Nguyên liệu', `${rows} nguyên liệu`], ['Cách nấu', `${form.cookingSteps.filter(row => row.text.trim()).length} bước`], ['Tùy chọn', options.join(', ') || 'Không có']],
      confirmLabel: publishing ? 'Áp dụng' : 'Lưu thay đổi',
    });
    if (!accepted) return;
    setBusy('finish'); setError('');
    try {
      await persist(publishing ? 'ACTIVE' : undefined);
      engine.toast(publishing ? 'Món đã lên thực đơn.' : 'Đã lưu thay đổi.', false, publishing ? 'Đã áp dụng món' : 'Đã lưu');
      engine.goTo('catalog');
    } catch (failure) { setError(failure.message); }
    finally { setBusy(''); }
  }
  const createGroup = () => openOptionGroupDialog({ request: engine.api, onSaved: group => { setLists(current => ({ ...current, groups: [...current.groups, group].sort((a, b) => a.name.localeCompare(b.name, 'vi')) })); set({ optionGroupIds: [...form.optionGroupIds, group.id] }); } });
  const [label, tone] = DISH_STATUS[status] || DISH_STATUS.DRAFT;
  const title = dishId ? (form.name || 'Sửa món') : 'Thêm món';
  if (load.loading) return <p className="dish-loading">Đang tải…</p>;
  if (load.error) return <div className="empty"><p>{load.error}</p><button type="button" className="btn secondary" onClick={() => engine.goTo('catalog')}>Về danh sách món</button></div>;
  return (
    <StepPage title={title} status={dishId ? <ToneBadge tone={tone}>{label}</ToneBadge> : null} steps={STEPS} current={step} reached={reached} onStep={goStep}
      onBack={back} onPrev={() => goStep(step - 1)} onNext={next} onDraft={draft ? saveDraft : undefined} onFinish={finish}
      finishLabel={draft ? 'Lưu và áp dụng' : 'Lưu thay đổi'} busy={busy} error={error} dirty={dirty}>
      {step === 0 ? <InfoStep form={form} set={set} errors={errors} categories={categories} stations={lists.stations} file={file} setFile={value => { setFile(value); setDirty(true); }} /> : null}
      {step === 1 ? <RecipeStep form={form} set={set} errors={errors} ingredients={lists.ingredients} /> : null}
      {step === 2 ? <CookingStep form={form} set={set} errors={errors} ingredients={lists.ingredients} /> : null}
      {step === 3 ? <OptionsStep form={form} set={set} groups={lists.groups} onCreate={createGroup} /> : null}
      {step === 4 ? <ReviewStep form={form} file={file} categories={categories} stations={lists.stations} ingredients={lists.ingredients} groups={lists.groups} goStep={goStep} /> : null}
    </StepPage>
  );
}

import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { dishBody, dishForm, DishPage, emptyDish, stepErrors } from './DishPage.jsx';
import { optionGroupBody } from './OptionGroupDialog.jsx';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; this.dispatchEvent(new Event('close')); };
});
afterEach(() => { cleanup(); document.body.innerHTML = ''; });
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
const categories = [{ id: 3, name: 'Món chính' }];

test('step 1 needs code, name, group, a positive price and prep time; step 2 needs one complete recipe row', () => {
  const form = emptyDish(categories);
  expect(Object.keys(stepErrors(0, form))).toEqual(['code', 'name', 'sellingPrice']);
  const filled = { ...form, code: 'MON-1', name: 'Bò lúc lắc', sellingPrice: '129000' };
  expect(stepErrors(0, filled)).toEqual({});
  expect(stepErrors(0, filled, { type: 'image/gif', size: 10 })).toEqual({ image: 'Chỉ chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB' });
  expect(stepErrors(1, filled)).toEqual({ recipe: 'Thêm ít nhất một nguyên liệu cho 1 suất' });
  const row = filled.recipe[0];
  expect(Object.values(stepErrors(1, { ...filled, recipe: [{ ...row, ingredientId: '7' }] }))).toEqual(['Nhập lượng lớn hơn 0']);
  expect(stepErrors(1, { ...filled, recipe: [{ ...row, ingredientId: '7', quantity: '0.2' }] })).toEqual({});
  expect(stepErrors(1, { ...filled, recipe: [{ ...row, ingredientId: '7', quantity: '0.2' }, { ...row, key: 99, ingredientId: '7', quantity: '1' }] }).recipe).toBe('Mỗi nguyên liệu chỉ thêm một lần');
});

test('the request body converts waste to a rate, drops empty rows and keeps the option order', () => {
  const form = { ...emptyDish(categories), code: ' MON-1 ', name: 'Bò', sellingPrice: '129000', optionGroupIds: [5, 2] };
  form.recipe = [{ key: 1, ingredientId: '7', quantity: '0.2', waste: '20' }, { key: 2, ingredientId: '', quantity: '', waste: '0' }];
  expect(dishBody(form, 'ACTIVE')).toEqual({ name: 'Bò', code: 'MON-1', categoryId: 3, sellingPrice: 129000, costPrice: null, stationType: 'WOK_STATION', prepTimeMinutes: 10, requiresPreparation: true,
    recipe: [{ ingredientId: 7, quantity: 0.2, wasteRate: 0.2 }], optionGroupIds: [5, 2], cookingSteps: [], status: 'ACTIVE' });
  // Steps without text are dropped; ingredients no longer in the recipe are dropped from a step.
  form.cookingSteps = [{ key: 3, text: ' Ướp bò ', minutes: '10', note: '', ingredientIds: ['7', '9'] }, { key: 4, text: '', minutes: '', note: '', ingredientIds: [] }];
  expect(dishBody(form).cookingSteps).toEqual([{ text: 'Ướp bò', minutes: 10, note: null, ingredientIds: [7] }]);
  expect(stepErrors(2, { ...form, cookingSteps: [{ key: 5, text: '', minutes: '', note: 'Lửa lớn', ingredientIds: [] }] })).toEqual({ 'step-5': 'Nhập việc cần làm' });
  expect(stepErrors(2, form)).toEqual({});
  expect(dishForm({ code: 'A', cookingSteps: [{ text: 'Xào', minutes: 2, note: null, ingredientIds: [7] }] }).cookingSteps).toMatchObject([{ text: 'Xào', minutes: '2', note: '', ingredientIds: ['7'] }]);
  // A draft's placeholder code is not shown as the dish code.
  expect(dishForm({ code: 'NHAP-AB12', name: 'Nháp', recipes: [] }).code).toBe('');
});

test('an option group needs a name, 2–8 distinct choices and exactly one default', () => {
  const row = (name, isDefault = false) => ({ key: name, name, isDefault });
  expect(optionGroupBody('', [row('A'), row('B')]).error).toBe('Nhập tên nhóm tùy chọn');
  expect(optionGroupBody('Độ cay', [row('A'), row(' ')]).error).toBe('Nhóm cần ít nhất 2 mức');
  expect(optionGroupBody('Độ cay', [row('Vừa'), row('vừa')]).error).toBe('Các mức không được trùng tên');
  expect(optionGroupBody(' Độ cay ', [row('Không cay'), row('Vừa', true)]).body).toEqual({ name: 'Độ cay', choices: [{ name: 'Không cay', isDefault: false }, { name: 'Vừa', isDefault: true }] });
});

test('a new dish saves a draft with only its name, then publishes after every step is complete', async () => {
  const calls = [];
  const api = vi.fn(async (path, init = {}) => {
    calls.push([init.method || 'GET', path, init.body]);
    if (path === '/api/inventory/ingredients') return [{ id: 7, name: 'Bò thăn', unit: 'kg' }, { id: 8, name: 'Hành', unit: 'kg', isActive: false }];
    if (path === '/api/catalog/option-groups') return [{ id: 5, name: 'Độ chín', choices: [{ id: 1, name: 'Tái' }, { id: 2, name: 'Vừa', isDefault: true }] }];
    if (path === '/api/catalog/products' && init.method === 'POST') return { id: 41, code: 'NHAP-1234', status: 'DRAFT' };
    if (path === '/api/catalog/products/41') return { id: 41, code: 'MON-41', status: 'ACTIVE' };
    if (path === '/api/kds/stations') return [{ code: 'WOK_STATION', name: 'Bếp xào', isActive: true }, { code: 'ST_GRILL', name: 'Bếp nướng', isActive: true }, { code: 'COLD_DISH', name: 'Món nguội', isActive: false }];
    return {};
  });
  const confirm = await import('@dusko/ui/components/confirm-dialog.js');
  const confirmSpy = vi.spyOn(confirm, 'confirmDialog');
  const engine = { state: { data: { categories }, token: 't', branch: 1 }, api, toast: vi.fn(), goTo: vi.fn(), access: () => true };
  const { container } = render(<DishPage engine={engine} id="new" />);
  await settle();
  const input = name => container.querySelector(`[name=${name}]`);
  // Stations come from Cấu hình bếp; a turned-off station is not offered for a new dish.
  expect([...input('stationType').options].map(o => o.textContent)).toEqual(['Bếp xào', 'Bếp nướng']);
  const click = async selector => { await act(async () => { fireEvent.click(container.querySelector(selector)); }); await settle(); };
  // Draft without a name is refused; with a name it is saved.
  await click('[data-step-draft]');
  expect(container.querySelector('[role=alert]').textContent).toBe('Bản nháp cần có tên món.');
  fireEvent.change(input('name'), { target: { value: 'Bò lúc lắc' } });
  await click('[data-step-draft]');
  expect(calls.find(call => call[0] === 'POST')[2]).toMatchObject({ name: 'Bò lúc lắc', status: 'DRAFT', code: null, recipe: [] });
  // Next is blocked until step 1 is complete.
  await click('[data-step-next=next]');
  expect(container.querySelector('[data-step=info]').closest('li').getAttribute('aria-current')).toBe('step');
  fireEvent.change(input('code'), { target: { value: 'MON-41' } });
  fireEvent.change(input('sellingPrice'), { target: { value: '129000' } });
  await click('[data-step-next=next]');
  // Only active ingredients can be picked.
  expect([...container.querySelectorAll('[data-recipe-row] select option')].map(o => o.textContent)).toEqual(['Chọn nguyên liệu', 'Bò thăn (kg)']);
  fireEvent.change(container.querySelector('[data-recipe-row] select'), { target: { value: '7' } });
  fireEvent.change(container.querySelectorAll('[data-recipe-row] input')[0], { target: { value: '0.2' } });
  expect(container.querySelector('.dish-recipe__note').textContent).toBe('Lấy kho 0,2 kg mỗi suất (đã tính hao hụt)');
  await click('[data-step-next=next]');
  // Cooking steps: the recipe ingredients are offered as chips with the amount for one portion.
  fireEvent.change(container.querySelector('[data-cooking-row] input'), { target: { value: 'Xào bò lửa lớn' } });
  const chip = container.querySelector('.dish-step__chip');
  expect(chip.textContent).toBe('Bò thăn 0,2 kg');
  fireEvent.click(chip);
  await click('[data-step-next=next]');
  fireEvent.click(container.querySelector('[data-option-group="5"] input'));
  await click('[data-step-next=next]');
  expect(container.querySelector('.dish-review').textContent).toMatch(/Độ chín/);
  expect(container.querySelector('.dish-review__steps').textContent).toMatch(/1\. Xào bò lửa lớn/);
  confirmSpy.mockResolvedValueOnce(true);
  await click('[data-step-next=finish]');
  expect(confirmSpy.mock.calls[0][0]).toMatchObject({ title: 'Áp dụng món lên thực đơn?', confirmLabel: 'Áp dụng' });
  expect(calls.find(call => call[0] === 'PATCH')).toEqual(['PATCH', '/api/catalog/products/41', expect.objectContaining({ status: 'ACTIVE', code: 'MON-41', recipe: [{ ingredientId: 7, quantity: 0.2, wasteRate: 0 }], optionGroupIds: [5], cookingSteps: [{ text: 'Xào bò lửa lớn', minutes: null, note: null, ingredientIds: [7] }] })]);
  expect(engine.goTo).toHaveBeenCalledWith('catalog');
});

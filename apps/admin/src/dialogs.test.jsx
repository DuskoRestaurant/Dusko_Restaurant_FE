import { act, cleanup, fireEvent, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, test, vi } from 'vitest';
import { IngredientPlan, openFormDialog, openRecipeDialog } from './dialogs.jsx';

afterEach(() => { cleanup(); document.body.innerHTML = ''; });
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { if (this.open) { this.open = false; this.dispatchEvent(new Event('close')); } };
}
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });

// Moved from tests/ai-workflow.test.js (same assertions) when the plan became a React component.
test('purchase calculation shows saved quantities and escapes ingredient names', () => {
  const plan = renderToStaticMarkup(<IngredientPlan rows={[{ ingredient: { name: '<script>bad</script>', unit: 'kg' }, grossDemand: 12, currentStock: 11, safetyStock: 2, suggestedOrderQty: 3, approvedByUser: false }]} />);
  expect(plan).toMatch(/1 nguyên liệu cần bổ sung/); expect(plan).toMatch(/Chờ xem xét/); expect(plan).not.toMatch(/<script>/);
  expect(plan).toMatch(/12 nhu cầu \+ 2 tồn an toàn − 11 tồn khả dụng/);
});

test('the form dialog uses the shared frame, shows a save error and closes after saving', async () => {
  const onSaved = vi.fn();
  let fail = true;
  const submit = vi.fn(async values => { if (fail) throw Error('Tên đã tồn tại.'); return values; });
  act(() => { openFormDialog('Sửa bàn', [{ key: 'tableName', label: 'Tên bàn', value: 'B1', required: true }, { key: 'zone', label: 'Khu', value: 2, options: [{ value: 1, label: 'Trong nhà' }, { value: 2, label: 'Sân vườn' }] }, { key: 'isActive', label: 'Đang dùng', value: true, type: 'checkbox' }], submit, { description: 'Mô tả', submitLabel: 'Lưu bàn', onSaved }); });
  const dialog = document.querySelector('dialog.admin-dialog');
  expect(dialog.getAttribute('aria-label')).toBe('Sửa bàn');
  expect(dialog.querySelector('.ui-dialog__title').textContent).toBe('Sửa bàn');
  expect(dialog.querySelector('.form-help').textContent).toBe('Mô tả');
  expect(dialog.querySelector('select[name=zone]').value).toBe('2');
  expect(dialog.querySelector('.check-field input[name=isActive]').checked).toBe(true);
  expect(dialog.querySelector('form.manage-form .ui-dialog__footer button[type=submit]').textContent).toBe('Lưu bàn');
  expect(dialog.querySelector('[data-confirm=cancel]').textContent).toBe('Hủy');
  fireEvent.submit(dialog.querySelector('form'));
  await settle();
  expect(submit).toHaveBeenCalledWith({ tableName: 'B1', zone: '2', isActive: 'on' });
  const error = dialog.querySelector('.ui-dialog__error');
  expect(error.hidden).toBe(false); expect(error.textContent).toBe('Tên đã tồn tại.');
  fail = false;
  fireEvent.submit(dialog.querySelector('form'));
  await settle();
  expect(onSaved).toHaveBeenCalledWith({ tableName: 'B1', zone: '2', isActive: 'on' });
  await waitFor(() => expect(document.querySelector('dialog.admin-dialog')).toBeNull());
});

test('the recipe dialog previews waste, adds and removes rows and saves the entries', async () => {
  const request = vi.fn(async () => ({}));
  const onSaved = vi.fn();
  const ingredients = [{ id: 1, name: 'Thịt bò', unit: 'kg' }, { id: 2, name: 'Hành', unit: 'kg' }];
  act(() => { openRecipeDialog({ product: { id: 9, name: 'Bò lúc lắc' }, recipe: [{ ingredientId: 1, quantity: 0.2, wasteRate: 0.2 }], ingredients, editable: true, request, onSaved }); });
  const dialog = document.querySelector('dialog.admin-dialog');
  expect(dialog.querySelector('h2.ui-dialog__title').textContent).toBe('Định lượng · Bò lúc lắc');
  expect(dialog.querySelector('.recipe-ingredient').value).toBe('1');
  expect(dialog.querySelector('.recipe-waste').value).toBe('20');
  expect(dialog.querySelector('.recipe-preview').textContent).toBe('Kho cần 0,25 kg cho mỗi suất, đã tính hao hụt.');
  fireEvent.click(dialog.querySelector('[data-action=recipe-add]'));
  expect(dialog.querySelectorAll('.recipe-row')).toHaveLength(2);
  expect(dialog.querySelectorAll('.recipe-preview')[1].textContent).toBe('Chọn nguyên liệu và nhập định lượng thực tế.');
  fireEvent.click(dialog.querySelectorAll('.recipe-remove')[1]);
  expect(dialog.querySelectorAll('.recipe-row')).toHaveLength(1);
  fireEvent.click(dialog.querySelector('[data-action=recipe-save]'));
  await settle();
  expect(request).toHaveBeenCalledWith('/api/catalog/products/9/recipe', { method: 'PUT', body: { items: [{ ingredientId: 1, quantity: 0.2, wasteRate: 0.2 }] } });
  expect(onSaved).toHaveBeenCalled();
});

test('a read-only recipe disables every field and offers no save', () => {
  act(() => { openRecipeDialog({ product: { id: 9, name: 'Bò' }, recipe: [{ ingredientId: 1, quantity: 0.2, wasteRate: 0 }], ingredients: [{ id: 1, name: 'Bò', unit: 'kg' }], editable: false, request: vi.fn(), onSaved: vi.fn() }); });
  const dialog = document.querySelector('dialog.admin-dialog');
  expect([...dialog.querySelectorAll('select, input')].every(el => el.disabled)).toBe(true);
  expect(dialog.querySelector('[data-action=recipe-save], [data-action=recipe-add], .recipe-remove')).toBeNull();
  expect(dialog.querySelector('[data-confirm=cancel]').textContent).toBe('Đóng');
});

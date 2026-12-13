import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { DishDialog } from './DishDialog.jsx';
import { CartLines } from './CartPanel.jsx';
import { customerCartGroups } from './customer-cart-lines.js';

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function () { this.open = true; };
  HTMLDialogElement.prototype.close ??= function () { this.open = false; this.dispatchEvent(new Event('close')); };
  window.matchMedia ??= () => ({ matches: false });
});
afterEach(cleanup);
const product = { id: 4, name: 'Bò lúc lắc', sellingPrice: 129000, canOrder: true, maxOrderQuantity: 20, options: [
  { id: 1, name: 'Độ chín', choices: [{ id: 10, name: 'Tái' }, { id: 11, name: 'Vừa', isDefault: true }] },
  { id: 2, name: 'Độ cay', choices: [{ id: 20, name: 'Không cay', isDefault: true }, { id: 21, name: 'Ít cay' }] },
] };

test('the dish popup starts on each default and sends the picks with the dish', async () => {
  const add = vi.fn(async () => true);
  const { container } = render(<DishDialog detail={{ key: 1, product, max: 20 }} api="" canAdd add={add} onClosed={() => {}} />);
  const checked = () => [...container.querySelectorAll('[data-option-group] input:checked')].map(input => input.parentElement.textContent);
  expect(checked()).toEqual(['Vừa', 'Không cay']);
  fireEvent.click(container.querySelector('[data-option-group="1"] input[value="10"]'));
  expect(checked()).toEqual(['Tái', 'Không cay']);
  expect(container.querySelector('label[for=guest-detail-note]').textContent).toMatch(/^Ghi chú khác/);
  await act(async () => { fireEvent.submit(container.querySelector('#guest-detail-form')); });
  expect(add).toHaveBeenCalledWith(4, 1, '', [{ groupId: 1, choiceId: 10 }, { groupId: 2, choiceId: 20 }]);
});

test('lines with options stay apart from combos and show their picks', () => {
  const entries = [
    { productId: 4, name: 'Bò lúc lắc', quantity: 1, sellingPrice: 129000, optionKey: '1:10,2:20', optionLabel: 'Tái · Không cay', canOrder: true, maxOrderQuantity: 9 },
    { productId: 4, name: 'Bò lúc lắc', quantity: 1, sellingPrice: 129000, optionKey: '', canOrder: true, maxOrderQuantity: 9 },
    { productId: 5, name: 'Trà đào', quantity: 1, sellingPrice: 39000, optionKey: '', canOrder: true, maxOrderQuantity: 9 },
  ];
  const grouped = customerCartGroups(entries, [{ key: '4-5', quantity: 1, price: 150000 }]);
  expect(grouped.combos).toHaveLength(1);
  expect(grouped.items.map(item => item.optionKey)).toEqual(['1:10,2:20']);
  const plus = vi.fn();
  const { container } = render(<CartLines entries={entries} actions={{ onPlus: plus }} />);
  expect(container.querySelector('.guest-cart-options').textContent).toBe('Tái · Không cay');
  fireEvent.click(container.querySelector('[data-line="4|1:10,2:20"] [data-cart-plus]'));
  expect(plus).toHaveBeenCalledWith(expect.objectContaining({ productId: 4, optionKey: '1:10,2:20' }));
});

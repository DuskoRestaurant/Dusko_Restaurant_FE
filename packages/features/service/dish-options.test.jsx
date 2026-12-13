import { expect, test, vi } from 'vitest';

vi.mock('@dusko/core/live-updates.js', () => ({ watchChanges: () => () => {} }));
const { createServiceStore, dishName, lineProductId } = await import('./service-store.js');

test('staff basket keeps one line per set of picks and labels it', () => {
  const products = [{ id: 4, name: 'Bò lúc lắc', sellingPrice: 129000, isActive: true, canOrder: true, options: [{ id: 1, name: 'Độ chín', choices: [{ id: 10, name: 'Tái' }, { id: 11, name: 'Vừa' }] }] }];
  const store = createServiceStore({ request: vi.fn(async () => []), role: 'WAITER', userId: 'u', branchId: 1, initialData: { tables: [], products }, toast: { error() {}, info() {}, warning() {} }, storage: { getItem: () => null, setItem() {}, removeItem() {} } });
  store.actions.addWithOptions(4, [{ groupId: 1, choiceId: 10 }], 2);
  store.actions.addWithOptions(4, [{ groupId: 1, choiceId: 11 }]);
  store.actions.addWithOptions(4, [{ groupId: 1, choiceId: 10 }]);
  const s = store.getState();
  expect([...s.cart]).toEqual([['4|1:10', 3], ['4|1:11', 1]]);
  expect(s.choices.get('4|1:10').label).toBe('Tái');
  store.actions.change('4|1:11', -1);
  expect([...store.getState().cart.keys()]).toEqual(['4|1:10']);
  expect(lineProductId('4|1:10')).toBe(4);
  expect(lineProductId(7)).toBe(7);
  expect(dishName({ product: { name: 'Bò' }, options: [{ choice: 'Tái' }, { choice: 'Ít cay' }] })).toBe('Bò (Tái · Ít cay)');
  expect(dishName({ product: { name: 'Bò' } })).toBe('Bò');
});

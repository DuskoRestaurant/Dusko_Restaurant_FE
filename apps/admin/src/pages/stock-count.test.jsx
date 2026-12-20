// Stock count tab: the difference and its percentage follow the typed count; a large one needs a reason.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { InventoryPage } from './InventoryPage.jsx';

afterEach(cleanup);
const sheet = { branchId: 1, thresholdPercent: 5, items: [{ ingredientId: 7, name: 'Thịt bò', unit: 'g', expected: 2700, committed: 0, received: 1000, used: 300, wasted: 0, restored: 0, adjusted: 0, previousCountAt: '2026-12-20T01:00:00Z' }] };

function page(api) {
  const engine = { state: { branch: 1, branches: [{ id: 1, name: 'Q1' }], data: { ingredients: [], history: [] }, inventoryTab: 'count' }, access: () => true, api, toast: vi.fn() };
  return { engine, ...render(<InventoryPage engine={engine} />) };
}

test('a difference past the threshold asks for a reason before the count can be saved', async () => {
  const calls = [];
  const api = vi.fn(async (path, init) => { calls.push({ path, body: init?.body }); if (path.includes('/counts/sheet')) return sheet; if (path.startsWith('/api/inventory/counts?')) return []; return { countId: 3, flagged: 1 }; });
  const { container } = page(api);
  const input = await screen.findByLabelText('Số đếm Thịt bò');
  fireEvent.change(input, { target: { value: '2400' } });
  expect(container.querySelector('.count-diff.is-flagged').textContent).toBe('−300 g (11,11%)'.replace('−', '-'));
  const save = container.querySelector('[data-action="count-save"]');
  expect(save.disabled).toBe(true);
  fireEvent.change(container.querySelector('[data-count-reason="7"]'), { target: { value: 'Tủ lạnh hỏng' } });
  expect(save.disabled).toBe(false);
  fireEvent.click(save);
  await vi.waitFor(() => expect(calls.some(c => c.path === '/api/inventory/counts')).toBe(true));
  expect(calls.find(c => c.path === '/api/inventory/counts').body).toEqual({ branchId: 1, note: '', lines: [{ ingredientId: 7, counted: 2400, reason: 'Tủ lạnh hỏng' }] });
});

test('a small difference needs no reason', async () => {
  const api = vi.fn(async path => (path.includes('/counts/sheet') ? sheet : []));
  const { container } = page(api);
  fireEvent.change(await screen.findByLabelText('Số đếm Thịt bò'), { target: { value: '2650' } });
  expect(container.querySelector('[data-count-reason]')).toBeNull();
  expect(container.querySelector('[data-action="count-save"]').disabled).toBe(false);
});

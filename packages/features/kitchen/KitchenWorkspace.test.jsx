import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('@dusko/core/live-updates.js', () => ({ watchChanges: () => () => {} }));
const { KitchenWorkspace } = await import('./KitchenWorkspace.jsx');
afterEach(cleanup);

test('shows the board, advances a batch through the columns and keeps it in the done column', async () => {
  let batches = [{ id: 7, batchCode: 'BEP-007', status: 'SCHEDULED', stationType: 'WOK_STATION', totalQuantity: 2, scheduledTime: new Date(Date.now() - 61 * 60000).toISOString(),
    product: { name: 'Cơm chiên', recipes: [{ quantity: 0.2, wasteRate: 0.2, ingredient: { id: 1, name: 'Gạo', unit: 'kg' } }],
      cookingSteps: [{ text: 'Đảo cơm lửa lớn', minutes: 3, note: 'Không để cháy', ingredientIds: [1] }] },
    orderItems: [{ id: 1, quantity: 1, note: 'Ít cay', order: { table: { tableName: 'Bàn 01' } } }, { id: 2, quantity: 1, order: { table: { tableName: 'Bàn 04' } } },
      { id: 3, quantity: 1, note: 'Không hành', order: { table: null, orderCode: 'vnp-78ba2320' } }] }];
  const calls = [];
  const request = vi.fn(async (path, options = {}) => {
    calls.push([options.method || 'GET', path, options.body]);
    if (path.startsWith('/api/kds/batches?')) return batches;
    if (path === '/api/kds/branches/1/operating-policy') return { stationSlots: { WOK_STATION: 2, STEAM_STATION: 1, FRY_STATION: 1, BAR_STATION: 1, COLD_DISH: 1 } };
    if (path === '/api/kds/batches/7/status') { batches = batches.map(b => ({ ...b, status: options.body.status })).filter(b => b.status !== 'COMPLETED'); return {}; }
    const error = Object.assign(Error('not found'), { status: 404 }); throw error;
  });
  const { container } = render(<KitchenWorkspace request={request} branchId={1} pollMs={60000} />);
  await act(async () => {});
  const card = () => container.querySelector('[data-batch="7"]');
  expect(screen.getByText(/Cơm chiên/)).toBeTruthy();
  expect(card().closest('[data-column]').dataset.column).toBe('SCHEDULED');
  // The card shows only dish, portions, the first note and the timer; details open in a popup.
  expect(card().querySelector('.kb-card__qty').textContent).toBe('×2');
  expect(card().querySelector('.kb-card__note').textContent).toBe('⚠Bàn 01: Ít cay +1');
  expect(card().querySelector('.kb-card__tables')).toBeNull();
  expect(card().querySelector('[data-ingredients]')).toBeNull();
  expect(card().querySelector('.kb-card__timer').textContent).toBe('Chờ 1 giờ 1 phút · chờ lâu');
  expect(card().classList.contains('is-stale')).toBe(true);
  await act(async () => { fireEvent.click(card().querySelector('.kb-card__open')); });
  const detail = document.querySelector('dialog.kb-detail');
  expect(detail.querySelector('h2').textContent).toBe('Cơm chiên');
  expect([...detail.querySelectorAll('.kb-detail__portions li')].map(li => li.textContent)).toEqual(['Bàn 011 phần⚠Ít cay', 'Bàn 041 phần', 'Mang đi #23201 phần⚠Không hành']);
  // 0,2 kg × 2 suất = 0,4 kg; lấy kho 0,4 ÷ (1 − 0,2) = 0,5 kg.
  expect(detail.querySelector('[data-ingredients]').textContent).toBe('Gạo0,4 kglấy kho 0,5 kg');
  expect(detail.querySelector('.kb-detail__steps').textContent).toBe('1. Đảo cơm lửa lớn · 3 phútGạo 0,4 kg⚠Không để cháy');
  await act(async () => { fireEvent.click(detail.querySelector('.kb-detail__steps input')); });
  expect(detail.querySelector('.kb-detail__steps li').classList.contains('is-done')).toBe(true);
  expect(container.querySelector('[data-station="WOK_STATION"]').textContent).toMatch(/Bếp xào0\/2chờ 1/);
  expect(container.querySelector('[data-kw-sync]').textContent).toMatch(/^Đã cập nhật · Lần cuối/);
  expect(container.querySelector('[data-kw-settings]')).toBeNull();

  await act(async () => { fireEvent.click(card().querySelector('[data-next="COOKING"]')); });
  await act(async () => {});
  expect(calls).toContainEqual(['PATCH', '/api/kds/batches/7/status', { branchId: 1, status: 'COOKING' }]);
  expect(card().closest('[data-column]').dataset.column).toBe('COOKING');
  expect(container.querySelector('[data-station="WOK_STATION"]').textContent).toMatch(/1\/2/);
  await act(async () => { fireEvent.click(card().querySelector('[data-next="COMPLETED"]')); });
  await act(async () => {});
  expect(card().closest('[data-column]').dataset.column).toBe('COMPLETED');
  expect(card().querySelector('.kb-card__action')).toBeNull();
  expect(card().querySelector('.kb-card__tables').textContent).toBe('Bàn 01: 1 phần · Bàn 04: 1 phần · Mang đi #2320: 1 phần');

  fireEvent.click(container.querySelector('[data-station="FRY_STATION"]'));
  expect(card()).toBeNull();
  expect(localStorage.getItem('dusko-kitchen-station')).toBe('FRY_STATION');
  localStorage.removeItem('dusko-kitchen-station');
});

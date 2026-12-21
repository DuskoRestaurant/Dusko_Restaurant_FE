import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('@dusko/core/live-updates.js', () => ({ watchChanges: () => () => {} }));
const { KitchenWorkspace } = await import('./KitchenWorkspace.jsx');
afterEach(cleanup);

test('shows the board, advances a batch through the columns and keeps it in the done column', async () => {
  let batches = [{ id: 7, batchCode: 'BEP-007', status: 'SCHEDULED', stationType: 'WOK_STATION', totalQuantity: 2, scheduledTime: new Date(Date.now() - 61 * 60000).toISOString(),
    product: { name: 'Cơm chiên', prepTimeMinutes: 8, recipes: [{ quantity: 0.2, wasteRate: 0.2, ingredient: { id: 1, name: 'Gạo', unit: 'kg' } }],
      cookingSteps: [{ text: 'Đảo cơm lửa lớn', minutes: 3, note: 'Không để cháy', ingredientIds: [1] }] },
    orderItems: [{ id: 1, quantity: 1, note: 'Ít cay', order: { table: { tableName: 'Bàn 01' } } }, { id: 2, quantity: 1, order: { table: { tableName: 'Bàn 04' } } },
      { id: 3, quantity: 1, note: 'Không hành', order: { table: null, orderCode: 'vnp-78ba2320' } }] }];
  const calls = [];
  const request = vi.fn(async (path, options = {}) => {
    calls.push([options.method || 'GET', path, options.body]);
    if (path.startsWith('/api/kds/batches?')) return batches;
    if (path === '/api/kds/branches/1/operating-policy') return { stationSlots: { WOK_STATION: 2, STEAM_STATION: 1, FRY_STATION: 1, BAR_STATION: 1, COLD_DISH: 1 } };
    if (path === '/api/kds/batches/7/status') { batches = batches.map(b => ({ ...b, status: options.body.status, startedAt: new Date().toISOString() })).filter(b => b.status !== 'COMPLETED'); return {}; }
    if (path === '/api/kds/batches/7/undo') { batches = batches.map(b => ({ ...b, status: 'SCHEDULED', startedAt: null })); return {}; }
    if (path === '/api/kds/dispatch-status?branchId=1') return { pendingOrders: 2, delayed: false };
    const error = Object.assign(Error('not found'), { status: 404 }); throw error;
  });
  const { container } = render(<KitchenWorkspace request={request} branchId={1} pollMs={60000} />);
  await act(async () => {});
  const card = () => container.querySelector('[data-batch="7"]');
  expect(screen.getByText(/Cơm chiên/)).toBeTruthy();
  expect(card().closest('[data-column]').dataset.column).toBe('SCHEDULED');
  // Compact 4-row card: title + qty, sources/station + wait timer, requests, plan, then the button.
  expect([...card().querySelectorAll('.kb-card__row')].map(row => row.textContent)).toEqual([
    '#1Cơm chiên2 phần', 'Tại bànMang vềBếp xàoChờ 1 giờ 1 phút · chờ lâu', '⚠ Bàn 01: Ít cay +1', 'Nấu khoảng 8 phút']);
  expect(card().querySelector('.kb-card__requests').classList.contains('has-notes')).toBe(true);
  expect(card().querySelector('[data-ingredients]')).toBeNull();
  expect(card().classList.contains('is-stale')).toBe(true);
  expect(container.querySelector('[data-column-order]')).toBeNull();
  await act(async () => { fireEvent.click(card().querySelector('.kb-card__open')); });
  const detail = document.querySelector('dialog.kb-detail');
  expect(detail.querySelector('h2').textContent).toBe('Cơm chiên');
  expect([...detail.querySelectorAll('.kb-detail__portions li')].map(li => li.textContent)).toEqual(['Bàn 011 phần⚠Ít cay', 'Bàn 041 phần', 'Mang về #23201 phần⚠Không hành']);
  // 0,2 kg × 2 suất = 0,4 kg; lấy kho 0,4 ÷ (1 − 0,2) = 0,5 kg.
  expect(detail.querySelector('[data-ingredients]').textContent).toBe('Gạo0,4 kglấy kho 0,5 kg');
  expect(detail.querySelector('.kb-detail__steps').textContent).toBe('1. Đảo cơm lửa lớn · 3 phútGạo 0,4 kg⚠Không để cháy');
  await act(async () => { fireEvent.click(detail.querySelector('.kb-detail__steps input')); });
  expect(detail.querySelector('.kb-detail__steps li').classList.contains('is-done')).toBe(true);
  detail.remove();
  expect(container.querySelector('[data-station="WOK_STATION"]').textContent).toMatch(/Bếp xào0\/2chờ 1/);
  // Network state is one small line, not a banner.
  expect(container.querySelector('[data-kw-sync]').textContent).toBe('2 đơn đang chuyển bếp');
  expect(container.querySelector('[data-kw-dispatch]')).toBeNull();
  expect(container.querySelector('[data-kw-settings]')).toBeNull();

  await act(async () => { fireEvent.click(card().querySelector('[data-next="COOKING"]')); });
  await act(async () => {});
  expect(calls).toContainEqual(['PATCH', '/api/kds/batches/7/status', { branchId: 1, status: 'COOKING' }]);
  expect(card().closest('[data-column]').dataset.column).toBe('COOKING');
  // The card just moved keeps a "Hoàn tác" button.
  expect(card().querySelector('[data-kw-undo]').textContent).toBe('Hoàn tác');
  await act(async () => { fireEvent.click(card().querySelector('[data-kw-undo]')); });
  await act(async () => {});
  expect(calls).toContainEqual(['POST', '/api/kds/batches/7/undo', { branchId: 1 }]);
  expect(card().closest('[data-column]').dataset.column).toBe('SCHEDULED');
  expect(card().querySelector('[data-kw-undo]')).toBeNull();
  await act(async () => { fireEvent.click(card().querySelector('[data-next="COOKING"]')); });
  await act(async () => {});
  expect(card().querySelector('.kb-card__plan').textContent).toBe('Còn khoảng 8 phút');
  expect(container.querySelector('[data-station="WOK_STATION"]').textContent).toMatch(/1\/2/);
  await act(async () => { fireEvent.click(card().querySelector('[data-next="COMPLETED"]')); });
  await act(async () => {});
  expect(card().closest('[data-column]').dataset.column).toBe('COMPLETED');
  expect(card().querySelector('.kb-card__action')).toBeNull();
  expect(card().querySelector('.kb-card__plan').textContent).toBe('Bàn 01: 1 phần · Bàn 04: 1 phần · Mang về #2320: 1 phần');
  expect(card().querySelector('[data-kw-undo]').textContent).toBe('Hoàn tác');
  expect(card().querySelector('.kb-card__waiting')).toBeNull();
  // Sound is a bell icon.
  expect(container.querySelector('[data-kw-sound]').textContent).toBe('');
  expect(container.querySelector('[data-kw-sound]').getAttribute('aria-label')).toBe('Tắt âm báo đơn mới');

  // A batch that arrives later flashes.
  batches = [...batches, { id: 8, status: 'SCHEDULED', stationType: 'WOK_STATION', totalQuantity: 1, scheduledTime: new Date().toISOString(), product: { name: 'Lẩu' }, orderItems: [] }];
  await act(async () => { fireEvent.click(container.querySelector('[data-kw-refresh]')); });
  await act(async () => {});
  expect(container.querySelector('[data-batch="8"]').classList.contains('is-new')).toBe(true);
  expect(container.querySelector('[data-batch="7"]').classList.contains('is-new')).toBe(false);

  fireEvent.click(container.querySelector('[data-station="FRY_STATION"]'));
  expect(card()).toBeNull();
  expect(localStorage.getItem('dusko-kitchen-station')).toBe('FRY_STATION');
  localStorage.removeItem('dusko-kitchen-station');
});

test('waiting order: long waits first, then the optimiser schedule, otherwise the start deadline', async () => {
  const { waitingOrder } = await import('./KitchenBoard.jsx');
  const now = Date.parse('2026-12-14T12:00:00Z');
  const batch = (id, minutesAgo, prep) => ({ id, status: 'SCHEDULED', scheduledTime: new Date(now - minutesAgo * 60000).toISOString(), product: { prepTimeMinutes: prep } });
  // Arrived 10 min ago, cooks 5 · arrived 6 min ago, cooks 20 (must start sooner) · waited 90 min.
  const batches = [batch(1, 10, 5), batch(2, 6, 20), batch(3, 90, 5)];
  expect(waitingOrder(batches, new Map(), now).map(b => b.id)).toEqual([3, 2, 1]);
  const plan = new Map([[1, { startAt: '2026-12-14T12:01:00Z' }], [2, { startAt: '2026-12-14T12:04:00Z' }], [3, { startAt: '2026-12-14T12:09:00Z' }]]);
  expect(waitingOrder(batches, plan, now).map(b => b.id)).toEqual([3, 1, 2]);
});

test('stations come from the backend; a full station cannot start another batch and its cards say so', async () => {
  const at = new Date(Date.now() - 5 * 60000).toISOString();
  const batches = [
    { id: 1, status: 'COOKING', stationType: 'ST_GRILL', totalQuantity: 1, scheduledTime: at, startedAt: at, product: { name: 'Cá hấp' }, orderItems: [] },
    { id: 2, status: 'SCHEDULED', stationType: 'ST_GRILL', totalQuantity: 1, scheduledTime: at, product: { name: 'Gà hấp' }, orderItems: [] },
    { id: 3, status: 'SCHEDULED', stationType: 'WOK_STATION', totalQuantity: 1, scheduledTime: at, product: { name: 'Rau xào' }, orderItems: [] },
  ];
  const request = vi.fn(async path => {
    if (path.startsWith('/api/kds/batches?')) return batches;
    if (path === '/api/kds/branches/1/operating-policy') return { stationSlots: { WOK_STATION: 2, ST_GRILL: 1 }, stations: [{ code: 'WOK_STATION', name: 'Bếp xào' }, { code: 'ST_GRILL', name: 'Bếp nướng' }] };
    if (path.startsWith('/api/kds/dispatch-status')) return { pendingOrders: 0, delayed: false };
    throw Object.assign(Error('not found'), { status: 404 });
  });
  const { container } = render(<KitchenWorkspace request={request} branchId={1} pollMs={60000} />);
  await act(async () => {});
  const steam = container.querySelector('[data-batch="2"] .kb-card__action');
  expect(steam.disabled).toBe(true);
  expect(steam.textContent).toBe('Chờ bếp trống');
  expect(container.querySelector('[data-batch="2"] .kb-station').textContent).toBe('Bếp nướng · đầy');
  expect(container.querySelector('[data-batch="2"] .kb-station').classList.contains('is-full')).toBe(true);
  expect(container.querySelector('[data-batch="3"] .kb-station').textContent).toBe('Bếp xào');
  expect(container.querySelector('[data-batch="1"] .kb-station').classList.contains('is-full')).toBe(false);
  const wok = container.querySelector('[data-batch="3"] .kb-card__action');
  expect(wok.disabled).toBe(false);
  expect(wok.textContent).toBe('Bắt đầu nấu');
  const chip = container.querySelector('.ui-chips [data-station="ST_GRILL"]');
  expect(chip.className).toBe('ui-tone--danger');
  expect(chip.querySelector('.ui-chip-dot')).toBeNull();
  expect([...container.querySelectorAll('.ui-chips button')].map(b => b.dataset.station)).toEqual(['', 'WOK_STATION', 'ST_GRILL']);
});

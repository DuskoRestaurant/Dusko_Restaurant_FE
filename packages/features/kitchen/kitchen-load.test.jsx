// The board shows when each batch should be ready (server load estimate) and the tables waiting too long.
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { KitchenBoard, WaitingTables } from './KitchenBoard.jsx';

afterEach(cleanup);
const now = new Date();
const batch = (id, status, extra = {}) => ({ id, status, stationType: 'WOK_STATION', totalQuantity: 1, scheduledTime: now.toISOString(), startedAt: status === 'COOKING' ? now.toISOString() : null, product: { name: `Món ${id}`, prepTimeMinutes: 5 }, orderItems: [{ quantity: 1, order: { table: { tableName: 'B01' } } }], ...extra });
const readyAt = minutes => new Date(now.getTime() + minutes * 60000).toISOString();
const load = {
  thresholds: { warnMinutes: 15, lateMinutes: 25 },
  batches: [{ id: 1, minutesToReady: 4, readyAt: readyAt(4) }, { id: 2, minutesToReady: 9, readyAt: readyAt(9) }],
  tables: [{ tableId: 3, tableName: 'B03', waitedMinutes: 30, minutesToReady: 9, level: 'late' }, { tableId: 4, tableName: 'B04', waitedMinutes: 12, minutesToReady: 5, level: 'warning' }, { tableId: 5, tableName: 'B05', waitedMinutes: 2, minutesToReady: 4, level: 'ok' }],
};

test('cards show the estimated ready time from the load estimate', () => {
  const { container } = render(<KitchenBoard batches={[batch(1, 'COOKING'), batch(2, 'SCHEDULED')]} kitchenLoad={load} />);
  expect(container.querySelector('[data-batch="1"] .kb-card__plan').textContent).toMatch(/còn 4 phút/);
  expect(container.querySelector('[data-batch="2"] .kb-card__plan').textContent).toMatch(/còn 9 phút/);
});

test('only tables past the thresholds are listed, late ones marked', () => {
  const { container } = render(<WaitingTables load={load} />);
  const rows = container.querySelectorAll('[data-level]');
  expect(rows).toHaveLength(2);
  expect(rows[0].dataset.level).toBe('late');
  expect(rows[0].textContent).toContain('đã chờ 30 phút');
  expect(render(<WaitingTables load={{ ...load, tables: [load.tables[2]] }} />).container.innerHTML).toBe('');
});

test('without an estimate the board keeps its previous plan row', () => {
  const { container } = render(<KitchenBoard batches={[batch(2, 'SCHEDULED')]} />);
  expect(container.querySelector('[data-batch="2"] .kb-card__plan').textContent).toMatch(/Nấu khoảng 5 phút/);
  expect(container.querySelector('[data-kb-waiting]')).toBeNull();
});

test('a batch past the branch late threshold moves to the top and reads "chờ lâu"', async () => {
  const { isStale, waitingOrder } = await import('./KitchenBoard.jsx');
  const now = Date.parse('2026-12-20T10:00:00Z');
  const recent = { id: 1, status: 'SCHEDULED', scheduledTime: '2026-12-20T09:55:00Z' };
  const old = { id: 2, status: 'SCHEDULED', scheduledTime: '2026-12-20T09:30:00Z' };
  expect(isStale(old, now)).toBe(false); // under the one-hour default
  expect(isStale(old, now, 25 * 60000)).toBe(true);
  expect(waitingOrder([recent, old], new Map([[1, { startAt: '2026-12-20T10:00:00Z' }], [2, { startAt: '2026-12-20T10:30:00Z' }]]), now, 25 * 60000).map(b => b.id)).toEqual([2, 1]);
});

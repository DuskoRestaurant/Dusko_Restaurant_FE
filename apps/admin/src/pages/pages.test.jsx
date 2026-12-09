import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { BusyButton } from './kit.jsx';
import { OverviewPage } from './OverviewPage.jsx';
import { KitchenPage } from './KitchenPage.jsx';

afterEach(cleanup);
const now = new Date().toISOString();

test('overview shows the day metrics, recent orders and low stock with the engine actions', () => {
  const engine = { state: { data: {
    dashboard: { todayRevenue: 130000, totalOrdersCount: 2, lowStockCount: 1, lowStockItems: [{ name: 'Gạo', unit: 'kg', currentStock: 3, minStock: 5 }] },
    orders: [{ id: 1, orderCode: 'HD-CN01-20261209-0007', createdAt: now, finalAmount: 65000, status: 'PENDING' }],
    batches: [{ status: 'SCHEDULED' }, { status: 'COOKING' }],
  } } };
  const { container } = render(<OverviewPage engine={engine} />);
  const values = [...container.querySelectorAll('.ui-metric strong')].map(n => n.textContent);
  expect(values[0]).toMatch(/130\.000/);
  expect(values.slice(1)).toEqual(['1', '2', '1']);
  expect(container.querySelector('.order-ref.mod-code').innerHTML).toBe('<span>HD-CN01-</span><span>20261209-0007</span>');
  expect(container.querySelector('.notice small').textContent).toBe('Còn 3 kg khả dụng · mức tối thiểu 5');
  expect(container.querySelector('[data-action="reload"] .btn-icon svg')).toBeTruthy();
  expect(container.querySelector('[data-action="goto-orders"]').className).toBe('btn text');
});

test('the busy action button reads "Đang xử lý…" while the engine runs it', () => {
  const engine = { state: { data: { dashboard: { lowStockItems: [] }, orders: [], batches: [] } } };
  const { container, rerender } = render(<BusyButton.Provider value={null}><OverviewPage engine={engine} /></BusyButton.Provider>);
  const button = container.querySelector('[data-action="reload"]');
  rerender(<BusyButton.Provider value={button}><OverviewPage engine={engine} /></BusyButton.Provider>);
  expect(button.textContent).toBe('Đang xử lý…');
  expect(button.getAttribute('aria-busy')).toBe('true');
});

test('kitchen groups stale, waiting and cooking batches and filters by station', () => {
  const old = new Date(Date.now() - 61 * 60000).toISOString();
  const batch = (id, status, stationType, scheduledTime = now) => ({ id, batchCode: 'BEP-' + id, status, stationType, scheduledTime, totalQuantity: 2, product: { name: 'Món ' + id }, orderItems: [{ id, quantity: 2, order: { table: { tableName: 'Bàn ' + id }, orderCode: 'L-' + id } }] });
  const state = { kitchenStatus: 'ALL', kitchenStation: 'ALL', kitchenLastUpdated: null, kitchenError: null, data: { batches: [batch(1, 'SCHEDULED', 'WOK_STATION', old), batch(2, 'SCHEDULED', 'FRY_STATION'), batch(3, 'COOKING', 'WOK_STATION')], kitchenDispatch: { pendingOrders: 0 } } };
  const engine = { state, access: () => false, mountPolicy: vi.fn() };
  const { container, rerender } = render(<KitchenPage engine={engine} />);
  expect([...container.querySelectorAll('.kitchen-group')].map(g => g.dataset.kitchenGroup)).toEqual(['stale', 'waiting', 'cooking']);
  expect(container.querySelector('[data-batch="1"] .kt-action').dataset.stale).toBe('true');
  expect(container.querySelector('[data-batch="3"] .kt-action').dataset.action).toBe('batch-done');
  expect(engine.mountPolicy).not.toHaveBeenCalled();
  state.kitchenStation = 'WOK_STATION';
  rerender(<KitchenPage engine={engine} />);
  expect(container.querySelector('.kitchen-statusline').textContent).toMatch(/1 mẻ chờ nấu.*1 mẻ đang nấu.*2 mẻ đang hiển thị/);
});

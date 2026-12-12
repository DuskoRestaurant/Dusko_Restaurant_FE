import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

// Live updates report connected at once so the store does not fall back to polling.
vi.mock('@dusko/core/live-updates.js', () => ({ watchChanges: (_request, _callback, _url, options) => { options.onStatus(true); return () => {}; } }));
const { createServiceStore } = await import('./service-store.js');
const { ServiceWorkspace } = await import('./ServiceWorkspace.jsx');

afterEach(cleanup);

// The real workspace controller and view together: startup and opening a session,
// which the pure menu/filter tests cannot catch after a merge.
for (const role of ['ADMIN', 'CASHIER', 'WAITER']) test(`${role} workspace starts, starts and opens a table without runtime errors`, async () => {
  const table = { id: 1, tableName: 'Bàn 1', status: 'SERVING', checkoutReady: true };
  const request = async () => ({ table, session: { id: 'session', orders: [{ id: 'order', status: 'PENDING', createdAt: new Date(), finalAmount: 1000, items: [] }] } });
  const store = createServiceStore({ request, role, userId: 'test', branchId: 1, initialData: { tables: [table], products: [] }, toast: {}, storage: { getItem: () => null, setItem() {}, removeItem() {} } });
  const { container } = render(<ServiceWorkspace store={store} />);
  await act(async () => {});
  expect(container.querySelector('[data-sw-input="table-search"]').placeholder).toBe('Tìm theo tên bàn');
  expect(container.querySelector('[data-sw-filter="ALL"]').getAttribute('aria-pressed')).toBe('true');
  expect(container.querySelector('.sw-table-pagination')).toBeNull();
  await act(async () => { fireEvent.click(container.querySelector('[data-sw="table"][data-id="1"]')); });
  await act(async () => {});
  // No "last updated" line while the data is fresh; the parent's section tabs are not part of the workspace.
  expect(container.querySelector('[data-sw-sync]')).toBeNull();
  expect(container.querySelector('[data-sw-message]')?.textContent ?? '').toBe('');
  expect(screen.getByText('Quay lại')).toBeTruthy();
  expect(container.querySelector('.sw-title .ui-badge')).toBeTruthy();
  expect(container.innerHTML).not.toMatch(/Khách vãng lai/);
  expect(container.querySelectorAll('.sw-table-summary .ui-metric').length).toBe(3);
  expect(container.querySelectorAll('[role="tab"][data-sw="tab"]').length).toBe(4);
  expect(container.innerHTML).toMatch(/sw-panel/);
});

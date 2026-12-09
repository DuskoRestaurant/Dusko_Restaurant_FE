import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('@dusko/core/live-updates.js', () => ({ watchChanges: () => () => {} }));
const { KitchenWorkspace } = await import('./KitchenWorkspace.jsx');
afterEach(cleanup);

test('lists batches by state, advances a batch and keeps it in this session\'s completed list', async () => {
  let batches = [{ id: 7, batchCode: 'BEP-007', status: 'SCHEDULED', totalQuantity: 2, scheduledTime: new Date(Date.now() - 61 * 60000).toISOString(), product: { name: 'Cơm chiên' }, orderItems: [{ id: 1, quantity: 2, note: 'Ít cay', order: { table: { tableName: 'Bàn 01' } } }] }];
  const calls = [];
  const request = vi.fn(async (path, options = {}) => {
    calls.push([options.method || 'GET', path, options.body]);
    if (path.startsWith('/api/kds/batches?')) return batches;
    if (path === '/api/kds/batches/7/status') { batches = batches.map(b => ({ ...b, status: options.body.status })).filter(b => b.status !== 'COMPLETED'); return {}; }
    const error = Object.assign(Error('not found'), { status: 404 }); throw error;
  });
  const { container } = render(<KitchenWorkspace request={request} branchId={1} pollMs={60000} />);
  await act(async () => {});
  expect(screen.getByText('Cơm chiên')).toBeTruthy();
  expect(container.querySelector('.kw-wait').textContent).toMatch(/Chờ lâu · Cần kiểm tra/);
  expect(container.querySelector('[data-kw-sync]').textContent).toMatch(/^Đã cập nhật · Lần cuối/);

  await act(async () => { fireEvent.click(container.querySelector('[data-kw-batch="7"]')); });
  await act(async () => {});
  expect(calls).toContainEqual(['PATCH', '/api/kds/batches/7/status', { branchId: 1, status: 'COOKING' }]);
  fireEvent.click(container.querySelector('[data-kw-filter="COOKING"]'));
  await act(async () => { fireEvent.click(container.querySelector('[data-kw-batch="7"][data-next="COMPLETED"]')); });
  await act(async () => {});
  fireEvent.click(container.querySelector('[data-kw-filter="COMPLETED"]'));
  expect(container.querySelector('[data-kw-filter="COMPLETED"] b').textContent).toBe('1');
  expect(container.querySelector('.kw-ticket p').textContent).toBe('Mẻ BEP-007 · Đã hoàn thành');
});

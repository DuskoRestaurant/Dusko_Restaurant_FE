import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { KitchenPolicy } from './KitchenPolicy.jsx';

afterEach(cleanup);
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
const policy = { version: 3, mode: 'ADVISORY', priority: 'SPEED', targetCompletionMinutes: 20, targetDishGapMinutes: 5, stationSlots: { WOK_STATION: 2, STEAM_STATION: 1, FRY_STATION: 2, BAR_STATION: 0, COLD_DISH: 1 }, solverConfigured: false };

async function setup(responses) {
  const request = vi.fn(async (path, config = {}) => { const answer = responses[`${config.method || 'GET'} ${path}`]; if (answer instanceof Error) throw answer; return answer; });
  const onSaved = vi.fn();
  const batches = [{ id: 7, product: { name: 'Bò <lúc lắc>' }, stationType: 'WOK_STATION' }];
  const view = render(<KitchenPolicy request={request} branchId={4} getBatches={() => batches} onSaved={onSaved} />);
  const details = view.container.querySelector('details.ks-policy');
  details.open = true; fireEvent(details, new Event('toggle'));
  await settle();
  return { request, onSaved, details, view };
}

test('opening loads the policy once and fills the form', async () => {
  const { request, details } = await setup({ 'GET /api/kds/branches/4/operating-policy': policy });
  expect(request).toHaveBeenCalledTimes(1);
  expect(details.querySelector('summary').textContent).toBe('Mục tiêu và năng lực bếp');
  const form = details.querySelector('[data-ks-form] form.ks-form');
  expect(form.querySelector('[name=target]').value).toBe('20');
  expect(form.querySelector('[name=priority]').value).toBe('SPEED');
  expect(form.querySelector('[name=mode]')).toBeNull();
  expect(form.querySelector('[name=BAR_STATION]').value).toBe('0');
  expect(form.querySelector('.ks-notice')).toBeNull();
  details.open = false; fireEvent(details, new Event('toggle')); details.open = true; fireEvent(details, new Event('toggle'));
  await settle();
  expect(request).toHaveBeenCalledTimes(1);
});

test('preview lists the batches by start time; editing clears it; save sends the version and reports back', async () => {
  const { request, onSaved, details } = await setup({
    'GET /api/kds/branches/4/operating-policy': policy,
    'POST /api/kds/branches/4/schedules/preview': { status: 'READY', lateOrders: 1, assignments: [{ batchId: 9, startAt: '2026-12-10T05:10:00Z', endAt: '2026-12-10T05:20:00Z' }, { batchId: 7, startAt: '2026-12-10T05:00:00Z', endAt: '2026-12-10T05:08:00Z' }] },
    'PUT /api/kds/branches/4/operating-policy': { ...policy, version: 4 },
  });
  const form = details.querySelector('form');
  act(() => { form.requestSubmit(form.querySelector('[value=preview]')); });
  await settle();
  const rows = [...details.querySelectorAll('[data-ks-preview] ol.ks-preview li')].map(li => li.textContent);
  expect(rows[0]).toMatch(/^Bò <lúc lắc> · Bếp xào · /); expect(rows[1]).toMatch(/^Mẻ #9 ·  · /);
  expect(details.querySelector('.ks-status').textContent).toBe('Lịch xem thử có 1 lượt dự kiến vượt mục tiêu.');
  expect(request.mock.calls[1][1].body).toEqual({ expectedVersion: 3, mode: 'ADVISORY', priority: 'SPEED', targetCompletionMinutes: 20, targetDishGapMinutes: 5, stationSlots: policy.stationSlots });
  fireEvent.input(form.querySelector('[name=gap]'), { target: { value: '6' } });
  expect(details.querySelector('.ks-preview')).toBeNull();
  act(() => { form.requestSubmit(form.querySelector('[value=save]')); });
  await settle();
  expect(request.mock.calls[2][0]).toBe('/api/kds/branches/4/operating-policy');
  expect(request.mock.calls[2][1].body.targetDishGapMinutes).toBe(6);
  expect(details.querySelector('.ks-status').textContent).toBe('Đã lưu cấu hình cho chi nhánh.');
  expect(onSaved).toHaveBeenCalledTimes(1);
  act(() => { form.requestSubmit(form.querySelector('[value=save]')); });
  await settle();
  expect(request.mock.calls[3][1].body.expectedVersion).toBe(4);
});

test('errors and an empty schedule are shown in the status line', async () => {
  const { details } = await setup({ 'GET /api/kds/branches/4/operating-policy': policy, 'POST /api/kds/branches/4/schedules/preview': { status: 'EMPTY' } });
  act(() => { details.querySelector('form').requestSubmit(details.querySelector('[value=preview]')); });
  await settle();
  expect(details.querySelector('.ks-status').textContent).toBe('Hiện không có mẻ chờ để xếp lịch.');
  const failed = await setup({ 'GET /api/kds/branches/4/operating-policy': new Error('Không tải được cấu hình.') });
  expect(failed.details.querySelector('.ks-status').textContent).toBe('Không tải được cấu hình.');
  expect(failed.details.querySelector('form')).toBeNull();
});

test('admins manage stations in the settings: the slot fields follow the station list', async () => {
  let stations = [{ code: 'WOK_STATION', name: 'Bếp xào', isActive: true, dishCount: 4 }, { code: 'COLD_DISH', name: 'Món nguội', isActive: false, dishCount: 0 }];
  const current = () => ({ ...policy, stationSlots: { WOK_STATION: 2 }, stations: stations.filter(s => s.isActive).map(({ code, name }) => ({ code, name })) });
  const request = vi.fn(async (path, config = {}) => {
    if (path === '/api/kds/branches/4/operating-policy') return current();
    if (path === '/api/kds/stations' && !config.method) return stations;
    if (path === '/api/kds/stations' && config.method === 'POST') { stations = [...stations, { code: 'ST_1', name: config.body.name, isActive: true, dishCount: 0 }]; return stations.at(-1); }
    if (path === '/api/kds/stations/ST_1' && config.method === 'PATCH') { stations = stations.map(s => s.code === 'ST_1' ? { ...s, ...config.body } : s); return {}; }
    if (path === '/api/kds/stations/COLD_DISH' && config.method === 'DELETE') { stations = stations.filter(s => s.code !== 'COLD_DISH'); return {}; }
    throw Error('unexpected ' + path);
  });
  const onSaved = vi.fn();
  const { container } = render(<KitchenPolicy request={request} branchId={4} getBatches={() => []} onSaved={onSaved} embedded canManageStations />);
  await settle(); await settle();
  const slotFields = () => [...container.querySelectorAll('fieldset input')].map(input => input.name);
  expect(slotFields()).toEqual(['WOK_STATION']);
  const rows = () => [...container.querySelectorAll('[data-station-row]')].map(row => row.textContent);
  expect(rows()).toEqual(['4 mónTắt', 'Đã tắtBậtXóa']);
  fireEvent.change(container.querySelector('[aria-label="Tên trạm mới"]'), { target: { value: 'Bếp nướng' } });
  await act(async () => { fireEvent.submit(container.querySelector('.ks-stations__add')); });
  await settle(); await settle();
  expect(slotFields()).toEqual(['WOK_STATION', 'ST_1']);
  expect(container.querySelector('[name=ST_1]').value).toBe('1');
  expect(onSaved).toHaveBeenCalled();
  await act(async () => { fireEvent.click(container.querySelector('[data-station-toggle="ST_1"]')); });
  await settle(); await settle();
  expect(slotFields()).toEqual(['WOK_STATION']);
  await act(async () => { fireEvent.click(container.querySelector('[data-station-delete="COLD_DISH"]')); });
  await settle();
  expect(container.querySelector('[data-station-row="COLD_DISH"]')).toBeNull();
  expect(container.querySelector('.ks-stations .ks-status').textContent).toBe('Đã xóa Món nguội.');
});

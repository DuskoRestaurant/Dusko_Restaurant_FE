import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { AdminApp, createShellStore } from './AdminApp.jsx';

afterEach(cleanup);
const nav = [['overview', 'Tổng quan'], ['orders', 'Phục vụ & thu ngân'], ['receipts', 'Hóa đơn'], ['users', 'Tài khoản']];
function setup(role = 'MANAGER') {
  const shell = createShellStore();
  const state = { page: 'overview', branch: 1, branches: [{ id: 1, name: 'Quận 1' }, { id: 2, name: 'Quận 3' }], user: { id: 1, fullName: 'Nguyễn Văn Tòng', role, branchName: 'Quận 1' } };
  const engine = {
    state, nav, allowedPages: () => role === 'ADMIN' ? nav.map(n => n[0]) : ['overview', 'orders', 'receipts'],
    canAdminister: () => role === 'ADMIN', prefetchPage: vi.fn(), changeBranch: vi.fn(), login: vi.fn(), signOut: vi.fn(),
    goTo: vi.fn(page => { state.page = page; shell.update(); shell.setNavigation(false); }),
    start: vi.fn(() => shell.show('shell')),
  };
  const view = render(<AdminApp engine={engine} shell={shell} />);
  return { shell, engine, ...view };
}

test('the engine starts after the first commit and gets the frame with an empty #page', async () => {
  const { engine, container } = setup();
  expect(engine.start).not.toHaveBeenCalled();
  await act(async () => {});
  expect(engine.start).toHaveBeenCalledTimes(1);
  expect(container.querySelector('.app-shell #page')).toBeEmptyDOMElement();
  expect(container.querySelector('.avatar').textContent).toBe('NT');
});

test('navigation follows the role, marks the current page and calls the engine', async () => {
  const { engine, container } = setup();
  await act(async () => {});
  expect([...container.querySelectorAll('[data-page]')].map(b => b.dataset.page)).toEqual(['overview', 'orders', 'receipts']);
  expect(container.querySelector('#branch')).toBeNull();
  fireEvent.click(container.querySelector('[data-page="orders"]'));
  expect(engine.goTo).toHaveBeenCalledWith('orders');
  expect(container.querySelector('[data-page="orders"]').getAttribute('aria-current')).toBe('page');
  expect(container.querySelector('.app-shell').classList.contains('service-layout')).toBe(true);
});

test('admins pick a branch in both pickers; the phone drawer closes on Escape', async () => {
  const { engine, container } = setup('ADMIN');
  await act(async () => {});
  fireEvent.change(container.querySelector('#branch'), { target: { value: '2' } });
  expect(engine.changeBranch).toHaveBeenCalledWith('2');
  const toggle = container.querySelector('[data-navigation-toggle]');
  fireEvent.click(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(container.querySelector('[data-nav-scrim]').hidden).toBe(false);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(toggle);
});

test('live notices fill the bell list and mark it unread until opened', async () => {
  const { shell, container } = setup();
  await act(async () => {});
  act(() => shell.notice({ title: 'Có yêu cầu gọi món mới', message: 'Khách tại Bàn 1 vừa gửi yêu cầu.', at: new Date() }));
  const bell = container.querySelector('[data-notice-bell]');
  expect(bell.dataset.unread).toBe('true');
  expect(container.querySelector('[data-notice-list] li strong').textContent).toBe('Có yêu cầu gọi món mới');
  fireEvent.click(bell);
  expect(bell.dataset.unread).toBeUndefined();
});

test('the "new data" notice sits above #page until the engine clears it, and the loading page shows in #page', async () => {
  const { shell, container } = setup();
  await act(async () => {});
  act(() => shell.show('shell'));
  act(() => shell.dataNotice({ text: 'Nhấn cập nhật để thử lại.', tone: 'danger', heading: 'Chưa cập nhật được dữ liệu' }));
  const notice = container.querySelector('#data-refresh-notice');
  expect(notice.className).toBe('data-refresh-notice ui-alert ui-alert--danger');
  expect(notice.getAttribute('role')).toBe('status');
  expect(notice.nextElementSibling.id).toBe('page');
  expect(notice.querySelector('.ui-alert__title').textContent).toBe('Chưa cập nhật được dữ liệu');
  expect(notice.querySelector('[data-action=reload]').textContent).toBe('Cập nhật dữ liệu');
  act(() => shell.page('loading'));
  expect(container.querySelector('#page .loading').textContent).toBe('Đang tải dữ liệu…');
  expect(container.querySelector('#data-refresh-notice')).toBeTruthy();
  act(() => shell.dataNotice(null));
  expect(container.querySelector('#data-refresh-notice')).toBeNull();
});

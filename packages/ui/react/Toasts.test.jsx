import { act } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { createToast } from '../components/toast.js';

afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

test('toasts escape text, keep at most four and leave after their time', async () => {
  vi.useFakeTimers();
  const toast = createToast();
  act(() => { toast.error('<b>Lỗi</b>', 'Không lưu được'); });
  const host = document.querySelector('.dusko-toast-stack[role=region][aria-label="Thông báo"]');
  const first = host.querySelector('.dusko-toast--error');
  expect(first.getAttribute('role')).toBe('alert');
  expect(first.getAttribute('aria-live')).toBe('assertive');
  expect(first.querySelector('.dusko-toast__title').textContent).toBe('<b>Lỗi</b>');
  expect(first.querySelector('.dusko-toast__icon').textContent).toBe('×');
  act(() => { toast.show('Chỉ có nội dung'); });
  expect(host.lastElementChild.querySelector('.dusko-toast__title').textContent).toBe('Thông báo');
  expect(toast.show({})).toBeNull();
  act(() => { for (let i = 0; i < 4; i++) toast.success(`Mục ${i}`); });
  expect([...host.children].map(el => el.querySelector('.dusko-toast__title').textContent)).toEqual(['Mục 0', 'Mục 1', 'Mục 2', 'Mục 3']);
  await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
  expect(host.querySelectorAll('.dusko-toast--leaving')).toHaveLength(4);
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
  expect(host.children).toHaveLength(0);
});

test('an actionable toast runs its action once and the close button only dismisses', async () => {
  const onClick = vi.fn();
  const toast = createToast();
  act(() => { toast.info('Bàn 2 gọi nhân viên', 'Mở bàn', { onClick }); });
  const host = document.querySelector('.dusko-toast-stack');
  const item = host.querySelector('.dusko-toast--actionable');
  act(() => item.querySelector('.dusko-toast__close').click());
  expect(onClick).not.toHaveBeenCalled();
  expect(item.classList.contains('dusko-toast--leaving')).toBe(true);
  act(() => { toast.info('Khác', '', { onClick }); });
  act(() => host.querySelector('.dusko-toast--actionable:not(.dusko-toast--leaving) .dusko-toast__body').click());
  expect(onClick).toHaveBeenCalledTimes(1);
  act(() => toast.dismiss());
  expect(host.querySelectorAll('.dusko-toast:not(.dusko-toast--leaving)')).toHaveLength(0);
});

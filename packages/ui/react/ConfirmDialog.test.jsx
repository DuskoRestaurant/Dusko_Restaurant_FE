import { act } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { confirmDialog } from '../components/confirm-dialog.js';

if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { if (this.open) { this.open = false; this.dispatchEvent(new Event('close')); } };
}
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
afterEach(async () => { document.querySelectorAll('dialog').forEach(d => d.open && d.close()); await settle(); document.body.innerHTML = ''; });

test('a danger confirmation shows its details, resolves true on accept and allows one popup at a time', async () => {
  let answer;
  act(() => { answer = confirmDialog({ title: 'Xóa <b>?', message: 'Không hoàn tác.', danger: true, details: [['Tệp', 'a.xlsx']], confirmLabel: 'Xóa' }); });
  const dialog = document.querySelector('dialog.app-confirm.app-confirm--danger');
  const title = dialog.querySelector('h2.app-confirm__title');
  expect(title.textContent).toBe('Xóa <b>?');
  expect(dialog.getAttribute('aria-labelledby')).toBe(title.id);
  expect(dialog.querySelector('.app-confirm__details dt').textContent).toBe('Tệp');
  expect(dialog.querySelector('.app-confirm__error').hidden).toBe(true);
  expect(document.activeElement).toBe(dialog.querySelector('[data-confirm=cancel]'));
  await expect(confirmDialog({ title: 'Khác' })).resolves.toBe(false);
  act(() => dialog.querySelector('[data-confirm=accept]').click());
  await expect(answer).resolves.toBe(true);
  await settle();
  expect(document.querySelector('dialog')).toBeNull();
});

test('cancel, Escape and the dimmed area resolve false', async () => {
  for (const dismiss of [d => d.querySelector('[data-confirm=cancel]').click(), d => d.close(), d => d.dispatchEvent(new MouseEvent('click', { bubbles: true }))]) {
    let answer;
    act(() => { answer = confirmDialog({ tone: 'warning', info: { title: 'Lưu ý', items: ['Một', 'Hai'] } }); });
    const dialog = document.querySelector('dialog.app-confirm--warning');
    expect([...dialog.querySelectorAll('.app-confirm__info li')].map(li => li.textContent)).toEqual(['Một', 'Hai']);
    act(() => dismiss(dialog));
    await expect(answer).resolves.toBe(false);
    await settle();
  }
});

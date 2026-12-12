import React, { useState } from 'react';
import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ClearFiltersButton, DateRangeField, FilterSelect } from './filters.jsx';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
const clickDay = day => fireEvent.click(document.querySelector(`[data-day="${day}"]`));
const apply = () => fireEvent.click(screen.getByRole('button', { name: 'Áp dụng', exact: true }));

it('commits one ordered range atomically, including reverse selection across months and leap day', () => {
  const change = vi.fn();
  const { container } = render(<DateRangeField defaultValue={{ from: '2024-02-01', to: '2024-02-02' }} fromName="from" toName="to" onChange={change} />);
  expect(container.querySelectorAll('input:not([type=hidden])')).toHaveLength(1);
  fireEvent.click(screen.getByRole('textbox', { name: 'Khoảng ngày' }));
  clickDay('2024-03-01');
  expect(screen.getByRole('button', { name: 'Áp dụng', exact: true })).toBeDisabled();
  expect(change).not.toHaveBeenCalled();
  clickDay('2024-02-29'); apply();
  expect(change).toHaveBeenCalledExactlyOnceWith({ from: '2024-02-29', to: '2024-03-01' });
  expect(container.querySelector('[name=from]').value).toBe('2024-02-29');
  expect(container.querySelector('[name=to]').value).toBe('2024-03-01');
  expect(screen.getByRole('textbox')).toHaveValue('29/02/2024 – 01/03/2024');
});

it('cancels a draft with Escape, restores focus and supports a single-day range and clearing', () => {
  render(<DateRangeField defaultValue={{ from: '2026-12-10', to: '2026-12-20' }} />);
  const trigger = screen.getByRole('textbox');
  fireEvent.keyDown(trigger, { key: 'Enter' }); clickDay('2026-12-12');
  fireEvent(document.querySelector('dialog'), new Event('cancel', { bubbles: true, cancelable: true }));
  expect(trigger).toHaveValue('10/12/2026 – 20/12/2026'); expect(trigger).toHaveFocus();
  fireEvent.click(trigger); clickDay('2026-12-12'); clickDay('2026-12-12'); apply();
  expect(trigger).toHaveValue('12/12/2026 – 12/12/2026');
  fireEvent.click(trigger); fireEvent.click(screen.getByRole('button', { name: 'Bỏ khoảng ngày' })); apply();
  expect(trigger).toHaveValue('');
});

it('reflects a controlled reset and preserves ISO form values without submitting a draft', () => {
  const submit = vi.fn();
  function Form() {
    const [value, setValue] = useState({ from: '2026-12-01', to: '2026-12-05' });
    return <form onSubmit={e => { e.preventDefault(); submit(Object.fromEntries(new FormData(e.target))); }}>
      <DateRangeField value={value} onChange={setValue} fromName="from" toName="to" />
      <ClearFiltersButton onClick={() => setValue({ from: '', to: '' })} /><button>Gửi</button>
    </form>;
  }
  render(<Form />); fireEvent.click(screen.getByRole('textbox')); clickDay('2026-12-15');
  fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
  fireEvent.click(screen.getByRole('button', { name: 'Gửi' }));
  expect(submit).toHaveBeenLastCalledWith({ from: '2026-12-01', to: '2026-12-05' });
  fireEvent.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }));
  expect(screen.getByRole('textbox')).toHaveValue('');
});

it('keeps filters named for accessibility without a visible label, and reset always rendered', () => {
  const { container } = render(<><FilterSelect label="Trạng thái"><option>Tất cả trạng thái</option></FilterSelect><ClearFiltersButton disabled /></>);
  expect(screen.getByRole('combobox', { name: 'Trạng thái' })).toBeInTheDocument();
  expect(container.querySelector('label')).toBeNull();
  expect(screen.getByRole('button', { name: 'Xóa bộ lọc' })).toBeVisible();
  expect(screen.getByRole('button', { name: 'Xóa bộ lọc' })).toBeDisabled();
});

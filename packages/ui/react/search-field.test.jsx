import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { SEARCH_DELAY_MS, SearchField } from './components.jsx';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });

// A parent that re-renders on every search, like the real pages do.
function Page({ onSearch }) {
  const [query, setQuery] = useState('');
  const [renders, setRenders] = useState(0);
  return <div data-renders={renders}><SearchField label="Tìm" placeholder="Tìm theo tên" value={query} onChange={value => { setQuery(value); setRenders(n => n + 1); onSearch(value); }} /><p data-query>{query}</p><button type="button" onClick={() => setQuery('')}>Xóa bộ lọc</button></div>;
}

test('searches by itself once typing pauses for 2 seconds, not on each key', () => {
  const onSearch = vi.fn();
  const { container } = render(<Page onSearch={onSearch} />);
  const input = container.querySelector('input');
  fireEvent.change(input, { target: { value: 'b' } });
  act(() => { vi.advanceTimersByTime(1000); });
  fireEvent.change(input, { target: { value: 'ba' } });
  act(() => { vi.advanceTimersByTime(SEARCH_DELAY_MS - 1); });
  expect(onSearch).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(1); });
  expect(onSearch).toHaveBeenCalledTimes(1);
  expect(onSearch).toHaveBeenLastCalledWith('ba');
  expect(SEARCH_DELAY_MS).toBe(2000);
});

test('keeps focus, caret and text while typing, pausing and after the search re-renders the page', () => {
  const { container } = render(<Page onSearch={() => {}} />);
  const input = container.querySelector('input');
  input.focus();
  fireEvent.change(input, { target: { value: 'bàn 1' } });
  input.setSelectionRange(5, 5);
  act(() => { vi.advanceTimersByTime(SEARCH_DELAY_MS); });
  expect(container.querySelector('[data-query]').textContent).toBe('bàn 1');
  expect(container.querySelector('input')).toBe(input); // same element, not remounted
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe('bàn 1');
  expect(input.selectionStart).toBe(5);
});

test('Enter searches at once, emptying the box resets at once, and the parent can clear it', () => {
  const onSearch = vi.fn();
  const { container, getByText } = render(<Page onSearch={onSearch} />);
  const input = container.querySelector('input');
  fireEvent.change(input, { target: { value: 'lẩu' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(onSearch).toHaveBeenLastCalledWith('lẩu');
  fireEvent.change(input, { target: { value: '' } });
  expect(onSearch).toHaveBeenLastCalledWith('');
  fireEvent.change(input, { target: { value: 'gà' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  fireEvent.click(getByText('Xóa bộ lọc'));
  expect(input.value).toBe('');
  act(() => { vi.advanceTimersByTime(SEARCH_DELAY_MS * 2); });
  expect(onSearch).toHaveBeenCalledTimes(3);
});

test('delay 0 reports every keystroke for submit-style lookups', () => {
  const onChange = vi.fn();
  const { container } = render(<SearchField label="SĐT" delay={0} value="" onChange={onChange} />);
  fireEvent.change(container.querySelector('input'), { target: { value: '09' } });
  expect(onChange).toHaveBeenCalledWith('09');
});

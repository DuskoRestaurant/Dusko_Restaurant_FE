// Each React component must render the same DOM as its template-string twin, so
// existing CSS and browser tests keep working when a screen moves to React.
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render } from '@testing-library/react';
import { metricCard, statusBadge, dataTable, pageSizeSelect } from '../components/admin-components.js';
import { alertMarkup } from '../components/feedback.js';
import { icon, rowMenu, detailList, pagerMarkup, searchField } from '../components/module-kit.js';
import { Alert, DataTable, DetailList, Icon, MetricCard, PageSizeSelect, Pager, RowMenu, SearchField, StatusBadge } from './components.jsx';

// Compare DOM trees ignoring class order, extra spaces and empty class attributes.
function normalize(root) {
  root.querySelectorAll('*').forEach(el => {
    if (el.hasAttribute('class')) {
      const value = el.getAttribute('class').split(/\s+/).filter(Boolean).sort().join(' ');
      if (value) el.setAttribute('class', value); else el.removeAttribute('class');
    }
  });
  root.querySelectorAll('select').forEach(select => select.querySelectorAll('option').forEach(option => option.removeAttribute('selected')));
  root.normalize(); // merge adjacent text nodes React may create
  return root;
}
const fromHtml = html => { const div = document.createElement('div'); div.innerHTML = html; return normalize(div); };
function expectSame(element, html) {
  const { container } = render(element);
  const actual = normalize(container.cloneNode(true)), expected = fromHtml(html);
  // isEqualNode ignores attribute order; the message shows both trees on failure.
  expect(actual.isEqualNode(expected), `React:
${actual.innerHTML}
vanilla:
${expected.innerHTML}`).toBe(true);
}

describe('@dusko/ui React components match the vanilla markup', () => {
  it('MetricCard (classic and badge)', () => {
    expectSame(<MetricCard label="Doanh thu" value="328.100 đ" description="2 đơn" icon="₫" />, metricCard({ label: 'Doanh thu', value: '328.100 đ', description: '2 đơn', icon: '₫' }));
    expectSame(<MetricCard layout="badge" tone="warning" tint="violet" label="Kho" value="0" icon="!" className="extra" />, metricCard({ layout: 'badge', tone: 'warning', tint: 'violet', label: 'Kho', value: '0', icon: '!', className: 'extra' }));
  });
  it('StatusBadge and Alert', () => {
    expectSame(<StatusBadge tone="success">Đã thanh toán</StatusBadge>, statusBadge('Đã thanh toán', { tone: 'success' }));
    expectSame(<Alert tone="danger" title="Lỗi">Không lưu được</Alert>, alertMarkup({ tone: 'danger', title: 'Lỗi', message: 'Không lưu được' }));
    expectSame(<Alert tone="warning" title="Chú ý" as="p">Sắp hết</Alert>, alertMarkup({ tone: 'warning', title: 'Chú ý', message: 'Sắp hết', tag: 'p' }));
  });
  it('DataTable labels cells and marks numeric columns', () => {
    const headers = ['Mã đơn', 'Giá trị', 'Trạng thái'];
    expectSame(
      <DataTable headers={headers} caption="Đơn"><tr><td>HD-1</td><td>164.050 đ</td><td>Chờ</td></tr><tr><td colSpan={3}>Hết</td></tr></DataTable>,
      dataTable({ headers, caption: 'Đơn', rowsHtml: '<tr><td>HD-1</td><td>164.050 đ</td><td>Chờ</td></tr><tr><td colspan="3">Hết</td></tr>' }),
    );
  });
  it('Icon, SearchField, DetailList, PageSizeSelect', () => {
    expectSame(<Icon name="plus" />, icon('plus'));
    expectSame(<SearchField id="q" placeholder="Tìm món" value="" onChange={() => {}} />, searchField({ id: 'q', placeholder: 'Tìm món' }));
    expectSame(<DetailList pairs={[['Mã', 'A1'], ['Tên', 'Bàn 1']]} />, detailList([['Mã', 'A1'], ['Tên', 'Bàn 1']]));
    expectSame(<PageSizeSelect value={20} onChange={() => {}} />, pageSizeSelect({ value: 20 }));
  });
  it('RowMenu and Pager', () => {
    const items = [{ action: 'edit', label: 'Sửa', icon: 'edit' }, { action: 'delete', label: 'Xóa', icon: 'trash', danger: true }];
    expectSame(<RowMenu items={items} />, rowMenu(items));
    expectSame(<Pager page={2} pages={9} total={90} size={10} />, `<div class="mod-pager">${pagerMarkup({ page: 2, pages: 9, total: 90, size: 10 })}</div>`);
  });
});

describe('behaviour', () => {
  it('Pager reports page changes and RowMenu runs the chosen action', () => {
    const onPage = vi.fn(), onSelect = vi.fn();
    const { getByLabelText, getByText } = render(<><Pager page={1} pages={3} total={30} size={10} onPage={onPage} /><RowMenu items={[{ action: 'edit', label: 'Sửa', onSelect }]} /></>);
    fireEvent.click(getByLabelText('Trang sau'));
    expect(onPage).toHaveBeenCalledWith(2);
    fireEvent.click(getByText('Sửa'));
    expect(onSelect).toHaveBeenCalledWith('edit');
  });
});

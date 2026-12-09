// Markup contracts of the customer screens (moved from the node string-renderer tests).
import { render } from '@testing-library/react';
import { expect, test } from 'vitest';
import { CartLines } from './CartPanel.jsx';
import { OrderHistory } from './OrderHistory.jsx';
import { ServiceActions } from './ServiceActions.jsx';

test('history renders one row per dish and escapes names and cancellation notes', () => {
  const { container } = render(<OrderHistory orders={[{ id: 1, status: 'CANCELLED', createdAt: '2026-10-29', note: '<img onerror=bad>', items: [{ product: { name: '<b>Gỏi</b>' }, quantity: 2 }, { product: { name: 'Bia' }, quantity: 1 }] }]} />);
  expect(container.querySelectorAll('li')).toHaveLength(2);
  expect(container.textContent).toContain('<b>Gỏi</b>');
  expect(container.textContent).toContain('<img onerror=bad>');
  expect(container.querySelector('img, b')).toBeNull();
});

test('history screen content preserves details and escapes text without an accordion', () => {
  const orders = [{ id: 'one', createdAt: '2026-10-28T10:00:00Z', status: 'AWAITING_CONFIRMATION', finalAmount: 49000, items: [] },
    { id: 'two', createdAt: '2026-10-28T10:01:00Z', status: 'PENDING', items: [{ product: { name: '<script>bad</script>' }, quantity: 1, kdsStatus: 'DONE' }] }];
  const { container } = render(<OrderHistory orders={orders} />);
  expect(container.firstElementChild).toHaveClass('guest-order-list');
  expect(container.querySelector('details, summary, script')).toBeNull();
  expect(container.textContent).toContain('Chờ xác nhận');
  expect(container.textContent).toContain('<script>bad</script>');
  expect(render(<OrderHistory orders={[]} />).container.textContent).toMatch(/Chưa có lượt gọi món/);
});

test('shared cart lines keep server totals, line identity and accessible destructive controls', () => {
  const { container } = render(<CartLines entries={[{ productId: 7, name: 'Bia <Tiger>', quantity: 2, lineTotal: 45000, sellingPrice: 25000, canOrder: true, note: '"<test>' }]} busy />);
  expect(container.querySelector('[data-remove="7"]')).toHaveAttribute('aria-label', 'Bỏ Bia <Tiger> khỏi giỏ');
  expect(container.textContent).toMatch(/45\.000/);
  expect(container.textContent).not.toMatch(/50\.000|Bỏ món này/);
  expect(container.querySelector('[data-clear-cart]')).toBeNull();
  expect(container.querySelector('[data-note="7"]')).toHaveValue('"<test>');
  expect(container.querySelector('[data-cart-plus="7"]')).toBeDisabled();
});

test('bundle cards show discounted price and a bundle control instead of component steppers', () => {
  const items = [{ productId: 1, name: 'Gỏi', sellingPrice: 60000, quantity: 2, canOrder: true }, { productId: 2, name: 'Cơm', sellingPrice: 40000, quantity: 2, canOrder: true }];
  const { container } = render(<CartLines entries={items} combos={[{ key: '1-2', price: 80000, quantity: 2 }]} productById={() => ({ imageUrl: '/dish.jpg' })} />);
  expect(container.textContent).toMatch(/Combo Gỏi \+ Cơm/);
  expect(container.textContent).toMatch(/160\.000/);
  expect(container.querySelector('[data-combo-plus="1-2"]')).not.toBeNull();
  expect(container.querySelector('.guest-cart-photo')).not.toBeNull();
  expect(container.querySelector('[data-cart-plus]')).toBeNull();
});

test('pending assistance disables only its action and retains short labels', () => {
  const { container } = render(<ServiceActions sessionOpen requests={[{ kind: 'ASSISTANCE' }]} />);
  const buttons = container.querySelectorAll('button');
  expect(buttons).toHaveLength(2);
  expect(buttons[0]).toBeDisabled();
  expect(buttons[1]).toBeEnabled();
  expect(buttons[0].querySelector('span').textContent).toBe('Gọi nhân viên');
  expect(buttons[1].querySelector('span').textContent).toBe('Thanh toán');
  expect([...buttons].every(button => !button.textContent.includes('đã gửi'))).toBe(true);
  expect(container.textContent).toContain('Đã gửi yêu cầu, đang chờ nhân viên');
});

test('sending locks repeat actions, indicates the busy action and hides tools for closed sessions', () => {
  const { container } = render(<ServiceActions sessionOpen busyKind="BILL" />);
  const buttons = container.querySelectorAll('button');
  expect([...buttons].every(button => button.disabled)).toBe(true);
  expect(buttons[0]).not.toHaveAttribute('aria-busy');
  expect(buttons[1]).toHaveAttribute('aria-busy', 'true');
  expect(render(<ServiceActions sessionOpen={false} />).container.innerHTML).toBe('');
});

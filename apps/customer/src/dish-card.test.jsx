// The customer adds a dish without options straight from the card and changes its quantity in place.
import { fireEvent, render } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { DishCard } from './Menu.jsx';

const dish = { id: 5, name: 'Phở bò', sellingPrice: 65000, canOrder: true, maxOrderQuantity: 3, category: { name: 'Món nước' } };

test('"+" adds one portion without opening the details popup', () => {
  const open = vi.fn(), change = vi.fn();
  const { container } = render(<DishCard p={dish} sessionOpen quantity={0} adding={false} open={open} change={change} />);
  fireEvent.click(container.querySelector('[data-menu-add="5"]'));
  expect(change).toHaveBeenCalledWith(1);
  expect(open).not.toHaveBeenCalled();
});

test('a dish in the basket shows − n + and stops at the quantity the stock allows', () => {
  const change = vi.fn();
  const { container } = render(<DishCard p={dish} sessionOpen quantity={3} adding={false} open={vi.fn()} change={change} />);
  expect(container.querySelector('[data-menu-add]')).toBeNull();
  expect(container.querySelector('output[data-quantity="5"]').textContent).toBe('3');
  fireEvent.click(container.querySelector('[data-menu-minus="5"]'));
  expect(change).toHaveBeenCalledWith(-1);
  expect(container.querySelector('[data-menu-plus="5"]')).toBeDisabled();
});

test('a dish with options still opens its details to pick them', () => {
  const open = vi.fn(), change = vi.fn();
  const { container } = render(<DishCard p={{ ...dish, options: [{ id: 1, name: 'Size', choices: [] }] }} sessionOpen quantity={1} adding={false} open={open} change={change} />);
  fireEvent.click(container.querySelector('[data-menu-add="5"]'));
  expect(open).toHaveBeenCalled();
  expect(change).not.toHaveBeenCalled();
});

test('an unavailable dish has no add control and says why', () => {
  const { container } = render(<DishCard p={{ ...dish, canOrder: false, availabilityReason: 'Không đủ nguyên liệu' }} sessionOpen quantity={0} adding={false} open={vi.fn()} change={vi.fn()} />);
  expect(container.querySelector('[data-menu-add], [data-menu-plus]')).toBeNull();
  expect(container.textContent).toContain('Không đủ nguyên liệu');
});

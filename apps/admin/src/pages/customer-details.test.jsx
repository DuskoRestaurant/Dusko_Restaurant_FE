import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { CustomersPage, PromotionsPage, TiersPage } from './CustomerPages.jsx';

afterEach(cleanup);
const engineWith = (detailId, data, page = 'promotions') => ({
  state: { page, detailId, branch: 1, data }, access: () => true, goTo: () => {}, reload: () => {},
  promotionFilter: () => ({ search: '', type: '', isActive: '' }), setPromotionFilter: () => {},
});
const promo = { id: 3, code: 'TET2026', name: 'Khuyến mãi Tết', type: 'PERCENTAGE', value: 15, isActive: true, isDraft: false, minOrderAmount: 0, endsAt: '2026-01-01T00:00:00Z', scopes: [], recentUsages: [] };

test('opening a promotion renders before its data arrives instead of crashing (the page used to go blank)', () => {
  // goTo() renders the detail once with the list's data, then loads the promotion.
  const { container } = render(<PromotionsPage engine={engineWith('3', { promotions: [promo] })} />);
  expect(container.textContent).toContain('Đang tải khuyến mãi');
});

test('a promotion detail shows the promotion of the id in the address, and an expired one as expired', () => {
  const { container, rerender } = render(<PromotionsPage engine={engineWith('3', { promotion: promo })} />);
  expect(container.textContent).toContain('Khuyến mãi Tết · TET2026');
  expect(container.textContent).toContain('Đã hết hạn');
  // A stale promotion from the previous detail is not shown under another id.
  rerender(<PromotionsPage engine={engineWith('4', { promotion: promo })} />);
  expect(container.textContent).toContain('Đang tải khuyến mãi');
});

test('tier and customer details open from the list data', () => {
  const customers = [{ id: 7, fullName: 'Lê Quốc Cường', phone: '0901000003', status: 'ACTIVE', tierId: 2, tier: { id: 2, name: 'Kim cương' }, totalSpent: 9100000, totalOrders: 30, totalVisits: 26 }];
  const tiers = [{ id: 2, code: 'KIMCUONG', name: 'Kim cương', minSpent: 8000000, minOrders: 0, minVisits: 0, sortOrder: 3 }];
  const tier = render(<TiersPage engine={engineWith('2', { tiers, customers }, 'tiers')} />);
  expect(tier.container.textContent).toContain('Hạng Kim cương · KIMCUONG');
  expect(tier.container.textContent).toContain('Lê Quốc Cường');
  cleanup();
  const customer = render(<CustomersPage engine={engineWith('7', { customers }, 'customers')} />);
  expect(customer.container.textContent).toContain('Lê Quốc Cường');
  expect(customer.container.textContent).toContain('Kim cương');
});

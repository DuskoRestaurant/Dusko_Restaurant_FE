import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { BusyButton } from './kit.jsx';
import { OverviewPage } from './OverviewPage.jsx';
import { KitchenPage } from './KitchenPage.jsx';
import { MenuCatalog } from './CatalogPage.jsx';
import { LocationsManager } from './LocationsPage.jsx';
import { InventoryPage } from './InventoryPage.jsx';
import { ForecastPage } from './ForecastPage.jsx';
import { ComboApproval } from './CombosPage.jsx';
import { FpPipeline } from './PipelinePage.jsx';
import { Accounts } from './AccountsPage.jsx';

afterEach(cleanup);
const now = new Date().toISOString();

test('overview shows core numbers, the work waiting and the table mix with engine actions', () => {
  const tables = [
    { id: 1, tableName: 'Bàn 1', status: 'SERVING', partySize: 3, seatingCapacity: 4, billRequested: true, serviceRequestCount: 1 },
    { id: 2, tableName: 'Bàn 2', status: 'SERVING', partySize: 2, seatingCapacity: 4, unconfirmedOrderCount: 2 },
    { id: 3, tableName: 'Bàn 3', status: 'EMPTY', seatingCapacity: 4 },
    { id: 4, tableName: 'Bàn 4', status: 'RESERVED', seatingCapacity: 4 },
  ];
  const engine = { state: { data: {
    dashboard: { todayRevenue: 130000, totalOrdersCount: 2, lowStockCount: 1, lowStockItems: [{ name: 'Gạo', unit: 'kg', currentStock: 3, minStock: 5 }] },
    orders: [], batches: [{ status: 'SCHEDULED', scheduledTime: new Date(Date.now() - 2 * 3600000).toISOString() }, { status: 'COOKING' }], tables,
  } } };
  const { container } = render(<OverviewPage engine={engine} />);
  const values = [...container.querySelectorAll('.ui-metric strong')].map(n => n.textContent);
  expect(values[0]).toMatch(/130\.000/);
  expect(values[1]).toMatch(/65\.000/);
  expect(values.slice(2)).toEqual(['2/4', '5']);
  expect([...container.querySelectorAll('[data-task]')].map(n => n.dataset.task)).toEqual(['bill', 'confirm', 'kitchen', 'stock']);
  expect(container.querySelector('[data-task="stock"] small').textContent).toBe('Gạo');
  expect(container.querySelector('[data-task="kitchen"] [data-action="goto"]').dataset.page).toBe('kitchen');
  expect(container.querySelector('.overview-mix').getAttribute('aria-label')).toBe('Chờ thanh toán: 1, Cần xử lý: 1, Đang phục vụ: 0, Đặt trước: 1, Trống: 1');
  expect(container.querySelector('.overview-recent')).toBeNull();
  expect(container.querySelector('[data-action="reload"] .btn-icon svg')).toBeTruthy();
});
test('overview without the table board still renders and says so', () => {
  const engine = { state: { data: { dashboard: { todayRevenue: 0, totalOrdersCount: 0, lowStockCount: 0 }, orders: [], batches: [], tables: null } } };
  const { container } = render(<OverviewPage engine={engine} />);
  expect(container.textContent).toMatch(/Không có việc cần xử lý/);
  expect(container.textContent).toMatch(/Chưa đọc được danh sách bàn/);
});

test('the busy action button reads "Đang xử lý…" while the engine runs it', () => {
  const engine = { state: { data: { dashboard: { lowStockItems: [] }, orders: [], batches: [] } } };
  const { container, rerender } = render(<BusyButton.Provider value={null}><OverviewPage engine={engine} /></BusyButton.Provider>);
  const button = container.querySelector('[data-action="reload"]');
  rerender(<BusyButton.Provider value={button}><OverviewPage engine={engine} /></BusyButton.Provider>);
  expect(button.textContent).toBe('Đang xử lý…');
  expect(button.getAttribute('aria-busy')).toBe('true');
});

test('kitchen board puts batches in status columns, long waits first, and filters by station chip', async () => {
  const old = new Date(Date.now() - 61 * 60000).toISOString();
  const batch = (id, status, stationType, scheduledTime = now) => ({ id, batchCode: 'BEP-' + id, status, stationType, scheduledTime, totalQuantity: 2, product: { name: 'Món ' + id }, orderItems: [{ id, quantity: 2, order: { table: { tableName: 'Bàn ' + id }, orderCode: 'L-' + id } }] });
  const state = { branch: 1, kitchenLastUpdated: null, kitchenError: null, data: { batches: [batch(2, 'SCHEDULED', 'FRY_STATION'), batch(1, 'SCHEDULED', 'WOK_STATION', old), batch(3, 'COOKING', 'WOK_STATION')], kitchenDispatch: { pendingOrders: 0 } } };
  const engine = { state, access: () => false, api: vi.fn(async () => ({ stationSlots: { WOK_STATION: 1, FRY_STATION: 2 } })), policyProps: vi.fn() };
  const { container } = render(<KitchenPage engine={engine} />);
  await act(async () => {});
  const column = key => [...container.querySelectorAll(`[data-column="${key}"] [data-batch]`)].map(card => card.dataset.batch);
  expect(column('SCHEDULED')).toEqual(['1', '2']);
  expect(column('COOKING')).toEqual(['3']);
  expect(container.querySelector('[data-batch="1"] [data-next]').dataset.stale).toBe('true');
  expect(container.querySelector('[data-batch="3"] [data-next]').dataset.action).toBe('batch-done');
  expect(container.querySelector('[data-station="WOK_STATION"]').dataset.load).toBe('full');
  expect(container.querySelector('[data-station="FRY_STATION"]').dataset.load).toBe('free');
  expect(container.querySelector('[data-action="kitchen-settings"]')).toBeNull();
  fireEvent.click(container.querySelector('[data-station="WOK_STATION"]'));
  expect(column('SCHEDULED')).toEqual(['1']);
  localStorage.removeItem('dusko-admin-kitchen-station');
});

const catalogProducts = Array.from({ length: 28 }, (_, i) => ({ id: i + 1, code: `P${i + 1}`, name: i === 0 ? 'Bò lúc lắc' : `Món ${i + 1}`, categoryId: i < 14 ? 1 : 2, isActive: i !== 1, canOrder: i !== 2, _count: { recipes: i === 3 ? 0 : 1 }, sellingPrice: 59000 }));

test('category deletion is admin-only and untrusted catalog labels are escaped', () => {
  const input = { categories: [{ id: 1, name: '<script>bad</script>' }], products: catalogProducts, admin: false, chef: false };
  const viewer = render(<MenuCatalog {...input} viewState={{ tab: 'groups' }} />);
  expect(viewer.container.querySelector('[data-action="delete-category"]')).toBeNull();
  expect(viewer.container.innerHTML).not.toContain('<script>bad');
  viewer.unmount();
  const admin = render(<MenuCatalog {...input} admin viewState={{ tab: 'groups' }} />);
  expect(admin.container.querySelector('[data-action="delete-category"]').dataset.id).toBe('1');
});

test('catalog filters by category and pages, keeping the view for the next visit', () => {
  const viewState = {};
  const { container } = render(<MenuCatalog categories={[{ id: 1, name: 'Món chính' }, { id: 2, name: 'Đồ uống' }]} products={catalogProducts} admin chef viewState={viewState} />);
  expect(container.querySelector('#catalog-pager [data-pager-total]').textContent).toBe('Tổng: 28 dòng');
  // A group in the "Nhóm món" tab opens the dish list filtered to that group.
  fireEvent.click(container.querySelector('#catalog-tab-groups'));
  fireEvent.click(container.querySelector('[data-menu-category="2"]'));
  expect(container.querySelector('#catalog-category').value).toBe('2');
  expect(container.querySelector('#catalog-pager [data-pager-total]').textContent).toBe('Tổng: 14 dòng');
  fireEvent.change(container.querySelector('#catalog-category'), { target: { value: 'all' } });
  fireEvent.click(container.querySelector('#catalog-pager [aria-label="Trang sau"]'));
  expect(container.querySelector('#catalog-pager [aria-current=page]').textContent).toBe('2');
  expect(viewState).toMatchObject({ category: 'all', page: 2 });
  fireEvent.change(container.querySelector('#catalog-search'), { target: { value: 'bo luc lac' } });
  fireEvent.keyDown(container.querySelector('#catalog-search'), { key: 'Enter' }); // search runs on Enter or after the typing pause
  expect(container.querySelectorAll('.ma-product')).toHaveLength(1);
});

test('locations search tables by name without accents and pages the rest', () => {
  const tables = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, tableName: `Bàn ${String(i + 1).padStart(2, '0')}`, status: i === 1 ? 'SERVING' : 'EMPTY', seatingCapacity: 4 }));
  const { container } = render(<LocationsManager branches={[{ id: 1, name: 'Chi nhánh 1', code: 'CN01' }]} tables={tables} qr={[{ id: 1, qrToken: { isActive: true } }]} branchId={1} admin canManageQr />);
  const visible = () => container.querySelectorAll('.location-table:not([hidden])').length;
  expect(visible()).toBe(10);
  expect(container.querySelector('[data-location-count]').textContent).toBe('12 / 12 bàn');
  expect(container.querySelector('[data-location-table] [data-action="qr-view"]').dataset.id).toBe('1');
  fireEvent.change(container.querySelector('[data-location-search]'), { target: { value: 'ban 02' } });
  fireEvent.keyDown(container.querySelector('[data-location-search]'), { key: 'Enter' });
  expect(visible()).toBe(1);
  fireEvent.change(container.querySelector('[data-location-search]'), { target: { value: '' } });
  fireEvent.change(container.querySelector('[data-location-status]'), { target: { value: 'RESERVED' } });
  expect(container.querySelector('[data-location-empty]').hidden).toBe(false);
  expect(container.querySelector('[data-location-pager]').hidden).toBe(true);
});

test('inventory of the branch filters low stock, pages ten rows and shows the restock suggestion', async () => {
  const ingredients = Array.from({ length: 14 }, (_, i) => ({ id: i + 1, name: `Nguyên liệu ${i + 1}`, unit: 'kg', minStock: 5, currentStock: i, availableStock: i, committedStock: 0, shortage: 0, recipes: [] }));
  const restock = { branch: { id: 1, name: 'Q1' }, windowDays: 14, coverDays: 7, soldPortions: 140, from: '2026-12-01T00:00:00Z', to: '2026-12-15T00:00:00Z', items: [{ ingredientId: 1, name: 'Nguyên liệu 1', unit: 'kg', dailyUse: 1.5, availableStock: 3, safetyStock: 2, suggestedQuantity: 9.5, daysOfCover: 2 }] };
  const engine = { state: { branch: 1, branches: [{ id: 1, name: 'Q1' }], date: '2026-12-10', data: { ingredients, history: [] } }, access: () => true, api: async () => restock };
  const { container } = render(<InventoryPage engine={engine} />);
  const shown = () => container.querySelectorAll('[data-inventory-row]:not([hidden])').length;
  expect(shown()).toBe(10);
  expect(container.querySelector('#inventory-clear').disabled).toBe(true);
  fireEvent.change(container.querySelector('#inventory-filter'), { target: { value: 'low' } });
  expect(shown()).toBe(6);
  expect(container.querySelector('[data-inventory-row]:not([hidden]) [data-action="adjust-stock"]').dataset.id).toBe('1');
  fireEvent.click(container.querySelector('#inventory-clear'));
  expect(container.querySelector('.mod-pager [data-pager-total]').textContent).toBe('Tổng: 14 dòng');
  // Restock suggestion and history live in their own tabs; the chosen tab survives a page reload.
  fireEvent.click(container.querySelector('#inventory-tab-restock'));
  expect(engine.state.inventoryTab).toBe('restock');
  expect(await screen.findByText('9,5 kg')).toBeTruthy();
  expect(container.querySelector('#restock-days').value).toBe('7');
  fireEvent.click(container.querySelector('#inventory-tab-history'));
  expect(container.textContent).toContain('Chưa có giao dịch');
});

test('forecast only offers the purchase plan for verified real data', () => {
  const row = { productId: 1, predictedQuantity: 4, modelType: 'LSTM', dataScope: 'REAL', sourceScope: 'REAL', runId: 'r1', explanation: { source: { from: 'a', to: 'b', orderCount: 3, realOrders: 3, syntheticOrders: 0, totalQuantity: 9, observedDays: 9 } } };
  const state = { branch: 1, date: '2026-12-10', forecastResultBranch: 1, forecastResultScope: 'REAL', forecastResultDate: '2026-12-11', data: { forecast: [row], forecastProducts: [{ id: 1, name: 'Cơm gà' }] } };
  const engine = { state, access: () => false, api: vi.fn(), forecast: vi.fn() };
  const { container, rerender } = render(<ForecastPage engine={engine} />);
  expect(container.querySelector('[data-action="ai-plan"]')).toBeTruthy();
  expect(container.querySelector('.forecast-dish strong').textContent).toBe('Cơm gà');
  state.data.forecast = [{ ...row, preview: true, dataScope: 'DEMO' }];
  rerender(<ForecastPage engine={engine} />);
  expect(container.querySelector('[data-action="ai-plan"]')).toBeNull();
  expect(container.querySelector('.ai-data-notice .ui-alert__title').textContent).toBe('Bản xem thử · Dữ liệu mô phỏng');
  fireEvent.change(container.querySelector('#forecast-scope'), { target: { value: 'DEMO' } });
  expect(state.forecastScope).toBe('DEMO');
  expect(engine.forecast).toHaveBeenCalled();
});

test('combo approval validates the price before asking to confirm and offers quick discounts', async () => {
  const request = vi.fn(async () => ({ combos: [{ id: '1-2', items: [{ name: 'Cơm gà' }, { name: 'Trà đào' }], total: 100000, price: null, approved: false, rank: 1 }], saved: [] }));
  const { findByText, container } = render(<ComboApproval request={request} branchId={1} />);
  await findByText('Giá và ưu đãi combo');
  fireEvent.click(container.querySelector('[data-quick-discount="15"]'));
  expect(container.querySelector('[data-price]').value).toBe('85000');
  expect(container.querySelector('[data-saving]').textContent).toMatch(/15\.000/);
  fireEvent.change(container.querySelector('[data-price]'), { target: { value: '101000' } });
  expect(container.querySelector('[data-saving]').textContent).toBe('Giá combo phải lớn hơn 0 và thấp hơn tổng giá lẻ');
  fireEvent.click(container.querySelector('[data-approve="true"]'));
  await findByText('Nhập giá combo lớn hơn 0 và thấp hơn tổng giá lẻ.');
  expect(request).toHaveBeenCalledTimes(1);
});

test('combo approval shows exact blocking reasons and lets managers widen filters in one click', async () => {
  const goToPipeline = vi.fn();
  const request = vi.fn(async path => {
    if (path === '/api/settings') return { settings: { fpSupport: 0.02, fpConfidence: 0.2, fpLift: 1 } };
    return {
      combos: [], totalCandidates: 0, limit: 10,
      dataset: { id: 'ds-1', from: '2026-10-01', to: '2026-10-30', transactions: 120 },
      thresholds: { support: 0.05, confidence: 0.3, lift: 1.2, maxLength: 3 },
      diagnostics: { hasDataset: true, rawRuleCount: 0, skippedNoRecipe: 0, skippedOutOfStock: 0, skippedInactive: 0, skippedDrinksOnly: 0, unavailableSamples: [], emptyReason: 'NO_RULES' },
      message: 'Chưa tìm thấy cặp món đủ mạnh với mức lọc hiện tại.',
    };
  });
  const { findByText, container } = render(<ComboApproval request={request} branchId={1} goToPipeline={goToPipeline} />);
  await findByText('Chưa tìm thấy cặp món đủ mạnh');
  expect(container.textContent).toMatch(/01\/10\/2026 → 30\/10\/2026/);
  fireEvent.click(container.querySelector('[data-go-pipeline]'));
  expect(goToPipeline).toHaveBeenCalledTimes(1);
  fireEvent.click(container.querySelector('[data-widen-settings]'));
  await waitFor(() => expect(request).toHaveBeenCalledWith('/api/settings', expect.objectContaining({ method: 'PUT' })));
});

test('FP-Growth restores the last result of the open dataset and offers to relax thresholds when no rule passes', async () => {
  const dataset = { _id: 'ds-1', from: '2026-10-01', to: '2026-11-29', emptyOrders: 0, columns: [{ id: 1, name: 'Cơm' }], rows: [{ orderId: 1, origin: 'REAL', raw: [{ productId: 1, quantity: 1 }], bits: [1] }] };
  const result = { patternCount: 2, ruleCount: 0, patterns: [], rules: [], elapsedMs: 1, source: 'MongoDB', datasetId: 'ds-1', transactions: 1, thresholds: { support: 0.5, confidence: 0.5, lift: 1, maxLength: 3 } };
  const goToCombos = vi.fn();
  const request = vi.fn(async path => {
    if (path.includes('/datasets')) return { datasets: [{ id: 'ds-1', from: '2026-10-01', to: '2026-11-29', transactionCount: 1, columnCount: 1, createdAt: now }] };
    if (path.includes('/settings')) return { settings: { fpSupport: 0.05, fpConfidence: 0.3, fpLift: 1.2, fpMaxLength: 3 } };
    return { dataset };
  });
  const { container } = render(<FpPipeline request={request} branchId={1} retained={{ datasetId: 'ds-1', result }} canApproveCombos goToCombos={goToCombos} />);
  await waitFor(() => expect(container.querySelector('#fp-mine').disabled).toBe(false));
  // No auto-chosen range and no "loaded" status line.
  expect(container.querySelector('#fp-form input[name=from]').value).toBe('');
  expect(container.textContent).not.toMatch(/Đã tải bộ dữ liệu/);
  expect(container.querySelector('.fp-empty')).toBeTruthy();
  expect(container.querySelector('[data-relax="all"]')).toBeTruthy();
  expect(container.querySelector('#fp-mine').disabled).toBe(false);
  expect(container.querySelector('[data-quick-range="30"]')).toBeTruthy();
  expect(container.querySelector('[data-preset="broad"]')).toBeTruthy();
  expect(container.querySelector('#fp-go-combos')).toBeTruthy();
});

test('accounts list filters by role and the edit form reports when nothing changed', async () => {
  const users = [{ id: 1, username: 'admin', fullName: 'Quản trị', role: 'ADMIN', branchId: null, isActive: true }, { id: 2, username: 'phucvu', fullName: 'Phục vụ A', role: 'WAITER', branchId: 1, isActive: true }];
  const request = vi.fn(async () => users);
  const list = render(<Accounts request={request} branches={[{ id: 1, name: 'Quận 1' }]} userId={1} goTo={() => {}} signedOut={() => {}} />);
  await list.findByText('Tổng tài khoản');
  fireEvent.change(list.container.querySelector('#account-role'), { target: { value: 'WAITER' } });
  expect([...list.container.querySelectorAll('tbody tr')].map(tr => tr.dataset.filtered || '')).toEqual(['1', '']);
  list.unmount();
  const detail = render(<Accounts request={request} branches={[{ id: 1, name: 'Quận 1' }]} userId={1} detailId="2" goTo={() => {}} signedOut={() => {}} />);
  await detail.findByText('Chỉnh sửa thông tin');
  expect(detail.container.querySelector('select[name=branchId]').value).toBe('1');
  fireEvent.submit(detail.container.querySelector('form'));
  await detail.findByText('Chưa có thay đổi nào.');
  expect(request).toHaveBeenCalledTimes(2);
});

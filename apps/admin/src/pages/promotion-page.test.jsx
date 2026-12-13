import { expect, test } from 'vitest';
import { promotionBody, promotionErrors, promotionForm } from './PromotionPage.jsx';

test('each promotion step checks what the server checks', () => {
  const f = promotionForm(null);
  expect(Object.keys(promotionErrors(0, f))).toEqual(['name', 'code', 'value']);
  expect(promotionErrors(0, { ...f, name: 'Tối', code: 'toi10', value: '120' }).value).toBe('Giảm % không vượt quá 100');
  expect(promotionErrors(0, { ...f, name: 'Tối', code: 'toi10', value: '10' })).toEqual({});
  expect(promotionErrors(1, { ...f, type: 'GIFT' }).productId).toBe('Chọn món quà tặng');
  expect(promotionErrors(1, { ...f, type: 'CATEGORY_PERCENTAGE' }).categoryId).toBe('Chọn nhóm món');
  expect(promotionErrors(2, { ...f, startsAt: '2026-12-20', endsAt: '2026-12-10' }).endsAt).toBe('Ngày kết thúc phải sau ngày bắt đầu');
  expect(promotionErrors(2, { ...f, totalLimit: '1.5' }).totalLimit).toMatch(/số nguyên/);
});

test('the body upper-cases the code, builds scopes and leaves the code out of an empty draft', () => {
  const f = { ...promotionForm(null), name: ' Tặng trà ', code: 'tra-dao', type: 'GIFT', value: '1', productId: '5', tierId: '2' };
  expect(promotionBody(f, false)).toMatchObject({ name: 'Tặng trà', code: 'TRA-DAO', scopes: [{ scopeType: 'PRODUCT', productId: 5 }], tierIds: [2], isDraft: false, maxDiscount: null });
  expect(promotionBody({ ...promotionForm(null), name: 'Nháp' }, true)).not.toHaveProperty('code');
  expect(promotionForm({ code: 'NHAP-12AB', name: 'Nháp', scopes: [] }).code).toBe('');
});

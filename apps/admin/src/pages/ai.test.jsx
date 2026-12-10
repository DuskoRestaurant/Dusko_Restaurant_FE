// Rendering checks moved from tests/ai-workflow.test.js and tests/operational-confidence.test.js
// when the explanations became React components (same assertions).
import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { ForecastEvidence, ForecastQualityNotice, ModelQuality, RuleEvidence } from './ai.jsx';

afterEach(cleanup);
const text = element => render(element).container.textContent;

test('forecast exposes source data without technical tutorials', () => {
  const result = text(<ForecastEvidence row={{ modelType: 'BASELINE_MA', predictedQuantity: 30, explanation: { fallbackReason: 'Chưa có mô hình', source: { totalQuantity: 60, observedDays: 2, orderCount: 3, realOrders: 2, syntheticOrders: 1, from: '2026-10-01', to: '2026-10-30', daily: [{ date: '2026-10-02', quantity: 60 }], historicalHours: [{ hour: 11, quantity: 60 }] } } }} />);
  expect(result).toMatch(/60 suất đã bán · 2 ngày có bán/);
  expect(result).not.toMatch(/÷|đầu ra thô|Ngày đặc trưng/);
  expect(result).toMatch(/2 thật, 1 mô phỏng/);
  expect(text(<ForecastEvidence row={{}} />)).toMatch(/Chạy lại dự báo/);
});

test('basket explanation shows denominators rather than unsupported causal claims', () => {
  const result = text(<RuleEvidence rule={{ support: 0.2, confidence: 0.5, lift: 2, evidence: { total: 100, together: 20, antecedent: 40, consequent: 25 } }} />);
  expect(result).toMatch(/20 \/ 100 hóa đơn/);
  expect(result).toMatch(/20 \/ 40 hóa đơn/);
  expect(result).toMatch(/50%/);
});

test('simulation results and thin data are flagged; model quality claims stay modest', () => {
  expect(text(<ForecastQualityNotice rows={[{ preview: true }]} />)).toMatch(/Không dùng để lập dự trù/);
  expect(text(<ForecastQualityNotice rows={[{ dataScope: 'REAL', sourceScope: 'REAL', explanation: { source: { observedDays: 2, syntheticOrders: 0 } } }]} />)).toMatch(/ít hơn 7 ngày/);
  expect(text(<ModelQuality evaluation={{ model: { samples: 10, mae: 2 }, baseline: { mae: 4 } }} />)).not.toMatch(/chính xác 100%/);
});

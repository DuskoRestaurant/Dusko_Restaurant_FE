import { FilterSelect, DateRangeField } from '@dusko/ui/react/components.jsx';
// Dự báo & combo: dish demand forecast, items bought together, model checks (ADMIN).
// Running the forecast, basket analysis, purchase plan and combo preparation stay engine actions.
import { number } from '@dusko/core/api.js';
import { ProductPhoto } from '@dusko/features/service/ProductPhoto.jsx';
import { forecastSummary } from '../ai-workflow.js';
import { ForecastEvidence, ForecastNextStep, ForecastQualityNotice, ForecastTraining, RuleEvidence } from './ai.jsx';
import { Btn, Field, PageTitle } from './kit.jsx';

export const aiDay = (offset = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bangkok' }).format(new Date(Date.now() + offset * 86400000));

function Baskets({ engine }) {
  const ai = engine.state.aiAnalysis || {}, baskets = ai.baskets;
  const admin = engine.access(['ADMIN']);
  let output = <p className="ai-idle">Chưa có kết quả phân tích.</p>;
  if (ai.basketError) output = <p className="error-panel">{ai.basketError}</p>;
  else if (baskets) output = <>
    <p className="ai-source">{`${number(baskets.transactions)} hóa đơn · ${number(baskets.realOrders)} đơn thật · ${number(baskets.syntheticOrders)} đơn mô phỏng`}<br />{`Khoảng phân tích: ${baskets.from} → ${baskets.to}`}</p>
    {baskets.rules.length ? <>
      <div className="ai-rule-list">{baskets.rules.map((rule, index) => (
        <article key={index} className="ai-rule"><div><strong>{rule.antecedents.join(' + ')}</strong><span className="ai-rule-arrow">→ Gợi ý thêm</span><strong>{rule.consequents.join(' + ')}</strong></div><p>{`${number(rule.confidence * 100)}% hóa đơn có nhóm món đầu cũng có món gợi ý.`}</p><details><summary>Căn cứ gợi ý</summary><RuleEvidence rule={rule} /></details></article>
      ))}</div>
      <div className="ai-decision"><Btn label={admin ? 'Chuẩn bị combo để duyệt giá' : 'Chuẩn bị dữ liệu đề xuất combo'} action="ai-prepare-combos" /></div>
    </> : <p>Chưa có nhóm món đạt ngưỡng trong khoảng ngày này.</p>}
  </>;
  return (
    <section id="ai-combos" className="panel ai-section"><header className="ai-section-head"><div><h2>Món thường mua cùng</h2></div></header>
      <div className="forecast-toolbar filter-row"><DateRangeField label="Khoảng ngày phân tích mua kèm" fromId="basket-from" toId="basket-to" defaultValue={{ from: ai.from || '', to: ai.to || '' }} required clearable /><Btn label="Tìm nhóm món phù hợp" action="analyze-baskets" className="btn primary filter-row-end" /></div>
      <div className="ai-output" aria-live="polite">{output}</div>
    </section>
  );
}

export function ForecastPage({ engine }) {
  const { state } = engine;
  const scope = state.forecastScope || 'REAL';
  const results = state.forecastResultBranch === state.branch && state.forecastResultScope === scope ? state.data.forecast : undefined;
  const products = state.data.forecastProducts || [];
  const dishes = results ? [...results].sort((a, b) => b.predictedQuantity - a.predictedQuantity) : [];
  const summary = forecastSummary(dishes);
  const dateLabel = state.forecastResultDate ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'long' }).format(new Date(`${state.forecastResultDate}T12:00:00+07:00`)) : '';
  return <>
    <PageTitle heading="Dự báo & combo" />
    <section id="ai-prepare" className="panel forecast-controls"><header className="ai-section-head"><div><h2>Dự báo nhu cầu</h2></div></header>
      <div className="forecast-toolbar filter-row">
        <FilterSelect label="Nguồn dữ liệu" id="forecast-scope" value={scope} onChange={event => { state.forecastScope = event.target.value; engine.forecast(); }}><option value="REAL">Dữ liệu vận hành · Đơn thật</option><option value="DEMO">Xem thử · Đơn mô phỏng</option></FilterSelect>
        <Field label="Ngày cần chuẩn bị"><input type="date" id="forecast-date" defaultValue={state.date} /></Field>
        <Btn label="Ước tính nhu cầu món" action="run-forecast" className="btn primary filter-row-end" />
      </div>
    </section>
    <section className="panel forecast-main" aria-live="polite">
      {dishes.length ? <>
        <ForecastQualityNotice rows={dishes} />
        <div className="forecast-result-heading"><div><h2>{dishes.some(row => row.preview) ? 'Kết quả minh họa từ dữ liệu mô phỏng' : 'Nhu cầu dự kiến để lên kế hoạch'}</h2><p>{`Dự kiến cho ${dateLabel}`}</p></div><span>{`${dishes.length} món`}</span></div>
        <div className="forecast-results">{dishes.map(r => {
          const product = r.product || products.find(p => p.id === r.productId) || { name: `Món ${r.productId}` };
          return <article key={r.productId} className="forecast-dish"><ProductPhoto product={product} /><div className="forecast-dish-name"><strong>{product.name}</strong><span>{r.modelType === 'LSTM' ? 'Theo mô hình đã học' : 'Theo trung bình lịch sử'}</span></div><div className="forecast-quantity"><b>{number(r.predictedQuantity)}</b><span>suất</span></div><ForecastEvidence row={r} /></article>;
        })}</div>
        <div className="ai-summary"><span><b>{number(summary.portions)}</b>{` suất dự kiến / ${summary.dishes} món`}</span><span>{`${summary.learned} món dùng mô hình · ${summary.historical} món dùng lịch sử`}</span></div>
        <ForecastNextStep rows={dishes} dateLabel={dateLabel} />
      </> : <div className="forecast-placeholder"><h2>{results ? 'Chưa đủ dữ liệu bán hàng' : 'Chưa có dự báo'}</h2><p>{results ? 'Không có lịch sử bán hàng phù hợp cho ngày đã chọn.' : 'Chọn nguồn dữ liệu và ngày cần chuẩn bị, rồi bấm Ước tính nhu cầu món.'}</p></div>}
    </section>
    <Baskets engine={engine} />
    {engine.access(['ADMIN']) ? <div id="forecast-training"><ForecastTraining request={engine.api} branchId={state.branch} products={products} /></div> : null}
  </>;
}

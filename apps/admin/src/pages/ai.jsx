// Explanations shown with forecasts and basket rules (same markup as ai-explanations.js / forecast-quality.js).
import { useRef, useState } from 'react';
import { Alert } from '@dusko/ui/react/components.jsx';
import { forecastCanPlan } from '../forecast-quality.js';
import { Btn } from './kit.jsx';

const number = value => value != null && Number.isFinite(Number(value)) ? new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(Number(value)) : '—';

export function ModelQuality({ evaluation }) {
  if (!evaluation) return null;
  return <p>{`Kiểm chứng: ${evaluation.model?.samples ?? '—'} ngày · Sai số trung bình ${number(evaluation.model?.mae)} suất · Trung bình lịch sử ${number(evaluation.baseline?.mae)} suất`}</p>;
}

export function ForecastEvidence({ row }) {
  const source = row.explanation?.source, model = row.explanation?.model;
  if (!source) return <p className="ai-source">Thiếu thông tin nguồn. Chạy lại dự báo.</p>;
  return (
    <details className="ai-evidence"><summary>Nguồn dự báo</summary>
      <p>{`${source.from} → ${source.to} · UTC+7`}</p>
      <p>{`${number(source.orderCount)} hóa đơn · ${number(source.realOrders)} thật, ${number(source.syntheticOrders)} mô phỏng`}</p>
      <p>{`${number(source.totalQuantity)} suất đã bán · ${number(source.observedDays)} ngày có bán`}</p>
      <p>{`Phương pháp: ${row.modelType === 'LSTM' ? 'Mô hình dự báo' : 'Trung bình lịch sử'}`}</p>
      {row.modelType === 'LSTM' ? <ModelQuality evaluation={model?.evaluation} /> : null}
    </details>
  );
}

export function RuleEvidence({ rule }) {
  const c = rule.evidence;
  if (!c) return <p>Chưa có số liệu mua kèm.</p>;
  return <>
    <p>{`${number(c.together)} / ${number(c.total)} hóa đơn có cả hai nhóm món.`}</p>
    <p>{`${number(c.together)} / ${number(c.antecedent)} hóa đơn có nhóm món đầu cũng mua nhóm gợi ý (${number(rule.confidence * 100)}%).`}</p>
  </>;
}

export function ForecastQualityNotice({ rows }) {
  if (!rows?.length) return null;
  if (rows.some(row => row.preview || row.dataScope === 'DEMO')) return <Alert tone="warning" title="Bản xem thử · Dữ liệu mô phỏng" className="ai-data-notice">Không dùng để lập dự trù mua hàng.</Alert>;
  if (rows.some(row => row.dataScope !== 'REAL' || row.sourceScope !== 'REAL' || row.explanation?.source?.syntheticOrders !== 0)) return <Alert tone="warning" title="Chưa xác minh nguồn dữ liệu của kết quả này" className="ai-data-notice">Chọn Dữ liệu vận hành và chạy lại trước khi lập dự trù mua hàng.</Alert>;
  const sparse = rows.filter(row => Number(row.explanation?.source?.observedDays) < 7);
  return sparse.length ? <Alert tone="info" title="Ít dữ liệu bán hàng" className="ai-data-notice">{`${sparse.length} món có ít hơn 7 ngày bán; kết quả của các món này kém chắc chắn hơn.`}</Alert> : null;
}

export function ForecastNextStep({ rows, dateLabel }) {
  if (!forecastCanPlan(rows)) return null;
  return <div className="ai-decision"><p>{`${dateLabel} · Nhu cầu chi nhánh đang chọn · Kho chung`}</p><Btn plain type="button" action="ai-plan" label="Lập dự trù nguyên liệu" /></div>;
}

/** Kiểm chứng mô hình dự báo theo món (ADMIN). */
export function ForecastTraining({ request, branchId, products }) {
  const [product, setProduct] = useState('');
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const ready = useRef(null), mounted = useRef(true), selected = useRef('');
  selected.current = product;
  const check = async () => {
    if (busy || !product) { if (!product) setStatus('Chọn món cần kiểm tra trước.'); return; }
    setBusy(true); setStatus('Đang kiểm tra hóa đơn thật đã thanh toán…');
    try {
      const result = await request(`/api/forecast/training-readiness?branchId=${branchId}&productId=${product}`);
      if (!mounted.current || product !== selected.current) return;
      if (result.training?.running) { setStatus(<p>Đang kiểm chứng mô hình.</p>); return; }
      ready.current = result.ready ? product : null;
      setStatus(<>
        <p>{`${result.consecutiveDays} / ${result.requiredDays} ngày bán thật liên tiếp đã hoàn tất.${result.observedThrough ? ` Dữ liệu gần nhất: ${result.observedThrough}.` : ''}`}</p>
        {result.ready ? <button className="btn" data-training-start="" onClick={train}>Học và kiểm chứng mô hình</button> : <p>Chưa đủ dữ liệu để kiểm chứng.</p>}
        {result.latestEvaluation ? <><p><strong>{`Lần kiểm chứng gần nhất: ${result.latestEvaluation.activated ? 'đạt yêu cầu' : 'chưa kích hoạt'}`}</strong></p><ModelQuality evaluation={result.latestEvaluation.evaluation} /></> : null}
      </>);
    } catch (error) { if (mounted.current) setStatus(error.message); }
    finally { if (mounted.current) setBusy(false); }
  };
  const train = async event => {
    if (ready.current !== selected.current) return;
    event.currentTarget.disabled = true;
    setBusy('training'); setStatus(<p>Đang học và kiểm chứng mô hình…</p>);
    try {
      const result = await request('/api/forecast/train', { method: 'POST', body: { branchId, productId: Number(selected.current), epochs: 50 } });
      if (!mounted.current) return;
      setStatus(<><p><strong>{result.activated ? 'Mô hình đạt kiểm chứng và đã được kích hoạt' : 'Chưa kích hoạt mô hình mới'}</strong></p><p>{result.message}</p><ModelQuality evaluation={result.evaluation} /><p>Chạy lại ước tính nhu cầu để lấy kết quả hiện hành.</p></>);
    } catch (error) { if (mounted.current) setStatus(`${error.message} Chưa xác nhận hoàn tất; không bấm gửi liên tục. Dự báo hiện tại vẫn có thể sử dụng.`); }
    finally { ready.current = null; if (mounted.current) setBusy(false); }
  };
  return (
    <details className="panel ai-training" ref={node => { mounted.current = Boolean(node); }}><summary>Kiểm chứng mô hình dự báo theo món</summary>
      <label>Món cần kiểm tra<select data-training-product="" value={product} disabled={busy === 'training'} onChange={event => { ready.current = null; setStatus(null); setProduct(event.target.value); }}><option value="">Chọn món</option>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <button className="btn secondary" data-training-check="" disabled={Boolean(busy)} onClick={check}>Kiểm tra dữ liệu</button>
      <div data-training-status="" role="status" aria-live="polite">{status}</div>
    </details>
  );
}

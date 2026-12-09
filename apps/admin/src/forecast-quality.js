import {escapeHtml as e} from '@dusko/core/api.js';
import {alertMarkup} from '@dusko/ui/components/feedback.js';

export function forecastCanPlan(rows) {
  return Boolean(rows?.length) && rows.every(row => !row.preview && row.dataScope === 'REAL' && row.sourceScope === 'REAL' && row.runId && row.explanation?.source?.syntheticOrders === 0);
}

export function forecastQualityNotice(rows) {
  if (!rows?.length) return '';
  if (rows.some(row => row.preview || row.dataScope === 'DEMO')) {
    return alertMarkup({tone:'warning',title:'Bản xem thử · Dữ liệu mô phỏng',message:'Không dùng để lập dự trù mua hàng.',className:'ai-data-notice'});
  }
  if(rows.some(row => row.dataScope !== 'REAL' || row.sourceScope !== 'REAL' || row.explanation?.source?.syntheticOrders !== 0)) {
    return alertMarkup({tone:'warning',title:'Chưa xác minh nguồn dữ liệu của kết quả này',message:'Chọn Dữ liệu vận hành và chạy lại trước khi lập dự trù mua hàng.',className:'ai-data-notice'});
  }
  const sparse = rows.filter(row => Number(row.explanation?.source?.observedDays) < 7);
  return sparse.length?alertMarkup({tone:'info',title:'Ít dữ liệu bán hàng',message:`${sparse.length} món có ít hơn 7 ngày bán; kết quả của các món này kém chắc chắn hơn.`,className:'ai-data-notice'}):'';
}

export function modelQualityMarkup(evaluation) {
  if (!evaluation) return '';
  const number = value => Number.isFinite(Number(value)) ? new Intl.NumberFormat('vi-VN',{maximumFractionDigits:2}).format(Number(value)) : '—';
  return `<p>Kiểm chứng: ${e(evaluation.model?.samples ?? '—')} ngày · Sai số trung bình ${number(evaluation.model?.mae)} suất · Trung bình lịch sử ${number(evaluation.baseline?.mae)} suất</p>`;
}

export function forecastNextStepMarkup(rows, dateLabel) {
  if(!forecastCanPlan(rows))return '';
  return `<div class="ai-decision"><p>${e(dateLabel)} · Nhu cầu chi nhánh đang chọn · Kho chung</p><button type="button" class="btn primary" data-action="ai-plan">Lập dự trù nguyên liệu</button></div>`;
}

import {modelQualityMarkup} from './forecast-quality.js';
import {escapeHtml as e} from '@dusko/core/api.js';

const number = value => value != null && Number.isFinite(Number(value)) ? new Intl.NumberFormat('vi-VN', {maximumFractionDigits: 2}).format(Number(value)) : '—';

export function forecastEvidenceMarkup(row){
 const source=row.explanation?.source,model=row.explanation?.model;
 if(!source)return '<p class="ai-source">Thiếu thông tin nguồn. Chạy lại dự báo.</p>';
 return `<details class="ai-evidence"><summary>Nguồn dự báo</summary><p>${e(source.from)} → ${e(source.to)} · UTC+7</p><p>${number(source.orderCount)} hóa đơn · ${number(source.realOrders)} thật, ${number(source.syntheticOrders)} mô phỏng</p><p>${number(source.totalQuantity)} suất đã bán · ${number(source.observedDays)} ngày có bán</p><p>Phương pháp: ${row.modelType==='LSTM'?'Mô hình dự báo':'Trung bình lịch sử'}</p>${row.modelType==='LSTM'?modelQualityMarkup(model?.evaluation):''}</details>`;
}

export function ruleEvidenceMarkup(rule){
 const c=rule.evidence;
 if(!c)return '<p>Chưa có số liệu mua kèm.</p>';
 return `<p>${number(c.together)} / ${number(c.total)} hóa đơn có cả hai nhóm món.</p><p>${number(c.together)} / ${number(c.antecedent)} hóa đơn có nhóm món đầu cũng mua nhóm gợi ý (${number(rule.confidence*100)}%).</p>`;
}

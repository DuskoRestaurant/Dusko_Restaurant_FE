// Cấu hình chi nhánh: values the manager may change instead of rules fixed in code
// (combo suggestions, FP-Growth thresholds, restock suggestion window and days of cover).
import { useEffect, useState } from 'react';
import { ratioToPercent } from '../fp-rules.js';
import { Btn, Empty, PageTitle } from './kit.jsx';

const PERCENT_KEYS = new Set(['fpSupport', 'fpConfidence']);
const toUiForm = settings => Object.fromEntries(
  Object.entries(settings).map(([key, value]) => [key, PERCENT_KEYS.has(key) ? ratioToPercent(value) : value]),
);
const toApiValue = (key, raw) => PERCENT_KEYS.has(key) ? Number(raw) / 100 : Number(raw);

const FIELD_LABELS = {
  fpSupport: 'Tần suất xuất hiện tối thiểu (%)',
  fpConfidence: 'Tỷ lệ gọi kèm tối thiểu (%)',
  fpLift: 'Mức độ liên hệ tối thiểu',
};

const GROUPS = [
  ['Gợi ý combo', ['comboSuggestionLimit', 'fpSupport', 'fpConfidence', 'fpLift', 'fpMaxLength'], 'Ngưỡng phân tích và số gợi ý hiển thị trên tab Gợi ý từ dữ liệu bán. Tần suất và tỷ lệ gọi kèm nhập theo %.'],
  ['Gợi ý nhập nguyên liệu', ['restockWindowDays', 'restockCoverDays'], 'Số ngày lịch sử bán dùng để tính lượng tiêu thụ và số ngày dự trữ mặc định.'],
  ['Kiểm kê', ['stockVariancePercent'], 'Dòng kiểm kê chênh lệch so với tồn hệ thống quá ngưỡng này (tính trên tồn hoặc lượng dùng từ lần kiểm trước, lấy số lớn hơn) phải ghi lý do.'],
  ['Màn hình bếp', ['kitchenWarnMinutes', 'kitchenLateMinutes'], 'Bàn chờ món (đã chờ cộng thời gian còn lại theo tải bếp) vượt các mốc này được báo trên màn hình bếp và được ưu tiên trong hàng đợi.'],
];

export function SettingsPage({ engine }) {
  const { api, state } = engine;
  const admin = engine.access(['ADMIN']), manager = engine.access(['ADMIN', 'MANAGER']);
  const branchId = admin ? (Number(state.detailId) || Number(state.settingsBranchId) || state.branch) : state.branch;
  const [data, setData] = useState(null), [form, setForm] = useState({}), [error, setError] = useState(''), [saving, setSaving] = useState(false);
  useEffect(() => { setData(null); setError(''); api(`/api/settings?branchId=${branchId}`).then(result => { setData(result); setForm(toUiForm(result.settings)); }, failure => setError(failure.message)); }, [api, branchId]);
  if (error && !data) return <Empty title="Không tải được cấu hình" detail={error} />;
  if (!data) return <p role="status">Đang tải cấu hình…</p>;
  const branchName = (state.data?.branches || state.branches || []).find(b => b.id === branchId)?.name || `Chi nhánh #${branchId}`;
  const changed = Object.keys(form).filter(key => Math.abs(toApiValue(key, form[key]) - data.settings[key]) > 1e-9);
  async function save(event) {
    event.preventDefault(); setError(''); setSaving(true);
    try { const result = await api('/api/settings', { method: 'PUT', body: { branchId, settings: Object.fromEntries(changed.map(key => [key, toApiValue(key, form[key])])) } }); setData(result); setForm(toUiForm(result.settings)); engine.toast('Đã lưu cấu hình.'); }
    catch (failure) { setError(failure.message); } finally { setSaving(false); }
  }
  return <form className="settings-page" onSubmit={save}>
    <PageTitle heading={`Cấu hình · ${branchName}`} tools={<><Btn label="Quay lại Chi nhánh" action="goto-locations" kind="secondary" />{manager ? <Btn label={saving ? 'Đang lưu…' : 'Lưu cấu hình'} action="settings-save" type="submit" disabled={saving || !changed.length} /> : null}</>} />
    {GROUPS.map(([title, keys, help]) => <section key={title} className="panel settings-group"><h2>{title}</h2><p className="mod-sub">{help}</p>
      <div className="ui-form-grid">{keys.map(key => {
        const field = data.fields[key];
        const isPct = PERCENT_KEYS.has(key);
        const min = isPct ? ratioToPercent(field.min) : field.min;
        const max = isPct ? ratioToPercent(field.max) : field.max;
        const def = isPct ? ratioToPercent(field.default) : field.default;
        const label = FIELD_LABELS[key] || (isPct ? `${field.label} (%)` : field.label);
        return <label key={key} className="ui-field"><span className="ui-field__label">{label}</span>
          <input type="number" name={key} min={min} max={max} step={field.integer ? 1 : 'any'} value={form[key] ?? ''} disabled={!manager} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} />
          <small className="mod-sub">{`Từ ${min}${isPct ? '%' : ''} đến ${max}${isPct ? '%' : ''} · mặc định ${def}${isPct ? '%' : ''}`}</small></label>;
      })}</div></section>)}
    {error ? <p className="ui-alert ui-alert--danger" role="alert">{error}</p> : null}
  </form>;
}

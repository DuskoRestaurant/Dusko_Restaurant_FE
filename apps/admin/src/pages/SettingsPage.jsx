// Cấu hình chi nhánh: values the manager may change instead of rules fixed in code
// (combo suggestions, FP-Growth thresholds, restock suggestion window and days of cover).
import { useEffect, useState } from 'react';
import { Btn, Empty, PageTitle } from './kit.jsx';

const GROUPS = [
  ['Gợi ý combo', ['comboSuggestionLimit', 'fpSupport', 'fpConfidence', 'fpLift', 'fpMaxLength'], 'Ngưỡng khai phá và số gợi ý hiển thị trên màn hình Combo. Gợi ý vẫn cần người quản lý duyệt trước khi bán.'],
  ['Gợi ý nhập nguyên liệu', ['restockWindowDays', 'restockCoverDays'], 'Số ngày lịch sử bán dùng để tính lượng tiêu thụ và số ngày dự trữ mặc định.'],
  ['Kiểm kê', ['stockVariancePercent'], 'Dòng kiểm kê chênh lệch so với tồn hệ thống quá ngưỡng này (tính trên tồn hoặc lượng dùng từ lần kiểm trước, lấy số lớn hơn) phải ghi lý do.'],
  ['Màn hình bếp', ['kitchenWarnMinutes', 'kitchenLateMinutes'], 'Bàn chờ món (đã chờ cộng thời gian còn lại theo tải bếp) vượt các mốc này được báo trên màn hình bếp và được ưu tiên trong hàng đợi.'],
];

export function SettingsPage({ engine }) {
  const { api, state } = engine, branchId = state.branch;
  const manager = engine.access(['ADMIN', 'MANAGER']);
  const [data, setData] = useState(null), [form, setForm] = useState({}), [error, setError] = useState(''), [saving, setSaving] = useState(false);
  useEffect(() => { api(`/api/settings?branchId=${branchId}`).then(result => { setData(result); setForm(result.settings); }, failure => setError(failure.message)); }, [api, branchId]);
  if (error && !data) return <Empty title="Không tải được cấu hình" detail={error} />;
  if (!data) return <p role="status">Đang tải cấu hình…</p>;
  const branchName = (state.branches || []).find(b => b.id === branchId)?.name || `Chi nhánh #${branchId}`;
  const changed = Object.keys(form).filter(key => Number(form[key]) !== data.settings[key]);
  async function save(event) {
    event.preventDefault(); setError(''); setSaving(true);
    try { const result = await api('/api/settings', { method: 'PUT', body: { branchId, settings: Object.fromEntries(changed.map(key => [key, Number(form[key])])) } }); setData(result); setForm(result.settings); engine.toast('Đã lưu cấu hình.'); }
    catch (failure) { setError(failure.message); } finally { setSaving(false); }
  }
  return <form className="settings-page" onSubmit={save}>
    <PageTitle heading={`Cấu hình · ${branchName}`} text="Mỗi chi nhánh tự điều chỉnh các thông số vận hành. Giá trị mặc định ghi dưới từng ô." tools={manager ? <Btn label={saving ? 'Đang lưu…' : 'Lưu cấu hình'} action="settings-save" type="submit" disabled={saving || !changed.length} /> : null} />
    {GROUPS.map(([title, keys, help]) => <section key={title} className="panel settings-group"><h2>{title}</h2><p className="mod-sub">{help}</p>
      <div className="ui-form-grid">{keys.map(key => { const field = data.fields[key]; return <label key={key} className="ui-field"><span className="ui-field__label">{field.label}</span>
        <input type="number" name={key} min={field.min} max={field.max} step={field.integer ? 1 : 'any'} value={form[key] ?? ''} disabled={!manager} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))} />
        <small className="mod-sub">{`Từ ${field.min} đến ${field.max} · mặc định ${field.default}`}</small></label>; })}</div></section>)}
    {error ? <p className="ui-alert ui-alert--danger" role="alert">{error}</p> : null}
  </form>;
}

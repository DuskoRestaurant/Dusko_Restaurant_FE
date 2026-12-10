// Kitchen targets and capacity: the policy form above the kitchen board (same markup as the former
// mountKitchenPolicy(); kitchen-scheduling.css applies unchanged). Loads on first open, previews a
// schedule or saves the policy; nothing is sent while a request is in flight.
import { useEffect, useRef, useState } from 'react';
import { kitchenClock, kitchenStations } from './kitchen-scheduling.js';

const policyOptions = {
  mode: { OFF: 'Tắt đề xuất', SHADOW: 'Chạy thử', ADVISORY: 'Hiển thị đề xuất cho bếp' },
  priority: { BALANCED: 'Cân bằng', SPEED: 'Giảm thời gian chờ', STABLE: 'Hạn chế đổi lịch' },
};
const Options = ({ choices }) => Object.entries(choices).map(([key, label]) => <option key={key} value={key}>{label}</option>);

function PolicyForm({ policy, busy, onSubmit, onInput, onReload }) {
  const off = busy || undefined;
  return (
    <form className="ks-form" onSubmit={onSubmit} onInput={onInput}>
      <div className="ks-fields">
        <label>Muốn đủ món trong bao lâu?<input name="target" type="number" required min="5" max="90" defaultValue={policy.targetCompletionMinutes} disabled={off} /><small>Phút từ lúc bếp nhận một lượt gọi.</small></label>
        <label>Các món nên ra cách nhau bao lâu?<input name="gap" type="number" required min="0" max="30" defaultValue={policy.targetDishGapMinutes} disabled={off} /><small>Phút giữa món đầu và món cuối cùng lượt.</small></label>
        <label>Ưu tiên khi đông khách<select name="priority" defaultValue={policy.priority} disabled={off}><Options choices={policyOptions.priority} /></select></label>
        <label>Chế độ<select name="mode" defaultValue={policy.mode} disabled={off}><Options choices={policyOptions.mode} /></select><small>Chạy thử tính lịch để đánh giá. Chế độ đề xuất đưa giờ nấu lên KDS.</small></label>
      </div>
      <fieldset><legend>Số mẻ nấu đồng thời ở mỗi trạm</legend><div className="ks-fields">{Object.entries(kitchenStations).map(([key, label]) =>
        <label key={key}>{label}<input name={key} type="number" required min="0" max="8" defaultValue={policy.stationSlots[key]} disabled={off} /></label>,
      )}</div><small>Nhập 0 để loại trạm khỏi lập lịch. Nếu trạm đó còn mẻ, bếp dùng thứ tự tiếp nhận. Thời lượng lấy từ thực đơn.</small></fieldset>
      <p className="ks-help">Nhập mục tiêu phục vụ, khai báo khả năng thực tế của bếp, rồi xem thử lịch trước khi lưu. Khi quá tải, hệ thống báo số lượt có thể trễ.</p>
      {policy.solverConfigured ? null : <p className="ks-notice">Chi nhánh sẽ dùng thứ tự tiếp nhận khi dịch vụ lập lịch chưa được kết nối.</p>}
      <div className="ks-actions"><button className="btn secondary" type="submit" value="preview" disabled={off}>Xem thử lịch</button><button className="btn primary" type="submit" value="save" disabled={off}>Lưu cấu hình</button><button className="btn secondary" type="button" data-ks-reload="" disabled={off} onClick={onReload}>Tải cấu hình</button></div>
    </form>
  );
}

/** request(path, config); getBatches() gives the board's batches for naming preview rows; onSaved() after a save. */
export function KitchenPolicy({ request, branchId, getBatches, onSaved }) {
  const [policy, setPolicy] = useState(null);
  const [formKey, setFormKey] = useState(0);
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false), policyRef = useRef(null), controller = useRef(null);
  useEffect(() => { const own = new AbortController(); controller.current = own; return () => own.abort(); }, []);
  const call = (path, config) => request(`/api/kds/branches/${branchId}${path}`, { ...config, signal: controller.current?.signal });
  const aborted = () => !!controller.current?.signal.aborted;
  const say = message => { if (!aborted()) setStatus(message); };
  const begin = () => { if (busyRef.current) return false; busyRef.current = true; return true; };
  const end = () => { busyRef.current = false; if (!aborted()) setBusy(false); };

  async function load() {
    if (!begin()) return;
    say('Đang tải cấu hình bếp…');
    try {
      const next = await call('/operating-policy');
      if (aborted()) return;
      policyRef.current = next;
      setPolicy(next); setFormKey(key => key + 1); setPreview(null);
      say('');
    } catch (error) { say(error.message); }
    finally { busyRef.current = false; }
  }

  async function submit(event) {
    event.preventDefault();
    const current = policyRef.current;
    if (busyRef.current || !current) return;
    const fields = new FormData(event.currentTarget);
    const body = {
      expectedVersion: current.version, mode: fields.get('mode'), priority: fields.get('priority'),
      targetCompletionMinutes: Number(fields.get('target')), targetDishGapMinutes: Number(fields.get('gap')),
      stationSlots: Object.fromEntries(Object.keys(kitchenStations).map(key => [key, Number(fields.get(key))])),
    };
    begin(); setBusy(true); setPreview(null);
    const saving = event.nativeEvent.submitter?.value === 'save';
    say(saving ? 'Đang lưu cấu hình…' : 'Đang tính lịch xem thử…');
    try {
      if (saving) {
        policyRef.current = await call('/operating-policy', { method: 'PUT', body });
        say('Đã lưu cấu hình cho chi nhánh.');
        if (!aborted()) onSaved();
      } else {
        const result = await call('/schedules/preview', { method: 'POST', body });
        if (aborted()) return;
        if (result.status !== 'READY') { say(result.reason || 'Hiện không có mẻ chờ để xếp lịch.'); return; }
        const batches = new Map(getBatches().map(batch => [batch.id, batch]));
        const items = [...result.assignments].sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
        say(`Lịch xem thử có ${result.lateOrders} lượt dự kiến vượt mục tiêu.`);
        setPreview(items.map(item => {
          const batch = batches.get(item.batchId);
          return { id: item.batchId, text: `${batch?.product?.name ?? `Mẻ #${item.batchId}`} · ${kitchenStations[batch?.stationType] || ''} · ${kitchenClock(item.startAt)}–${kitchenClock(item.endAt)}` };
        }));
      }
    } catch (error) { say(error.message); }
    finally { end(); }
  }

  return (
    <details className="ks-policy" onToggle={event => { if (event.currentTarget.open && !policyRef.current) void load(); }}>
      <summary>Mục tiêu và năng lực bếp</summary>
      <div data-ks-form="">{policy ? <PolicyForm key={formKey} policy={policy} busy={busy} onSubmit={submit} onInput={() => setPreview(null)} onReload={() => void load()} /> : null}</div>
      <p className="ks-status" role="status">{status}</p>
      <div data-ks-preview="">{preview ? <ol className="ks-preview">{preview.map((item, index) => <li key={`${item.id}-${index}`}>{item.text}</li>)}</ol> : null}</div>
    </details>
  );
}

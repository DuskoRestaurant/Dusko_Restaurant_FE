// Staff kitchen screen: batches by state, start/finish actions, live updates with a poll fallback.
// Same markup as the previous mountKitchen() (kitchen-workspace.css applies unchanged).
import '../service/operational-notices.css';
import './kitchen-scheduling.css';
import './kitchen-workspace.css';
import { useEffect, useRef, useState } from 'react';
import { watchChanges } from '@dusko/core/live-updates.js';
import { DispatchNotice } from './DispatchNotice.jsx';
import { readDispatchStatus } from './kitchen-dispatch.js';
import { kitchenAgeText } from './kitchen-view.js';
import { kitchenAssignments, readKitchenSchedule, sortKitchenBatches } from './kitchen-scheduling.js';
import { KitchenScheduleNotice, KitchenTiming } from './KitchenSchedule.jsx';

const STATUS = { SCHEDULED: 'Chờ làm', COOKING: 'Đang làm', COMPLETED: 'Đã hoàn thành' };
const TABS = [['SCHEDULED', 'Chờ làm'], ['COOKING', 'Đang làm'], ['COMPLETED', 'Đã hoàn thành']];

// Scheduled batches waiting at least 60 minutes need verification (elapsed time, not a promised cook time).
function ReceivedTime({ batch }) {
  if (batch.status === 'COMPLETED') return null;
  const received = Date.parse(batch.scheduledTime);
  if (!Number.isFinite(received)) return <p className="kw-wait">Chưa có giờ nhận mẻ.</p>;
  const elapsed = Math.max(0, Date.now() - received);
  const late = batch.status === 'SCHEDULED' && elapsed >= 60 * 60 * 1000;
  return <p className={`kw-wait${late ? ' is-late' : ''}`}>Từ lúc nhận: <strong>{kitchenAgeText(elapsed)}</strong>{late ? <span>Chờ lâu · Cần kiểm tra</span> : null}</p>;
}

export function KitchenWorkspace({ request, branchId, pollMs = 15000 }) {
  const [view, setView] = useState({ batches: [], finished: [], schedule: null, dispatch: null, updated: null, failed: false, error: '' });
  const [filter, setFilter] = useState('SCHEDULED');
  const [busy, setBusy] = useState(false);
  const live = useRef({ disposed: false, pending: null, again: false, busy: false, controller: null, batches: [] });

  // Coalesced refresh: one request at a time, one more if something changed meanwhile, none while an action runs.
  const refresh = useRef(null);
  refresh.current = () => {
    const l = live.current;
    if (l.disposed) return Promise.resolve();
    if (l.busy) { l.again = true; return Promise.resolve(); }
    if (l.pending) { l.again = true; return l.pending; }
    l.pending = (async () => {
      try {
        const data = await request(`/api/kds/batches?branchId=${branchId}`, { signal: l.controller.signal });
        const [schedule, dispatch] = await Promise.all([readKitchenSchedule(request, branchId, l.controller.signal), readDispatchStatus(request, branchId)]);
        if (l.disposed) return;
        l.batches = data;
        setView(v => ({ ...v, batches: data, schedule, dispatch, updated: new Date(), failed: false, error: v.failed ? '' : v.error }));
      } catch (err) {
        if (l.disposed) return;
        setView(v => ({ ...v, failed: true, schedule: null, error: `${err.message} Dữ liệu cũ vẫn được giữ lại. Nhấn Làm mới để thử lại.` }));
      } finally {
        l.pending = null;
        if (l.again && !l.disposed && !l.busy) { l.again = false; refresh.current(); }
      }
    })();
    return l.pending;
  };

  useEffect(() => {
    const l = live.current;
    l.disposed = false; l.controller = new AbortController();
    const run = () => refresh.current();
    const stopLive = watchChanges(request, run, '/api/live', { onEvent: run, onStatus: () => {} });
    const timer = setInterval(() => { if (!document.hidden) run(); }, pollMs);
    const onVisible = () => { if (!document.hidden) run(); };
    document.addEventListener('visibilitychange', onVisible);
    run();
    return () => { l.disposed = true; l.controller.abort(); stopLive(); clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [request, branchId, pollMs]);

  async function advance(id, next) {
    const l = live.current;
    if (l.busy || l.disposed) return;
    l.busy = true; setBusy(true);
    if (l.pending) await l.pending;
    if (l.disposed) return;
    const batch = l.batches.find(b => String(b.id) === String(id));
    if (!batch) { l.busy = false; setBusy(false); refresh.current(); return; }
    setView(v => ({ ...v, error: '' }));
    try {
      await request(`/api/kds/batches/${batch.id}/status`, { method: 'PATCH', body: { branchId, status: next }, signal: l.controller.signal });
      if (l.disposed) return;
      if (next === 'COMPLETED') setView(v => ({ ...v, finished: [{ ...batch, status: 'COMPLETED' }, ...v.finished.filter(b => b.id !== batch.id)].slice(0, 30) }));
    } catch (err) { if (!l.disposed) setView(v => ({ ...v, error: err.message })); }
    finally { l.busy = false; if (!l.disposed) { setBusy(false); refresh.current(); } }
  }

  const { batches, finished, schedule, dispatch, updated, failed, error } = view;
  const assignments = kitchenAssignments(schedule, batches);
  const selected = filter === 'COMPLETED' ? finished : sortKitchenBatches(batches.filter(b => b.status === filter), assignments);
  const sync = `${failed ? 'Chưa cập nhật được dữ liệu' : updated ? 'Đã cập nhật' : 'Đang tải dữ liệu…'}${updated ? ` · Lần cuối ${updated.toLocaleTimeString('vi-VN')}` : ''}`;
  return (
    <section className="kw-workspace">
      <div className="kw-heading"><div><h2>Nhà bếp</h2></div><button type="button" data-kw-refresh="" onClick={() => { setView(v => ({ ...v, error: '' })); refresh.current(); }}>Làm mới</button></div>
      <p data-kw-sync="" role="status">{sync}</p>
      <p data-kw-error="" role="alert" hidden={!error}>{error}</p>
      <div data-kw-dispatch=""><DispatchNotice status={dispatch} /></div>
      <div data-ks-notice=""><KitchenScheduleNotice schedule={schedule} assignments={assignments} /></div>
      <div className="kw-tabs" aria-label="Trạng thái mẻ bếp">{TABS.map(([id, label]) => <button key={id} type="button" data-kw-filter={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label} <b>{id === 'COMPLETED' ? finished.length : batches.filter(b => b.status === id).length}</b></button>)}</div>
      <div className="kw-list">
        {filter === 'COMPLETED' ? <p className="kw-history-note">Hoàn thành trong phiên này · Tối đa 30 mẻ</p> : null}
        {selected.length ? selected.map(batch => (
          <article key={batch.id} className="kw-ticket">
            <div className="kw-ticket-heading"><h3>{batch.product?.name || 'Món ăn'}</h3><strong>{`${batch.totalQuantity} suất`}</strong></div>
            <p>{`Mẻ ${batch.batchCode || batch.id} · ${STATUS[batch.status]}`}</p>
            <ReceivedTime batch={batch} />
            <KitchenTiming assignment={assignments.get(batch.id)} cooking={batch.status === 'COOKING'} />
            <ul>{(batch.orderItems || []).map((item, i) => <li key={item.id ?? i}><strong>{`${item.order?.table?.tableName || 'Mang đi'} · ${item.quantity} suất${item.isGift ? ' · Quà tặng' : ''}`}</strong>{item.note ? <p>{item.note}</p> : null}</li>)}</ul>
            {batch.status !== 'COMPLETED' ? <button type="button" data-kw-batch={batch.id} data-next={batch.status === 'SCHEDULED' ? 'COOKING' : 'COMPLETED'} disabled={busy} onClick={() => advance(batch.id, batch.status === 'SCHEDULED' ? 'COOKING' : 'COMPLETED')}>{batch.status === 'SCHEDULED' ? 'Bắt đầu nấu' : 'Đã làm xong'}</button> : null}
          </article>
        )) : <p className="kw-empty">Không có mẻ ở trạng thái này.</p>}
      </div>
    </section>
  );
}

// Staff kitchen screen: the shared kitchen board (KitchenBoard.jsx) with live updates and a poll fallback.
import '../service/operational-notices.css';
import './kitchen-scheduling.css';
import './kitchen-workspace.css';
import { useEffect, useRef, useState } from 'react';
import { watchChanges } from '@dusko/core/live-updates.js';
import { DispatchNotice } from './DispatchNotice.jsx';
import { readDispatchStatus } from './kitchen-dispatch.js';
import { kitchenAssignments, readKitchenSchedule } from './kitchen-scheduling.js';
import { KitchenScheduleNotice } from './KitchenSchedule.jsx';
import { KitchenBoard, openKitchenSettings, useSavedStation, useStationSlots } from './KitchenBoard.jsx';

const DONE_VISIBLE = 15 * 60 * 1000;

export function KitchenWorkspace({ request, branchId, pollMs = 15000, canConfigure = false }) {
  const [view, setView] = useState({ batches: [], finished: [], schedule: null, dispatch: null, updated: null, failed: false, error: '' });
  const [station, setStation] = useSavedStation();
  const [settingsKey, setSettingsKey] = useState(0);
  const slots = useStationSlots(request, branchId, settingsKey);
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
      if (next === 'COMPLETED') setView(v => ({ ...v, finished: [{ ...batch, status: 'COMPLETED', completedAt: new Date().toISOString() }, ...v.finished.filter(b => b.id !== batch.id)].slice(0, 30) }));
    } catch (err) { if (!l.disposed) setView(v => ({ ...v, error: err.message })); }
    finally { l.busy = false; if (!l.disposed) { setBusy(false); refresh.current(); } }
  }

  const { batches, finished, schedule, dispatch, updated, failed, error } = view;
  const assignments = kitchenAssignments(schedule, batches);
  // Batches finished here stay in the done column until the server lists them (or 15 minutes pass).
  const listed = new Set(batches.map(b => b.id));
  const recent = finished.filter(b => !listed.has(b.id) && Date.now() - Date.parse(b.completedAt) < DONE_VISIBLE);
  const sync = `${failed ? 'Chưa cập nhật được dữ liệu' : updated ? 'Đã cập nhật' : 'Đang tải dữ liệu…'}${updated ? ` · Lần cuối ${updated.toLocaleTimeString('vi-VN')}` : ''}`;
  return (
    <section className="kw-workspace">
      <div className="kitchen-head">
        <h2>Nhà bếp</h2>
        <div className="kitchen-head__tools">
          {canConfigure ? <button type="button" data-kw-settings="" onClick={() => openKitchenSettings({ request, branchId, getBatches: () => live.current.batches, onSaved: () => { setSettingsKey(n => n + 1); refresh.current(); } })}>Cấu hình bếp</button> : null}
          <button type="button" data-kw-refresh="" onClick={() => { setView(v => ({ ...v, error: '' })); refresh.current(); }}>Làm mới</button>
        </div>
      </div>
      <p className="kitchen-sync" data-kw-sync="" role="status">{sync}</p>
      <p data-kw-error="" role="alert" hidden={!error}>{error}</p>
      <div data-kw-dispatch=""><DispatchNotice status={dispatch} /></div>
      <div data-ks-notice=""><KitchenScheduleNotice schedule={schedule} assignments={assignments} /></div>
      <KitchenBoard batches={[...batches, ...recent]} assignments={assignments} slots={slots} station={station} onStation={setStation} busy={busy} onAdvance={(batch, next) => advance(batch.id, next)} />
    </section>
  );
}

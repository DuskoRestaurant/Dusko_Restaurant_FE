// Màn hình bếp: batches by state and station, live updates, start/finish actions (handled by the engine).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { number } from '@dusko/core/api.js';
import { Alert } from '@dusko/ui/react/components.jsx';
import { DispatchNotice } from '@dusko/features/kitchen/DispatchNotice.jsx';
import { KitchenScheduleNotice, KitchenTiming } from '@dusko/features/kitchen/KitchenSchedule.jsx';
import { kitchenAgeText } from '@dusko/features/kitchen/kitchen-view.js';
import { kitchenAssignments, sortKitchenBatches } from '@dusko/features/kitchen/kitchen-scheduling.js';
import { ProductPhoto } from '@dusko/features/service/ProductPhoto.jsx';
import { Btn, PageTitle } from './kit.jsx';

const STATIONS = { WOK_STATION: 'Bếp xào', STEAM_STATION: 'Bếp hấp', FRY_STATION: 'Bếp chiên', BAR_STATION: 'Quầy pha chế', COLD_DISH: 'Món nguội' };
const STALE_AFTER = 60 * 60 * 1000;
const age = batch => Math.max(0, Date.now() - new Date(batch.scheduledTime).getTime());

/** Time since the batch was received, ticking every second. */
function Age({ batch }) {
  const [, tick] = useState(0);
  useEffect(() => { const timer = setInterval(() => tick(n => n + 1), 1000); return () => clearInterval(timer); }, []);
  return <b data-kitchen-time={batch.scheduledTime}>{kitchenAgeText(age(batch))}</b>;
}

function Ticket({ batch, assignment }) {
  const cooking = batch.status === 'COOKING';
  const stale = !cooking && age(batch) >= STALE_AFTER;
  const codes = [...new Set((batch.orderItems || []).map(item => item.order?.orderCode).filter(Boolean))];
  return (
    <article className={`kitchen-ticket ${cooking ? 'is-cooking' : ''}`} data-batch={batch.id}>
      <div className="kt-heading"><h2>{batch.product?.name || 'Món ăn'}</h2><div className="kt-quantity"><strong>{number(batch.totalQuantity)}</strong><span>suất</span></div></div>
      <div className="kt-meta"><div className="kt-station"><ProductPhoto product={batch.product || {}} className="kt-photo" /><span>{STATIONS[batch.stationType] || batch.stationType}</span></div><span>{cooking ? 'Đang nấu' : 'Chờ nấu'}</span></div>
      <KitchenTiming assignment={assignment} cooking={cooking} />
      <div className="kt-destinations">{(batch.orderItems || []).length ? batch.orderItems.map((item, index) => (
        <div key={item.id ?? index} className="kt-line"><div className="kt-destination"><strong>{item.order?.table?.tableName || 'Mang đi'}</strong><span>{`${number(item.quantity)} suất`}</span></div>{item.note ? <p className="kt-note">{item.note}</p> : null}</div>
      )) : <p>Chưa có thông tin bàn nhận.</p>}</div>
      <div className="kt-bottom"><span>Từ lúc nhận <Age batch={batch} /></span><details><summary>Chi tiết</summary><p>{`Mã mẻ: ${batch.batchCode}`}</p>{codes.map(code => <p key={code}>{`Lượt: ${code}`}</p>)}</details></div>
      <Btn plain className={`btn ${cooking ? 'primary' : 'secondary'} kt-action`} action={cooking ? 'batch-done' : 'batch-cooking'} data-id={batch.id} data-stale={String(stale)} label={cooking ? 'Đã làm xong' : 'Bắt đầu nấu'} />
    </article>
  );
}

function KitchenPanel({ batches = [], status = 'ALL', station = 'ALL', updated, schedule, error, dispatch }) {
  const scoped = batches.filter(b => station === 'ALL' || station === b.stationType);
  const waiting = scoped.filter(b => b.status === 'SCHEDULED');
  const cooking = scoped.filter(b => b.status === 'COOKING');
  const assignments = kitchenAssignments(schedule, batches);
  const selected = sortKitchenBatches(batches.filter(b => (station === 'ALL' || station === b.stationType) && (status === 'ALL' || status === b.status || status === 'STALE' && b.status === 'SCHEDULED' && age(b) >= STALE_AFTER)), assignments);
  const groups = [
    { key: 'stale', name: 'Chờ lâu · cần kiểm tra', items: selected.filter(b => b.status === 'SCHEDULED' && age(b) >= STALE_AFTER), stale: true },
    { key: 'waiting', name: 'Chờ nấu', items: selected.filter(b => b.status === 'SCHEDULED' && age(b) < STALE_AFTER) },
    { key: 'cooking', name: 'Đang nấu', items: selected.filter(b => b.status === 'COOKING') },
  ].filter(group => group.items.length);
  const updatedLabel = updated ? new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(updated) : 'Vừa xong';
  return <>
    <DispatchNotice status={dispatch} />
    {error ? <div className="kitchen-connection-error ui-alert ui-alert--danger" role="alert"><strong className="ui-alert__title">Chưa cập nhật được dữ liệu bếp</strong><p>{`${error}. Đang hiển thị dữ liệu từ lần cập nhật thành công gần nhất. Hệ thống sẽ thử lại mỗi 15 giây.`}</p><Btn plain kind="secondary" action="reload" label="Thử lại" /></div> : null}
    <div className="kitchen-statusline"><span className="kitchen-count-scope">{station === 'ALL' ? 'Toàn chi nhánh' : STATIONS[station]}</span><span><b>{waiting.length}</b> mẻ chờ nấu</span><span><b>{cooking.length}</b> mẻ đang nấu</span><span>{`${selected.length} mẻ đang hiển thị`}</span><small>{`Cập nhật ${updatedLabel}`}</small></div>
    <KitchenScheduleNotice schedule={schedule} assignments={assignments} />
    {groups.length ? groups.map(group => (
      <section key={group.key} className="kitchen-group" data-kitchen-group={group.key}>
        <div className="kg-heading"><h2>{group.name}</h2><span>{`${group.items.length} mẻ`}</span></div>
        {group.stale ? <Alert tone="warning" title="Mẻ đã chờ hơn 60 phút" className="kitchen-alert">Kiểm tra với nhân viên phục vụ trước khi bắt đầu nấu.</Alert> : null}
        <div className="kitchen-grid">{group.items.map(batch => <Ticket key={batch.id} batch={batch} assignment={assignments.get(batch.id)} />)}</div>
      </section>
    )) : <div className="kitchen-empty"><h2>{dispatch?.pendingOrders ? 'Đang chờ món được chuyển tới bếp' : 'Không có mẻ trong bộ lọc này'}</h2><p>Món mới tự xuất hiện sau khi nhân viên nhận yêu cầu. Kiểm tra bộ lọc nếu bạn đang tìm một món cụ thể.</p></div>}
  </>;
}

/** Kitchen targets and capacity: a vanilla form the engine mounts into this element. */
function KitchenPolicy({ engine }) {
  const root = useRef(null);
  useLayoutEffect(() => {
    if (!engine.access(['ADMIN', 'MANAGER'])) return undefined;
    const policy = engine.mountPolicy(root.current);
    return () => policy?.destroy?.();
  }, [engine]);
  return <div id="kitchen-policy" ref={root} />;
}

export function KitchenPage({ engine }) {
  const { state } = engine;
  return <>
    <PageTitle heading="Màn hình bếp" text="Mẻ chờ nấu và đang nấu theo trạm, cập nhật trực tiếp." tools={<><Btn label="Toàn màn hình" action="kitchen-fullscreen" kind="secondary" /><Btn label="Làm mới" action="reload" kind="secondary" /></>} />
    <KitchenPolicy engine={engine} />
    {/* Uncontrolled: the engine reads the change event and refreshes the panel. */}
    <div className="kitchen-controls">
      <label>Hiển thị<select id="kitchen-status" defaultValue={state.kitchenStatus}><option value="ALL">Tất cả món</option><option value="SCHEDULED">Chờ nấu</option><option value="COOKING">Đang nấu</option><option value="STALE">Chờ lâu · cần kiểm tra</option></select></label>
      <label>Khu vực<select id="kitchen-station" defaultValue={state.kitchenStation}><option value="ALL">Tất cả khu vực</option>{Object.entries(STATIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <span>Tự cập nhật mỗi 15 giây</span>
    </div>
    <div id="kds-live" aria-live="polite">
      <KitchenPanel batches={state.data.batches || []} status={state.kitchenStatus} station={state.kitchenStation} updated={state.kitchenLastUpdated} schedule={state.data.kitchenSchedule} dispatch={state.data.kitchenDispatch} error={state.kitchenError} />
    </div>
  </>;
}

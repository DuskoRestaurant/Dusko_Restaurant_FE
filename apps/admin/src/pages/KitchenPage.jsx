// Màn hình bếp: the shared kitchen board (station chips, waiting → cooking → done columns).
// Start / finish clicks are handled by the engine (data-action), which confirms long waits.
import { useState } from 'react';
import { Alert } from '@dusko/ui/react/components.jsx';
import { DispatchNotice } from '@dusko/features/kitchen/DispatchNotice.jsx';
import { KitchenScheduleNotice } from '@dusko/features/kitchen/KitchenSchedule.jsx';
import { kitchenAssignments } from '@dusko/features/kitchen/kitchen-scheduling.js';
import { KitchenBoard, openKitchenSettings, useSavedStation, useStationSlots } from '@dusko/features/kitchen/KitchenBoard.jsx';
import { Btn, PageTitle } from './kit.jsx';

const actionProps = (batch, next) => ({ 'data-action': next === 'COOKING' ? 'batch-cooking' : 'batch-done', 'data-id': batch.id });

export function KitchenPage({ engine }) {
  const { state } = engine;
  const [station, setStation] = useSavedStation('dusko-admin-kitchen-station');
  const [settingsKey, setSettingsKey] = useState(0);
  const slots = useStationSlots(engine.api, state.branch, settingsKey);
  const manager = engine.access(['ADMIN', 'MANAGER']);
  const batches = state.data.batches || [];
  const assignments = kitchenAssignments(state.data.kitchenSchedule, batches);
  const settings = () => { const props = engine.policyProps(); openKitchenSettings({ ...props, onSaved: () => { props.onSaved(); setSettingsKey(n => n + 1); } }); };
  const updated = state.kitchenLastUpdated ? new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(state.kitchenLastUpdated) : null;
  return <>
    <PageTitle heading="Màn hình bếp" tools={<>
      {manager ? <Btn label="Cấu hình bếp" action="kitchen-settings" kind="secondary" onClick={settings} /> : null}
      <Btn label="Toàn màn hình" action="kitchen-fullscreen" kind="secondary" />
      <Btn label="Làm mới" action="reload" kind="secondary" />
    </>} />
    <div id="kds-live" className="kitchen-live" aria-live="polite">
      <DispatchNotice status={state.data.kitchenDispatch} />
      {state.kitchenError ? <Alert tone="danger" title="Chưa cập nhật được dữ liệu bếp" className="kitchen-connection-error">{`${state.kitchenError}. Đang hiển thị dữ liệu từ lần cập nhật thành công gần nhất. Hệ thống sẽ thử lại mỗi 15 giây.`}</Alert> : null}
      <KitchenScheduleNotice schedule={state.data.kitchenSchedule} assignments={assignments} />
      <p className="kitchen-sync">{updated ? `Tự cập nhật · lần cuối ${updated}` : 'Tự cập nhật mỗi 15 giây'}</p>
      <KitchenBoard batches={batches} assignments={assignments} slots={slots} station={station} onStation={setStation} actionProps={actionProps} />
    </div>
  </>;
}

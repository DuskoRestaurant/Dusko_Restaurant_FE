// Màn hình bếp: the shared kitchen board (station chips, waiting → cooking → done columns).
// Start / finish clicks are handled by the engine (data-action), which confirms long waits; the board
// offers undo for a few seconds after each press.
import { useState } from 'react';
import { kitchenAssignments } from '@dusko/features/kitchen/kitchen-scheduling.js';
import { KitchenBoard, openKitchenSettings, useKitchenLoad, useSavedStation, useStationSlots } from '@dusko/features/kitchen/KitchenBoard.jsx';
import { Btn, PageTitle } from './kit.jsx';

const actionProps = (batch, next) => ({ 'data-action': next === 'COOKING' ? 'batch-cooking' : 'batch-done', 'data-id': batch.id });

export function KitchenPage({ engine }) {
  const { state } = engine;
  const [station, setStation] = useSavedStation('dusko-admin-kitchen-station');
  const [settingsKey, setSettingsKey] = useState(0);
  const { slots, stations } = useStationSlots(engine.api, state.branch, settingsKey);
  const manager = engine.access(['ADMIN', 'MANAGER']);
  const batches = state.data.batches || [];
  const kitchenLoad = useKitchenLoad(engine.api, state.branch, batches);
  const assignments = kitchenAssignments(state.data.kitchenSchedule, batches);
  const settings = () => { const props = engine.policyProps(); openKitchenSettings({ ...props, canManageStations: engine.access(['ADMIN']), onSaved: () => { props.onSaved(); setSettingsKey(n => n + 1); } }); };
  return <>
    <PageTitle heading="Màn hình bếp" tools={<>
      {manager ? <Btn label="Cấu hình bếp" action="kitchen-settings" kind="secondary" onClick={settings} /> : null}
      <Btn label="Toàn màn hình" action="kitchen-fullscreen" kind="secondary" />
      <Btn label="Làm mới" action="reload" kind="secondary" />
    </>} />
    <div id="kds-live" className="kitchen-live" aria-live="polite">
      <KitchenBoard kitchenLoad={kitchenLoad} batches={batches} assignments={assignments} slots={slots} stations={stations} station={station} onStation={setStation} actionProps={actionProps}
        onUndo={({ id }) => engine.undoBatch(id)} status={{ updatedAt: state.kitchenLastUpdated, failed: Boolean(state.kitchenError), dispatch: state.data.kitchenDispatch }} />
    </div>
  </>;
}

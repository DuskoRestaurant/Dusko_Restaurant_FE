// Kitchen board shared by the staff kitchen app and the admin kitchen page: station chips with their
// load, then three columns (waiting → cooking → done) like a task board. A card moves to the next
// column with one large button, never by dragging. Waiting batches are numbered in cooking order:
// the suggested schedule when it is on, otherwise first come first served, and long waits go first.
import './kitchen-board.css';
import { useEffect, useState } from 'react';
import { createElement } from 'react';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { DialogFrame } from '@dusko/ui/react/DialogFrame.jsx';
import { KitchenPolicy } from './KitchenPolicy.jsx';
import { kitchenAgeText } from './kitchen-view.js';
import { kitchenClock, kitchenStations, sortKitchenBatches } from './kitchen-scheduling.js';

export const STALE_AFTER = 60 * 60 * 1000;
const COLUMNS = [['SCHEDULED', 'Chờ nấu', 'Chờ'], ['COOKING', 'Đang nấu', 'Đang nấu'], ['COMPLETED', 'Xong · chờ mang ra', 'Xong']];
const amount = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });
const rounded = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const since = (value, now) => Math.max(0, now - Date.parse(value));
export const isStale = (batch, now = Date.now()) => batch.status === 'SCHEDULED' && since(batch.scheduledTime, now) >= STALE_AFTER;

/** Re-renders every `ms` so the timers on the cards move. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(timer); }, [ms]);
  return now;
}

/** Concurrent batches each station can cook (the kitchen settings); null while unknown. */
export function useStationSlots(request, branchId, reloadKey = 0) {
  const [slots, setSlots] = useState(null);
  useEffect(() => {
    let live = true;
    request(`/api/kds/branches/${branchId}/operating-policy`).then(policy => { if (live) setSlots(policy?.stationSlots || null); }).catch(() => { if (live) setSlots(null); });
    return () => { live = false; };
  }, [request, branchId, reloadKey]);
  return slots;
}

/** "Bàn 03 ×1 · Bàn 07 ×2": one entry per table, takeaway last. */
export function batchTables(batch) {
  const tables = new Map();
  for (const item of batch.orderItems || []) {
    const name = item.order?.table?.tableName || 'Mang đi';
    tables.set(name, (tables.get(name) || 0) + item.quantity);
  }
  return [...tables].map(([name, quantity]) => `${name} ×${quantity}`).join(' · ');
}

/** Ingredients for the whole batch: recipe quantity × portions, and what to take from storage (waste included). */
export function batchIngredients(batch) {
  const portions = Number(batch.totalQuantity) || 0;
  return (batch.product?.recipes || []).filter(row => row.ingredient && row.quantity > 0).map(row => {
    const net = row.quantity * portions, waste = Number(row.wasteRate) || 0;
    return { id: row.ingredient.id, name: row.ingredient.name, unit: row.ingredient.unit, net, raw: waste > 0 && waste < 1 ? net / (1 - waste) : net };
  });
}

/** Load of each station: cooking against its slots, and how many wait. */
export function stationLoad(batches, slots) {
  return Object.entries(kitchenStations).map(([key, label]) => {
    const cooking = batches.filter(b => b.stationType === key && b.status === 'COOKING').length;
    const waiting = batches.filter(b => b.stationType === key && b.status === 'SCHEDULED').length;
    const capacity = slots?.[key] ?? null;
    const tone = capacity ? (cooking >= capacity ? 'full' : cooking > 0 ? 'busy' : 'free') : cooking ? 'busy' : 'free';
    return { key, label, cooking, waiting, capacity, tone };
  });
}

/** Cooking order of the waiting column: long waits first, then the suggested schedule or arrival order. */
export function waitingOrder(batches, assignments, now = Date.now()) {
  const sorted = sortKitchenBatches(batches, assignments);
  return [...sorted.filter(b => isStale(b, now)), ...sorted.filter(b => !isStale(b, now))];
}

function Card({ batch, position, assignment, now, busy, onAdvance, actionProps }) {
  const next = batch.status === 'SCHEDULED' ? 'COOKING' : batch.status === 'COOKING' ? 'COMPLETED' : null;
  const stale = isStale(batch, now);
  const notes = (batch.orderItems || []).filter(item => item.note).map(item => `${item.order?.table?.tableName || 'Mang đi'}: ${item.note}`);
  const ingredients = batchIngredients(batch);
  const choices = batch.optionLabel || '';
  const timer = batch.status === 'COMPLETED'
    ? `Xong ${Math.floor(since(batch.completedAt || batch.scheduledTime, now) / 60000)} phút trước`
    : `${batch.status === 'COOKING' ? 'Đã nấu' : 'Chờ'} ${kitchenAgeText(since(batch.status === 'COOKING' && batch.startedAt ? batch.startedAt : batch.scheduledTime, now))}`;
  return (
    <article className={`kb-card kb-card--${batch.status.toLowerCase()}${stale ? ' is-stale' : ''}`} data-batch={batch.id} data-station={batch.stationType}>
      <div className="kb-card__head">
        <h3>{position ? <span className="kb-card__order">{`#${position}`}</span> : null}{batch.product?.name || 'Món ăn'}{choices ? <span className="kb-card__choices">{` · ${choices}`}</span> : null}</h3>
        <strong className="kb-card__qty">{`${batch.totalQuantity} suất`}</strong>
      </div>
      <p className="kb-card__tables">{batchTables(batch) || 'Chưa có bàn nhận'}</p>
      {batch.status !== 'COMPLETED' && notes.length ? <ul className="kb-card__notes">{notes.map((note, i) => <li key={i}>{note}</li>)}</ul> : null}
      {batch.status !== 'COMPLETED' && ingredients.length ? (
        <p className="kb-card__ingredients" data-ingredients="">{ingredients.map((row, i) => (
          <span key={row.id ?? i} title={`Lấy kho ${rounded.format(row.raw)} ${row.unit} (đã tính hao hụt)`}>{`${row.name} ${amount.format(row.net)} ${row.unit}`}{row.raw !== row.net ? <small>{` (kho ${rounded.format(row.raw)})`}</small> : null}</span>
        ))}</p>
      ) : null}
      <div className="kb-card__foot">
        <span className={`kb-card__timer${stale ? ' is-late' : ''}`} data-kitchen-time={batch.scheduledTime}>{timer}{stale ? ' · chờ lâu' : ''}</span>
        <span className="kb-card__meta">{assignment && batch.status !== 'COMPLETED' ? `${batch.status === 'COOKING' ? 'Dự kiến xong' : 'Nấu lúc'} ${kitchenClock(batch.status === 'COOKING' ? assignment.endAt : assignment.startAt)}` : kitchenStations[batch.stationType] || ''}</span>
      </div>
      {next ? <button type="button" className={`kb-card__action kb-card__action--${next === 'COOKING' ? 'start' : 'done'}`} data-kw-batch={batch.id} data-next={next} data-stale={String(stale)} disabled={busy}
        onClick={onAdvance ? () => onAdvance(batch, next) : undefined} {...(actionProps?.(batch, next) || {})}>{next === 'COOKING' ? 'Bắt đầu nấu' : 'Đã làm xong'}</button> : null}
    </article>
  );
}

/**
 * batches: waiting, cooking and recently finished batches of the branch; assignments: suggested schedule (Map);
 * slots: concurrent batches per station; station / onStation: the chosen station chip ('' = all);
 * onAdvance(batch, next) or actionProps(batch, next) for pages whose clicks are handled elsewhere.
 */
export function KitchenBoard({ batches, assignments = new Map(), slots = null, station = '', onStation, onAdvance, actionProps, busy = false }) {
  const now = useNow(1000);
  const [view, setView] = useState('SCHEDULED');
  const loads = stationLoad(batches, slots);
  const scoped = batches.filter(b => !station || b.stationType === station);
  const columns = {
    SCHEDULED: waitingOrder(scoped.filter(b => b.status === 'SCHEDULED'), assignments, now),
    COOKING: scoped.filter(b => b.status === 'COOKING').sort((a, b) => Date.parse(a.startedAt || a.scheduledTime) - Date.parse(b.startedAt || b.scheduledTime)),
    COMPLETED: scoped.filter(b => b.status === 'COMPLETED').sort((a, b) => Date.parse(b.completedAt || 0) - Date.parse(a.completedAt || 0)),
  };
  const waitingAll = batches.filter(b => b.status === 'SCHEDULED').length;
  return (
    <div className="kb-board" data-view={view}>
      <div className="kb-stations" role="group" aria-label="Trạm bếp">
        <button type="button" className="kb-chip kb-chip--all" aria-pressed={!station} data-station="" onClick={() => onStation?.('')}>{`Tất cả · chờ ${waitingAll}`}</button>
        {loads.map(load => (
          <button key={load.key} type="button" className={`kb-chip kb-chip--${load.tone}`} aria-pressed={station === load.key} data-station={load.key} onClick={() => onStation?.(station === load.key ? '' : load.key)}>
            <span>{load.label}</span><b>{load.capacity ? `${load.cooking}/${load.capacity}` : `${load.cooking} đang nấu`}</b>{load.waiting ? <small>{`chờ ${load.waiting}`}</small> : null}
          </button>
        ))}
      </div>
      <div className="kb-tabs" role="tablist" aria-label="Cột bếp">{COLUMNS.map(([key, label, short]) => (
        <button key={key} type="button" role="tab" aria-selected={view === key} aria-label={label} data-kw-filter={key} onClick={() => setView(key)}>{short}<b>{columns[key].length}</b></button>
      ))}</div>
      <div className="kb-columns">{COLUMNS.map(([key, label]) => (
        <section key={key} className={`kb-column kb-column--${key.toLowerCase()}`} data-column={key} aria-label={label}>
          <header className="kb-column__head"><h2>{label}</h2><span>{columns[key].length}</span></header>
          <div className="kb-column__list">
            {columns[key].length ? columns[key].map((batch, index) => (
              <Card key={batch.id} batch={batch} position={key === 'SCHEDULED' ? index + 1 : 0} assignment={assignments.get(batch.id)} now={now} busy={busy} onAdvance={onAdvance} actionProps={actionProps} />
            )) : <p className="kb-column__empty">{key === 'SCHEDULED' ? 'Không có mẻ chờ' : key === 'COOKING' ? 'Chưa có mẻ đang nấu' : 'Chưa có mẻ vừa xong'}</p>}
          </div>
        </section>
      ))}</div>
    </div>
  );
}

function KitchenSettingsDialog({ dispose, ...policy }) {
  return (
    <DialogFrame className="kitchen-settings-dialog" title="Cấu hình bếp" size="lg" onClose={dispose}
      footer={<button type="button" className="ui-dialog__button ui-dialog__button--cancel" data-confirm="cancel" onClick={event => event.currentTarget.closest('dialog')?.close()}>Đóng</button>}>
      <KitchenPolicy {...policy} embedded />
    </DialogFrame>
  );
}
/** Kitchen targets and station capacity in a popup (admins and managers). */
export const openKitchenSettings = props => openDialog(dispose => createElement(KitchenSettingsDialog, { dispose, ...props }));

/** The station a cook picked on this device, kept across visits. */
export function useSavedStation(key = 'dusko-kitchen-station') {
  const [station, setStation] = useState(() => { try { return localStorage.getItem(key) || ''; } catch { return ''; } });
  const choose = value => { setStation(value); try { value ? localStorage.setItem(key, value) : localStorage.removeItem(key); } catch { /* private mode */ } };
  return [station, choose];
}

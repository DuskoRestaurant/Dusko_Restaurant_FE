// Kitchen board shared by the staff kitchen app and the admin kitchen page: station chips with their
// load, then three columns (waiting → cooking → done) like a task board. A card moves to the next
// column with one button, never by dragging. Waiting batches are numbered in cooking order: the suggested
// schedule when it is on, otherwise first come first served, and long waits go first. Cards stay short;
// tapping one opens its details (portions per table, ingredients for the batch, cooking steps).
import './kitchen-board.css';
import { useEffect, useState } from 'react';
import { createElement } from 'react';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { DialogFrame } from '@dusko/ui/react/DialogFrame.jsx';
import { KitchenPolicy } from './KitchenPolicy.jsx';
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

/** Who a portion is for: the table name, or "Mang đi #1A2B" (last characters of the order code). */
export function portionOwner(order) {
  const table = order?.table?.tableName?.trim();
  if (table) return /^\d+$/.test(table) ? `Bàn ${table}` : table;
  const code = String(order?.orderCode || '').replace(/[^a-z0-9]/gi, '');
  return code ? `Mang đi #${code.slice(-4).toUpperCase()}` : 'Mang đi';
}

/** Portions per table with each table's notes, in the order the dishes were ordered. */
export function batchPortions(batch) {
  const owners = new Map();
  for (const item of batch.orderItems || []) {
    const name = portionOwner(item.order);
    const row = owners.get(name) || { name, quantity: 0, notes: [] };
    row.quantity += Number(item.quantity) || 0;
    const note = item.note?.trim();
    if (note && !row.notes.includes(note)) row.notes.push(note);
    owners.set(name, row);
  }
  return [...owners.values()];
}

/** "Bàn 03: 1 phần · Bàn 07: 1 phần". */
export function batchTables(batch) {
  return batchPortions(batch).map(row => `${row.name}: ${row.quantity} phần`).join(' · ');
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

const nextStatus = batch => batch.status === 'SCHEDULED' ? 'COOKING' : batch.status === 'COOKING' ? 'COMPLETED' : null;
const actionLabel = next => next === 'COOKING' ? 'Bắt đầu nấu' : 'Đã làm xong';
const dishTitle = batch => `${batch.product?.name || 'Món ăn'}${batch.optionLabel ? ` · ${batch.optionLabel}` : ''}`;

/** "8 phút", "1 giờ 18 phút": whole minutes, so the card does not tick every second. */
export function cardMinutes(ms) {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return 'dưới 1 phút';
  return minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ${minutes % 60 ? ` ${minutes % 60} phút` : ''}`;
}

/** Timer text of a card: how long it waited, when it should be done, or how long ago it finished. */
function cardTimer(batch, assignment, now) {
  if (batch.status === 'COMPLETED') return `Xong ${cardMinutes(since(batch.completedAt || batch.scheduledTime, now))} trước`;
  if (batch.status === 'COOKING') return assignment?.endAt ? `Xong lúc ${kitchenClock(assignment.endAt)}` : `Đã nấu ${cardMinutes(since(batch.startedAt || batch.scheduledTime, now))}`;
  return `Chờ ${cardMinutes(since(batch.scheduledTime, now))}`;
}

function ActionButton({ batch, next, busy, onAdvance, actionProps, onDone, className = '' }) {
  return (
    <button type="button" className={`kb-card__action kb-card__action--${next === 'COOKING' ? 'start' : 'done'} ${className}`.trim()} data-kw-batch={batch.id} data-next={next} data-stale={String(isStale(batch))} disabled={busy}
      {...(actionProps?.(batch, next) || {})}
      onClick={() => { onAdvance?.(batch, next); onDone?.(); }}>{actionLabel(next)}</button>
  );
}

/**
 * One batch in two lines: dish, options and portions; then the timer and the button. A note adds one line
 * between them (the first note, "+n" for more), and finished batches show who the portions are for instead,
 * for whoever carries them out. A clear button over the whole card opens the batch details; the action
 * button sits above it. No stopPropagation: the admin page handles the action through a document listener.
 */
function Card({ batch, position, assignment, now, busy, showStation, onAdvance, actionProps, onOpen }) {
  const next = nextStatus(batch);
  const stale = isStale(batch, now);
  const done = batch.status === 'COMPLETED';
  const notes = batchPortions(batch).flatMap(row => row.notes.map(note => `${row.name}: ${note}`));
  return (
    <article className={`kb-card kb-card--${batch.status.toLowerCase()}${stale ? ' is-stale' : ''}`} data-batch={batch.id} data-station={batch.stationType}>
      <button type="button" className="kb-card__open" aria-haspopup="dialog" aria-label={`Xem chi tiết ${dishTitle(batch)}`} onClick={() => onOpen(batch)} />
      <div className="kb-card__head">
        <h3>{position ? <span className="kb-card__order">{`#${position}`}</span> : null}{batch.product?.name || 'Món ăn'}{batch.optionLabel ? <span className="kb-card__choices">{` · ${batch.optionLabel}`}</span> : null}</h3>
        <strong className="kb-card__qty" aria-label={`${batch.totalQuantity} phần`}>{`×${batch.totalQuantity}`}</strong>
      </div>
      {done ? <p className="kb-card__tables">{batchTables(batch) || 'Chưa có bàn nhận'}</p>
        : notes.length ? <p className="kb-card__note" data-notes={notes.length}><span aria-hidden="true">⚠</span>{notes[0]}{notes.length > 1 ? <b>{` +${notes.length - 1}`}</b> : null}</p> : null}
      <div className="kb-card__foot">
        <span className={`kb-card__timer${stale ? ' is-late' : ''}`} data-kitchen-time={batch.scheduledTime}>{cardTimer(batch, assignment, now)}{stale ? ' · chờ lâu' : ''}{showStation && !stale ? <small>{` · ${kitchenStations[batch.stationType] || ''}`}</small> : null}</span>
        {next ? <ActionButton batch={batch} next={next} busy={busy} onAdvance={onAdvance} actionProps={actionProps} /> : null}
      </div>
    </article>
  );
}

/** Steps ticked on this device, per batch; a cook who reopens the batch sees where they were. */
function useTicks(batchId) {
  const key = `dusko-kitchen-steps-${batchId}`;
  const [ticks, setTicks] = useState(() => { try { return JSON.parse(sessionStorage.getItem(key) || '[]'); } catch { return []; } });
  const toggle = index => setTicks(current => {
    const next = current.includes(index) ? current.filter(item => item !== index) : [...current, index];
    try { sessionStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
  });
  return [ticks, toggle];
}

/** Batch details: portions per table with notes, ingredients for the batch, cooking steps, then the button. */
function BatchDialog({ dispose, batch, assignment, busy, onAdvance, actionProps }) {
  const next = nextStatus(batch);
  const portions = batchPortions(batch);
  const ingredients = batchIngredients(batch);
  const byId = new Map(ingredients.map(row => [row.id, row]));
  const steps = Array.isArray(batch.product?.cookingSteps) ? batch.product.cookingSteps : [];
  const [ticks, toggle] = useTicks(batch.id);
  const close = event => event?.currentTarget?.closest('dialog')?.close();
  const times = [
    batch.scheduledTime ? `Vào bếp ${kitchenClock(batch.scheduledTime)}` : '',
    batch.status === 'COOKING' && assignment?.endAt ? `Dự kiến xong ${kitchenClock(assignment.endAt)}` : batch.status === 'SCHEDULED' && assignment?.startAt ? `Nấu lúc ${kitchenClock(assignment.startAt)}` : '',
    batch.status === 'COMPLETED' && batch.completedAt ? `Xong ${kitchenClock(batch.completedAt)}` : '',
  ].filter(Boolean);
  return (
    <DialogFrame className="kb-detail" title={dishTitle(batch)} size="md" onClose={dispose}
      footer={<>
        <button type="button" className="ui-dialog__button ui-dialog__button--cancel" data-confirm="cancel" onClick={close}>Đóng</button>
        {next ? <ActionButton batch={batch} next={next} busy={busy} onAdvance={onAdvance} actionProps={actionProps} className="ui-dialog__button kb-detail__action"
          onDone={() => setTimeout(() => document.querySelector('dialog.kb-detail')?.close(), 0)} /> : null}
      </>}>
      <p className="kb-detail__meta"><b>{`${batch.totalQuantity} phần`}</b>{[kitchenStations[batch.stationType], ...times].filter(Boolean).map(text => <span key={text}>{text}</span>)}</p>
      <section className="kb-detail__section" aria-label="Phần cho từng bàn">
        <h3>Phần cho từng bàn</h3>
        <ul className="kb-detail__portions">{portions.map(row => (
          <li key={row.name}><span>{row.name}</span><b>{`${row.quantity} phần`}</b>{row.notes.map(note => <p key={note} className="kb-detail__note"><span aria-hidden="true">⚠</span>{note}</p>)}</li>
        ))}</ul>
      </section>
      <section className="kb-detail__section" aria-label="Nguyên liệu">
        <h3>{`Nguyên liệu cho ${batch.totalQuantity} phần`}</h3>
        {ingredients.length ? <ul className="kb-detail__ingredients" data-ingredients="">{ingredients.map(row => (
          <li key={row.id}><span>{row.name}</span><b>{`${amount.format(row.net)} ${row.unit}`}</b>{row.raw !== row.net ? <small>{`lấy kho ${rounded.format(row.raw)} ${row.unit}`}</small> : null}</li>
        ))}</ul> : <p className="kb-detail__empty">Món chưa có định lượng.</p>}
      </section>
      <section className="kb-detail__section" aria-label="Cách nấu">
        <h3>Cách nấu</h3>
        {steps.length ? <ol className="kb-detail__steps">{steps.map((step, index) => {
          const used = (step.ingredientIds || []).map(id => byId.get(id)).filter(Boolean);
          return (
            <li key={index} className={ticks.includes(index) ? 'is-done' : ''}>
              <label>
                <input type="checkbox" checked={ticks.includes(index)} onChange={() => toggle(index)} />
                <span className="kb-detail__step">
                  <b>{`${index + 1}. ${step.text}`}{step.minutes ? <small>{` · ${rounded.format(step.minutes)} phút`}</small> : null}</b>
                  {used.length ? <span className="kb-detail__used">{used.map(row => `${row.name} ${amount.format(row.net)} ${row.unit}`).join(' · ')}</span> : null}
                  {step.note ? <span className="kb-detail__note"><span aria-hidden="true">⚠</span>{step.note}</span> : null}
                </span>
              </label>
            </li>
          );
        })}</ol> : <p className="kb-detail__empty">Món chưa có cách nấu.</p>}
      </section>
    </DialogFrame>
  );
}
/** Opens the details of one batch. */
export const openBatchDetails = props => openDialog(dispose => createElement(BatchDialog, { dispose, ...props }));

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
              <Card key={batch.id} batch={batch} position={key === 'SCHEDULED' ? index + 1 : 0} assignment={assignments.get(batch.id)} now={now} busy={busy} showStation={!station}
                onAdvance={onAdvance} actionProps={actionProps} onOpen={item => openBatchDetails({ batch: item, assignment: assignments.get(item.id), busy, onAdvance, actionProps })} />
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

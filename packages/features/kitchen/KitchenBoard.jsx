// Kitchen board shared by the staff kitchen app and the admin kitchen page: station chips with their
// load, a small connection status, then three columns (waiting → cooking → done) like a task board.
// A card moves to the next column with one button, never by dragging; the card just moved keeps a
// "Hoàn tác" button for 25 seconds (the server allows 30). Waiting batches are numbered in cooking order: the optimiser's schedule,
// otherwise the earliest start deadline, and long waits go first. Every card has the same rows, one fact
// per row on a single line, so all cards are the same size; tapping a card opens its details.
import './kitchen-board.css';
import { useEffect, useRef, useState } from 'react';
import { createElement } from 'react';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { DialogFrame } from '@dusko/ui/react/DialogFrame.jsx';
import { FilterChips } from '@dusko/ui/react/components.jsx';
import { KitchenPolicy } from './KitchenPolicy.jsx';
import { kitchenClock, sortKitchenBatches, stationsFrom } from './kitchen-scheduling.js';

/** Station identity → shared chip tone so every station stands out even when idle. */
const STATION_TONE_BY_CODE = {
  WOK_STATION: 'primary',
  STEAM_STATION: 'info',
  FRY_STATION: 'warning',
  BAR_STATION: 'violet',
  COLD_DISH: 'success',
  GRILL_STATION: 'danger',
  HOT_STATION: 'danger',
};
const STATION_TONE_CYCLE = ['primary', 'info', 'warning', 'violet', 'success', 'danger'];
const stationChipTone = (load, index) => load.tone === 'full' ? 'danger' : (STATION_TONE_BY_CODE[load.key] || STATION_TONE_CYCLE[index % STATION_TONE_CYCLE.length]);

export const STALE_AFTER = 60 * 60 * 1000;
/** A moved card keeps its undo button this long (the server allows 30 seconds). */
export const UNDO_SHOWN_MS = 25000;
const NEW_FLASH_MS = 8000;
const COLUMNS = [['SCHEDULED', 'Chờ nấu', 'Chờ'], ['COOKING', 'Đang nấu', 'Đang nấu'], ['COMPLETED', 'Xong · chờ mang ra', 'Xong']];
const amount = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 3 });
const rounded = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const dayMonth = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit' });
const since = (value, now) => Math.max(0, now - Date.parse(value));
/** after: the branch's "late" threshold from its settings when known, otherwise one hour. */
export const isStale = (batch, now = Date.now(), after = STALE_AFTER) => batch.status === 'SCHEDULED' && since(batch.scheduledTime, now) >= after;

/** Re-renders every `ms` so the timers on the cards move. */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(timer); }, [ms]);
  return now;
}

/** The branch's stations ([{code, name}]) and the batches each can cook at once; slots null while unknown. */
export function useStationSlots(request, branchId, reloadKey = 0) {
  const [kitchen, setKitchen] = useState({ slots: null, stations: null });
  useEffect(() => {
    let live = true;
    request(`/api/kds/branches/${branchId}/operating-policy`)
      .then(policy => { if (live) setKitchen({ slots: policy?.stationSlots || null, stations: policy ? stationsFrom(policy) : null }); })
      .catch(() => { if (live) setKitchen({ slots: null, stations: null }); });
    return () => { live = false; };
  }, [request, branchId, reloadKey]);
  return kitchen;
}

/**
 * Kitchen load estimate from the server (GET /api/kds/branches/:id/load): when each open batch
 * should be ready given the stations' slots, and the tables waiting too long. Reloaded when the
 * batches change and every 30 seconds; null while unknown (the board then works as before).
 */
export function useKitchenLoad(request, branchId, batches = []) {
  const [load, setLoad] = useState(null);
  const signature = batches.map(b => `${b.id}:${b.status}`).join(',');
  useEffect(() => {
    let live = true;
    const read = () => request(`/api/kds/branches/${branchId}/load`).then(value => { if (live) setLoad(value); }, () => { if (live) setLoad(null); });
    read();
    const timer = setInterval(read, 30000);
    return () => { live = false; clearInterval(timer); };
  }, [request, branchId, signature]);
  return load;
}

/** Tables waiting past the branch's thresholds, most urgent first, as one line above the columns. */
export function WaitingTables({ load }) {
  const rank = { late: 0, warning: 1 };
  const tables = (load?.tables || []).filter(t => t.level !== 'ok').sort((a, b) => rank[a.level] - rank[b.level] || b.totalWaitMinutes - a.totalWaitMinutes);
  if (!tables.length) return null;
  return (
    <div className="kb-waiting" role="status" data-kb-waiting="">
      <strong>{`Bàn chờ lâu (đã chờ hoặc sẽ chờ từ ${load.thresholds.warnMinutes} phút)`}</strong>
      <ul>{tables.map(t => <li key={t.tableId} className={`kb-waiting__table is-${t.level}`} data-level={t.level}>{`${/^\d+$/.test(t.tableName) ? `Bàn ${t.tableName}` : t.tableName}: đã chờ ${t.waitedMinutes} phút · xong khoảng ${t.minutesToReady} phút nữa (tổng ${t.totalWaitMinutes} phút)`}</li>)}</ul>
    </div>
  );
}

/** Who a portion is for: the table name, or "Mang về #1A2B" (last characters of the order code). */
export function portionOwner(order) {
  const table = order?.table?.tableName?.trim();
  if (table) return /^\d+$/.test(table) ? `Bàn ${table}` : table;
  const code = String(order?.orderCode || '').replace(/[^a-z0-9]/gi, '');
  return code ? `Mang về #${code.slice(-4).toUpperCase()}` : 'Mang về';
}

/** "Tại bàn", "Mang về" or both, from the orders in the batch. */
export function batchSources(batch) {
  const items = batch.orderItems || [];
  const atTable = item => Boolean(item.order?.table || item.order?.tableId);
  return [items.some(atTable) ? 'Tại bàn' : null, items.some(item => !atTable(item)) ? 'Mang về' : null].filter(Boolean);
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

/** Special requests of a batch: its picked options, then each table's notes. */
export function batchRequests(batch) {
  const notes = batchPortions(batch).flatMap(row => row.notes.map(note => `${row.name}: ${note}`));
  return { options: batch.optionLabel || '', notes };
}

/** Ingredients for the whole batch: recipe quantity × portions, and what to take from storage (waste included). */
export function batchIngredients(batch) {
  const portions = Number(batch.totalQuantity) || 0;
  return (batch.product?.recipes || []).filter(row => row.ingredient && row.quantity > 0).map(row => {
    const net = row.quantity * portions, waste = Number(row.wasteRate) || 0;
    return { id: row.ingredient.id, name: row.ingredient.name, unit: row.ingredient.unit, net, raw: waste > 0 && waste < 1 ? net / (1 - waste) : net };
  });
}

/**
 * Load of each station: cooking against its slots, and how many wait. stations: [{code, name}] in order;
 * a batch on a station missing from the list (turned off since) still gets a chip.
 */
export function stationLoad(batches, slots, stations = stationsFrom(slots ? { stationSlots: slots } : null)) {
  const list = [...stations];
  for (const batch of batches) if (batch.stationType && !list.some(s => s.code === batch.stationType)) list.push({ code: batch.stationType, name: batch.stationName || 'Trạm đã tắt' });
  return list.map(({ code: key, name: label }) => {
    const cooking = batches.filter(b => b.stationType === key && b.status === 'COOKING').length;
    const waiting = batches.filter(b => b.stationType === key && b.status === 'SCHEDULED').length;
    const capacity = slots?.[key] ?? null;
    const tone = capacity ? (cooking >= capacity ? 'full' : cooking > 0 ? 'busy' : 'free') : cooking ? 'busy' : 'free';
    return { key, label, cooking, waiting, capacity, tone };
  });
}

/** Cooking order of the waiting column: long waits first, then the optimiser's schedule or the start deadline. */
export function waitingOrder(batches, assignments, now = Date.now(), after = STALE_AFTER) {
  const sorted = sortKitchenBatches(batches, assignments);
  return [...sorted.filter(b => isStale(b, now, after)), ...sorted.filter(b => !isStale(b, now, after))];
}

/** "8 phút", "1 giờ 18 phút"; over a day, the date it started ("từ 29/10"). */
export function cardMinutes(ms, now = Date.now()) {
  const minutes = Math.floor(ms / 60000);
  if (minutes < 1) return 'dưới 1 phút';
  if (minutes >= 24 * 60) return `từ ${dayMonth.format(new Date(now - ms))}`;
  return minutes < 60 ? `${minutes} phút` : `${Math.floor(minutes / 60)} giờ${minutes % 60 ? ` ${minutes % 60} phút` : ''}`;
}

const nextStatus = batch => batch.status === 'SCHEDULED' ? 'COOKING' : batch.status === 'COOKING' ? 'COMPLETED' : null;
const actionLabel = next => next === 'COOKING' ? 'Bắt đầu nấu' : 'Đã làm xong';
const dishTitle = batch => `${batch.product?.name || 'Món ăn'}${batch.optionLabel ? ` · ${batch.optionLabel}` : ''}`;
const prepMinutes = batch => Number(batch.product?.prepTimeMinutes) || 0;

/** Time row: how long it waited, how long it has cooked, or how long ago it finished. */
function timeRow(batch, now) {
  if (batch.status === 'COMPLETED') return `Xong ${cardMinutes(since(batch.completedAt || batch.scheduledTime, now), now)} trước`;
  if (batch.status === 'COOKING') return `Đã nấu ${cardMinutes(since(batch.startedAt || batch.scheduledTime, now), now)}`;
  return `Chờ ${cardMinutes(since(batch.scheduledTime, now), now)}`;
}

/** Plan row: when to start or how long it cooks; while cooking, the time left; when done, who gets it. */
function planRow(batch, assignment, now, estimate) {
  const prep = prepMinutes(batch);
  // With the load estimate: when it should be ready, given what the station cooks before it.
  if (estimate && batch.status !== 'COMPLETED') return { text: estimate.minutesToReady ? `Xong khoảng ${kitchenClock(estimate.readyAt)} · còn ${estimate.minutesToReady} phút` : 'Sắp xong', late: false };
  if (batch.status === 'SCHEDULED') {
    if (assignment?.startAt) return { text: `Nên bắt đầu lúc ${kitchenClock(assignment.startAt)}` };
    return { text: prep ? `Nấu khoảng ${prep} phút` : 'Chưa có thời gian nấu' };
  }
  if (batch.status === 'COOKING') {
    const end = assignment?.endAt ? Date.parse(assignment.endAt) : batch.startedAt && prep ? Date.parse(batch.startedAt) + prep * 60000 : null;
    if (!end) return { text: 'Chưa có thời gian nấu' };
    const left = Math.round((end - now) / 60000);
    return left >= 0 ? { text: `Còn khoảng ${left || 1} phút` } : { text: `Quá ${-left} phút so với dự kiến`, late: true };
  }
  return { text: batchTables(batch) || 'Chưa có bàn nhận' };
}

/** full: the batch's station already cooks as many batches as it has slots; starting waits for a free slot. */
function ActionButton({ batch, next, busy, full, onAdvance, actionProps, onPress, onDone, className = '' }) {
  const blocked = next === 'COOKING' && full ? 'Chờ bếp trống' : '';
  return (
    <button type="button" className={`kb-card__action kb-card__action--${next === 'COOKING' ? 'start' : 'done'} ${className}`.trim()} data-kw-batch={batch.id} data-next={next} data-stale={String(isStale(batch))} data-full={blocked ? '' : undefined} disabled={busy || !!blocked}
      {...(actionProps?.(batch, next) || {})}
      onClick={() => { onPress?.(batch); onAdvance?.(batch, next); onDone?.(); }}>{blocked || actionLabel(next)}</button>
  );
}

/**
 * One batch, one fact per row: where the orders come from, the dish, special requests, portions, time,
 * plan, then the button (finished batches show who the portions are for and "Chờ mang ra" instead);
 * a card just moved on this screen also has "Hoàn tác".
 * A clear button over the whole card opens the details; the action button sits above it. No
 * stopPropagation: the admin page handles the action through a document listener.
 */
function Card({ staleAfter = STALE_AFTER, batch, position, assignment, estimate, now, busy, full, load, isNew, canUndo, onUndo, onAdvance, actionProps, onPress, onOpen }) {
  const next = nextStatus(batch);
  const stale = isStale(batch, now, staleAfter);
  const sources = batchSources(batch);
  const { options, notes } = batchRequests(batch);
  const plan = planRow(batch, assignment, now, estimate);
  const requests = [options, notes[0]].filter(Boolean).join(' · ');
  return (
    <article className={`kb-card kb-card--${batch.status.toLowerCase()}${stale ? ' is-stale' : ''}${isNew ? ' is-new' : ''}`} data-batch={batch.id} data-station={batch.stationType}>
      <button type="button" className="kb-card__open" aria-haspopup="dialog" aria-label={`Xem chi tiết ${dishTitle(batch)}`} onClick={() => onOpen(batch)} />
      <div className="kb-card__row kb-card__head-row">
        <h3 className="kb-card__title" title={batch.product?.name || 'Món ăn'}>{position ? <span className="kb-card__order">{`#${position}`}</span> : null}{batch.product?.name || 'Món ăn'}</h3>
        <span className="kb-card__qty">{`${batch.totalQuantity} phần`}</span>
      </div>
      <div className="kb-card__row kb-card__sources">
        <span className="kb-card__badges">
          {(sources.length ? sources : ['Chưa có đơn']).map(source => <span key={source} className={`kb-source kb-source--${source === 'Tại bàn' ? 'table' : source === 'Mang về' ? 'takeaway' : 'none'}`}>{source}</span>)}
          {load ? <span className={`kb-station${full && batch.status === 'SCHEDULED' ? ' is-full' : ''}`} data-card-station={batch.stationType} title={load.label}>{full && batch.status === 'SCHEDULED' ? `${load.label} · đầy` : load.label}</span> : null}
        </span>
        <span className={`kb-card__timer${stale ? ' is-late' : ''}`} data-kitchen-time={batch.scheduledTime}>{timeRow(batch, now)}{stale ? ' · chờ lâu' : ''}</span>
      </div>
      <p className={`kb-card__row kb-card__requests${notes.length ? ' has-notes' : options ? ' has-options' : ''}`} data-notes={notes.length} title={[options, ...notes].filter(Boolean).join(' · ') || undefined}>
        {requests ? <>{notes.length ? <span aria-hidden="true">⚠ </span> : null}<span className="kb-card__clip">{requests}</span>{notes.length > 1 ? <b>{` +${notes.length - 1}`}</b> : null}</> : 'Không có yêu cầu riêng'}
      </p>
      <p className={`kb-card__row kb-card__plan${plan.late ? ' is-late' : ''}`} title={plan.text}>{plan.text}</p>
      <div className="kb-card__actions">
        {canUndo ? <button type="button" className="kb-card__undo" data-kw-undo={batch.id} onClick={() => onUndo(batch)}>Hoàn tác</button> : null}
        {next ? <ActionButton batch={batch} next={next} busy={busy} full={full} onAdvance={onAdvance} actionProps={actionProps} onPress={onPress} />
          : canUndo ? null : <p className="kb-card__waiting">Chờ mang ra</p>}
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
function BatchDialog({ dispose, batch, assignment, busy, full, stationName = '', onAdvance, actionProps, onPress }) {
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
    prepMinutes(batch) ? `Nấu khoảng ${prepMinutes(batch)} phút` : '',
  ].filter(Boolean);
  return (
    <DialogFrame className="kb-detail" title={dishTitle(batch)} size="md" onClose={dispose}
      footer={<>
        <button type="button" className="ui-dialog__button ui-dialog__button--cancel" data-confirm="cancel" onClick={close}>Đóng</button>
        {next ? <ActionButton batch={batch} next={next} busy={busy} full={full} onAdvance={onAdvance} actionProps={actionProps} onPress={onPress} className="ui-dialog__button kb-detail__action"
          onDone={() => setTimeout(() => document.querySelector('dialog.kb-detail')?.close(), 0)} /> : null}
      </>}>
      <p className="kb-detail__meta"><b>{`${batch.totalQuantity} phần`}</b>{[...batchSources(batch), stationName, ...times].filter(Boolean).map(text => <span key={text}>{text}</span>)}</p>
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

/** Two short rising tones. */
function playChime(context) {
  const start = context.currentTime;
  [[880, 0], [1320, 0.18]].forEach(([frequency, offset]) => {
    const tone = context.createOscillator(), gain = context.createGain();
    tone.type = 'sine'; tone.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(0.25, start + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.35);
    tone.connect(gain).connect(context.destination);
    tone.start(start + offset); tone.stop(start + offset + 0.4);
  });
}

/**
 * Chime for new waiting batches, on by default and kept per device. Browsers only allow sound after a tap,
 * so the audio starts with the first tap anywhere on the page.
 */
export function useNewBatchSound(key = 'dusko-kitchen-sound') {
  const [on, setOn] = useState(() => { try { return localStorage.getItem(key) !== 'off'; } catch { return true; } });
  const context = useRef(null);
  useEffect(() => {
    const unlock = () => {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      context.current ||= new Audio();
      context.current.resume?.();
    };
    document.addEventListener('pointerdown', unlock);
    return () => document.removeEventListener('pointerdown', unlock);
  }, []);
  const toggle = () => setOn(value => { try { localStorage.setItem(key, value ? 'off' : 'on'); } catch { /* private mode */ } return !value; });
  const play = () => { if (on && context.current?.state === 'running') playChime(context.current); };
  return { on, toggle, play };
}

/** Batches that appear after the first load: flashed for a few seconds, with a chime for waiting ones. */
function useNewBatches(batches, onArrive) {
  const seen = useRef(null);
  const [fresh, setFresh] = useState(() => new Map());
  useEffect(() => {
    if (!seen.current) { if (batches.length) seen.current = new Set(batches.map(b => b.id)); return; }
    const arrived = batches.filter(b => !seen.current.has(b.id));
    if (!arrived.length) return;
    arrived.forEach(b => seen.current.add(b.id));
    const at = Date.now();
    setFresh(current => { const next = new Map(current); arrived.forEach(b => next.set(b.id, at)); return next; });
    if (arrived.some(b => b.status === 'SCHEDULED')) onArrive();
    setTimeout(() => setFresh(current => { const next = new Map(current); arrived.forEach(b => { if (next.get(b.id) === at) next.delete(b.id); }); return next; }), NEW_FLASH_MS);
  }, [batches]); // eslint-disable-line react-hooks/exhaustive-deps
  return fresh;
}

/** Cards moved on this screen in the last UNDO_SHOWN_MS keep a "Hoàn tác" button. */
function useUndo(onUndo) {
  const [pressed, setPressed] = useState(() => new Map());
  const press = batch => { if (onUndo) setPressed(current => new Map(current).set(batch.id, { from: batch.status, at: Date.now() })); };
  const canUndo = (batch, now) => { const item = pressed.get(batch.id); return Boolean(item && batch.status !== item.from && now - item.at < UNDO_SHOWN_MS); };
  const undo = async batch => { setPressed(current => { const next = new Map(current); next.delete(batch.id); return next; }); await onUndo(batch); };
  return { press, canUndo, undo };
}

/** Shown only when something is wrong: orders still on their way to the kitchen, or no connection. */
export function KitchenStatus({ updatedAt = null, failed = false, dispatch = null }) {
  const clock = updatedAt ? kitchenClock(updatedAt) : '';
  if (failed) return <p className="kb-status kb-status--offline" data-kw-sync="" role="status"><span className="kb-status__dot" aria-hidden="true" />{clock ? `Mất kết nối · dữ liệu lúc ${clock}` : 'Mất kết nối'}</p>;
  if (!dispatch?.pendingOrders) return null;
  return <p className={`kb-status kb-status--${dispatch.delayed ? 'late' : 'wait'}`} data-kw-sync="" role="status"><span className="kb-status__dot" aria-hidden="true" />{`${dispatch.pendingOrders} đơn đang chuyển bếp`}</p>;
}

const BELL = 'M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0';
/**
 * batches: waiting, cooking and recently finished batches of the branch; assignments: suggested schedule (Map);
 * slots: concurrent batches per station; stations: [{code, name}] in order (useStationSlots); station / onStation: the chosen station chip ('' = all);
 * onAdvance(batch, next) or actionProps(batch, next) for pages whose clicks are handled elsewhere;
 * onUndo({ id }) takes the last press back; status: props of KitchenStatus.
 */
export function KitchenBoard({ batches, assignments = new Map(), slots = null, stations = null, station = '', onStation, onAdvance, actionProps, onUndo, status, busy = false, kitchenLoad = null }) {
  const estimates = new Map((kitchenLoad?.batches || []).map(e => [e.id, e]));
  const staleAfter = kitchenLoad?.thresholds?.lateMinutes ? kitchenLoad.thresholds.lateMinutes * 60000 : STALE_AFTER;
  const now = useNow(1000);
  const [view, setView] = useState('SCHEDULED');
  const sound = useNewBatchSound();
  const fresh = useNewBatches(batches, sound.play);
  const undo = useUndo(onUndo);
  const loads = stationLoad(batches, slots, stations || undefined);
  const scoped = batches.filter(b => !station || b.stationType === station);
  const columns = {
    SCHEDULED: waitingOrder(scoped.filter(b => b.status === 'SCHEDULED'), assignments, now, staleAfter),
    COOKING: scoped.filter(b => b.status === 'COOKING').sort((a, b) => Date.parse(a.startedAt || a.scheduledTime) - Date.parse(b.startedAt || b.scheduledTime)),
    COMPLETED: scoped.filter(b => b.status === 'COMPLETED').sort((a, b) => Date.parse(b.completedAt || 0) - Date.parse(a.completedAt || 0)),
  };
  const waitingAll = batches.filter(b => b.status === 'SCHEDULED').length;
  const fullFor = batch => {
    const load = loads.find(item => item.key === batch.stationType);
    return Boolean(load?.capacity && load.cooking >= load.capacity);
  };
  const loadOf = batch => loads.find(item => item.key === batch.stationType);
  const open = batch => openBatchDetails({ batch, assignment: assignments.get(batch.id), busy, full: fullFor(batch), stationName: loadOf(batch)?.label, onAdvance, actionProps, onPress: undo.press });
  return (
    <div className="kb-board" data-view={view}>
      <div className="kb-toolbar">
        <FilterChips className="kb-stations" label="Trạm bếp" value={station || ''}
          onChange={id => onStation?.(id && id === station ? '' : id)}
          chipProps={id => ({ 'data-station': id, 'data-load': loads.find(load => load.key === id)?.tone })}
          items={[{ id: '', label: `Tất cả · chờ ${waitingAll}` }, ...loads.map((load, index) => ({
            id: load.key, tone: stationChipTone(load, index),
            content: <><span>{load.label}</span><b>{load.capacity ? `${load.cooking}/${load.capacity}` : `${load.cooking} đang nấu`}</b>{load.waiting ? <small>{`chờ ${load.waiting}`}</small> : null}</>,
          }))]} />
        <div className="kb-toolbar__status">
          {status ? <KitchenStatus {...status} /> : null}
          <button type="button" className="kb-sound" aria-pressed={sound.on} aria-label={sound.on ? 'Tắt âm báo đơn mới' : 'Bật âm báo đơn mới'} title={sound.on ? 'Tắt âm báo' : 'Bật âm báo'} data-kw-sound="" onClick={sound.toggle}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={BELL} />{sound.on ? null : <path d="M3 3l18 18" />}</svg>
          </button>
        </div>
      </div>
      <WaitingTables load={kitchenLoad} />
      <div className="kb-tabs" role="tablist" aria-label="Cột bếp">{COLUMNS.map(([key, label, short]) => (
        <button key={key} type="button" role="tab" aria-selected={view === key} aria-label={label} data-kw-filter={key} onClick={() => setView(key)}>{short}<b>{columns[key].length}</b></button>
      ))}</div>
      <div className="kb-columns">{COLUMNS.map(([key, label]) => (
        <section key={key} className={`kb-column kb-column--${key.toLowerCase()}`} data-column={key} aria-label={label}>
          <header className="kb-column__head"><h2>{label}</h2><span>{columns[key].length}</span></header>
          <div className="kb-column__list">
            {columns[key].length ? columns[key].map((batch, index) => (
              <Card key={batch.id} staleAfter={staleAfter} batch={batch} position={key === 'SCHEDULED' ? index + 1 : 0} assignment={assignments.get(batch.id)} estimate={estimates.get(batch.id)} now={now} busy={busy} full={fullFor(batch)} load={loadOf(batch)} isNew={fresh.has(batch.id)}
                canUndo={undo.canUndo(batch, now)} onUndo={undo.undo} onAdvance={onAdvance} actionProps={actionProps} onPress={undo.press} onOpen={open} />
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

// Table adjustments on the service screen: cancel dishes, move dishes, move the table, change the
// guest count. Each dialog keeps its inputs while the server answers and shows the server's
// reason inline when it refuses, so staff fix the input instead of starting over.
import { useEffect, useRef, useState } from 'react';
import { ModalDialog, openDialog } from '@dusko/ui/react/dialog.jsx';
import { ConfirmBody, confirmId } from '@dusko/ui/react/ConfirmDialog.jsx';
import { FilterChips } from '@dusko/ui/react/components.jsx';
import { money, quantities, statusText } from './service-store.js';
import { adjustableLines, CANCEL_REASONS, cancelKind, cancelSummary, emptyTables, itemTargets, MANAGER_ROLES, partyValue, pickedLines } from './service-adjust.js';

function AdjustDialog({ dispose, title, tone = 'primary', confirmLabel, ready, submit, details = [], message = '', children }) {
  const ref = useRef(null), id = useRef(confirmId()).current;
  const [error, setError] = useState(null), [pending, setPending] = useState(false);
  const close = () => { if (ref.current?.open) ref.current.close(); };
  async function onSubmit(event) {
    event.preventDefault();
    if (pending || !ready) return;
    setPending(true); setError(null);
    try { await submit(); close(); }
    catch (failure) { setError({ message: failure.message }); }
    finally { setPending(false); }
  }
  return (
    <ModalDialog dialogRef={ref} className={`app-confirm app-confirm--${tone} sw-adjust-dialog`} aria-labelledby={`${id}-title`} onClose={dispose}
      onClick={event => { if (event.target === ref.current && !pending) close(); }}>
      <ConfirmBody tone={tone} id={id} title={title} message={message} details={details} error={error} confirmLabel={pending ? 'Đang xử lý…' : confirmLabel}
        accept={{ disabled: pending || !ready, 'aria-busy': pending || undefined }} cancel={{ onClick: close, disabled: pending }} cancelLabel="Đóng" onSubmit={onSubmit}>
        <div className="sw-adjust">{children}</div>
      </ConfirmBody>
    </ModalDialog>
  );
}

/** One row per order line with a 0…quantity stepper; a locked row says why instead of its status. */
function LinePicker({ lines, picked, onChange, locked = () => '' }) {
  if (!lines.length) return <p className="sw-adjust-empty">Không có món có thể chọn.</p>;
  return (
    <ul className="sw-adjust-lines" aria-label="Chọn món">
      {lines.map(item => {
        const count = picked[item.id] || 0, reason = locked(item);
        return (
          <li key={item.id} data-adjust-line={item.id} data-locked={reason ? 'true' : undefined}>
            <div className="sw-adjust-line"><b>{item.product.name}</b><small>{reason || `${statusText(item)} · ${item.quantity} phần · ${money(item.price * item.quantity)}`}</small></div>
            <div className="sw-stepper">
              <button type="button" className="sw-button" aria-label={`Bớt ${item.product.name}`} disabled={!count} onClick={() => onChange({ ...picked, [item.id]: count - 1 })}>−</button>
              <b aria-label={`Đã chọn ${count} phần ${item.product.name}`}>{count}</b>
              <button type="button" className="sw-button" aria-label={`Thêm ${item.product.name}`} disabled={Boolean(reason) || count >= item.quantity} onClick={() => onChange({ ...picked, [item.id]: count + 1 })}>+</button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** "Kê thêm ghế" only appears when the guest count is above the table's chairs. */
function CapacityCheck({ partySize, capacity, checked, onChange }) {
  if (!partySize || !capacity || partySize <= capacity) return null;
  return <label className="sw-adjust-check"><input type="checkbox" data-adjust="over-capacity" checked={checked} onChange={event => onChange(event.target.checked)} />{`Kê thêm ghế: ${partySize} khách, bàn có ${capacity} chỗ`}</label>;
}

function useTables(store) {
  const [tables, setTables] = useState(null), [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    store.request(`/api/catalog/branches/${store.branchId}/tables`).then(rows => { if (live) setTables(rows); }).catch(failure => { if (live) setError(failure.message); });
    return () => { live = false; };
  }, [store]);
  return { tables, error };
}

function TableSelect({ value, onChange, tables, error, describe }) {
  return (
    <label className="sw-adjust-field">Bàn chuyển đến
      <select data-adjust="target" value={value} disabled={!tables?.length} onChange={event => onChange(event.target.value)}>
        <option value="">{error || (!tables ? 'Đang tải bàn…' : tables.length ? 'Chọn bàn' : 'Không có bàn phù hợp')}</option>
        {(tables || []).map(table => <option key={table.id} value={table.id}>{describe(table)}</option>)}
      </select>
    </label>
  );
}

function CancelItemsDialog({ dispose, store }) {
  const s = store.getState(), lines = adjustableLines(s.session);
  const isManager = MANAGER_ROLES.includes(store.role);
  const [picked, setPicked] = useState({}), [reason, setReason] = useState(''), [other, setOther] = useState('');
  const summary = cancelSummary(lines, picked), text = reason === 'OTHER' ? other.trim() : reason;
  const details = summary.portions ? [
    ['Giảm tiền món', `−${money(summary.amount)}`],
    ...(summary.released ? [['Trả lại kho', `${summary.released} phần`]] : []),
    ...(summary.wasted ? [['Ghi hao hụt', `${summary.wasted} phần`]] : []),
  ] : [];
  return (
    <AdjustDialog dispose={dispose} tone="danger" title={`Hủy món · ${s.table.tableName}`} confirmLabel={summary.portions ? `Hủy ${summary.portions} phần` : 'Hủy món'}
      ready={summary.portions > 0 && text.length >= 2} details={details}
      submit={() => store.actions.cancelItems(pickedLines(picked), text)}>
      <LinePicker lines={lines} picked={picked} onChange={setPicked} locked={item => cancelKind(item).managerOnly && !isManager ? `${item.servedAt ? 'Đã mang ra' : item.kdsStatus === 'COOKING' ? 'Bếp đang nấu' : 'Bếp đã nấu xong'} · cần quản lý hủy` : ''} />
      <div className="sw-adjust-field"><span id="sw-cancel-reason">Lý do</span>
        <FilterChips label="Lý do hủy món" items={[...CANCEL_REASONS.map(label => ({ id: label, label })), { id: 'OTHER', label: 'Khác' }]} value={reason} onChange={setReason} chipProps={id => ({ 'data-adjust-reason': id })} />
        {reason === 'OTHER' ? <input data-adjust="reason" aria-labelledby="sw-cancel-reason" maxLength={200} placeholder="Nhập lý do" value={other} onChange={event => setOther(event.target.value)} /> : null}
      </div>
    </AdjustDialog>
  );
}

function MoveItemsDialog({ dispose, store }) {
  const s = store.getState(), lines = adjustableLines(s.session, { move: true });
  const { tables, error } = useTables(store);
  const targets = tables && itemTargets(tables, s.table.id);
  const [target, setTarget] = useState(''), [picked, setPicked] = useState({}), [party, setParty] = useState('1'), [extra, setExtra] = useState(false);
  const chosen = targets?.find(table => String(table.id) === target), opening = chosen && !chosen.currentSessionId;
  const partySize = opening ? partyValue(party) : null, items = pickedLines(picked);
  const capacityOk = !opening || (partySize && (partySize <= chosen.seatingCapacity || extra));
  return (
    <AdjustDialog dispose={dispose} title={`Chuyển món · ${s.table.tableName}`} confirmLabel={items.length ? `Chuyển ${items.reduce((sum, line) => sum + line.quantity, 0)} phần` : 'Chuyển món'}
      ready={Boolean(chosen && items.length && capacityOk)}
      submit={() => store.actions.moveItems({ toTableId: chosen.id, items, ...(opening ? { partySize, allowOverCapacity: extra } : {}) })}>
      <TableSelect value={target} onChange={value => { setTarget(value); setExtra(false); }} tables={targets} error={error}
        describe={table => table.currentSessionId ? `${table.tableName} · Đang phục vụ` : `${table.tableName} · Trống · ${table.seatingCapacity} chỗ`} />
      {opening ? <label className="sw-adjust-field">Số khách sang bàn mới<input data-adjust="party-size" type="number" min={1} max={200} value={party} onChange={event => setParty(event.target.value)} /></label> : null}
      {opening ? <CapacityCheck partySize={partySize} capacity={chosen.seatingCapacity} checked={extra} onChange={setExtra} /> : null}
      <LinePicker lines={lines} picked={picked} onChange={setPicked} />
    </AdjustDialog>
  );
}

function MoveTableDialog({ dispose, store }) {
  const s = store.getState(), partySize = s.session.partySize || 1;
  const { tables, error } = useTables(store);
  const targets = tables && emptyTables(tables, s.table.id);
  const [target, setTarget] = useState(''), [extra, setExtra] = useState(false);
  const chosen = targets?.find(table => String(table.id) === target);
  const active = adjustableLines(s.session);
  return (
    <AdjustDialog dispose={dispose} title={`Chuyển bàn · ${s.table.tableName}`} confirmLabel={chosen ? `Chuyển sang ${chosen.tableName}` : 'Chuyển bàn'}
      ready={Boolean(chosen && (partySize <= chosen.seatingCapacity || extra))}
      details={[['Số khách', `${partySize} khách`], ['Món đã gọi', `${quantities(active)} món`]]}
      submit={() => store.actions.moveTable(chosen.id, extra)}>
      <TableSelect value={target} onChange={value => { setTarget(value); setExtra(false); }} tables={targets} error={error} describe={table => `${table.tableName} · ${table.seatingCapacity} chỗ`} />
      {chosen ? <CapacityCheck partySize={partySize} capacity={chosen.seatingCapacity} checked={extra} onChange={setExtra} /> : null}
    </AdjustDialog>
  );
}

function PartySizeDialog({ dispose, store }) {
  const s = store.getState(), capacity = s.table.seatingCapacity;
  const [party, setParty] = useState(String(s.session.partySize || 1)), [extra, setExtra] = useState(false);
  const partySize = partyValue(party);
  return (
    <AdjustDialog dispose={dispose} title={`Số khách · ${s.table.tableName}`} confirmLabel="Lưu số khách"
      ready={Boolean(partySize && partySize !== s.session.partySize && (partySize <= capacity || extra))}
      submit={() => store.actions.updatePartySize(partySize, extra)}>
      <label className="sw-adjust-field">Số khách thực tế<input data-adjust="party-size" type="number" min={1} max={200} value={party} onChange={event => { setParty(event.target.value); setExtra(false); }} /></label>
      <CapacityCheck partySize={partySize} capacity={capacity} checked={extra} onChange={setExtra} />
    </AdjustDialog>
  );
}

const opener = Dialog => store => openDialog(dispose => <Dialog dispose={dispose} store={store} />);
export const openCancelItems = opener(CancelItemsDialog);
export const openMoveItems = opener(MoveItemsDialog);
export const openMoveTable = opener(MoveTableDialog);
export const openPartySize = opener(PartySizeDialog);

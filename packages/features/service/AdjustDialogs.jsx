// Table adjustments on the service screen: cancel dishes, move dishes, move the table, change the
// guest count. Each dialog keeps its inputs while the server answers and shows the server's
// reason inline when it refuses, so staff fix the input instead of starting over.
import { useEffect, useRef, useState } from 'react';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { DialogFrame } from '@dusko/ui/react/DialogFrame.jsx';
import { FilterChips } from '@dusko/ui/react/components.jsx';
import { dishName, money, quantities, sessionView, statusText } from './service-store.js';
import { adjustableLines, CANCEL_REASONS, cancelKind, cancelSummary, emptyTables, itemTargets, MANAGER_ROLES, mergeTargets, partyValue, payableLines, paymentBody, paymentState, pickedLines, selectionDue, splitEvenly, TENDER_LABELS } from './service-adjust.js';


/** A manager of the branch types their PIN on this device to approve one action. */
export function ApprovalFields({ request, branchId, value, onChange }) {
  const [approvers, setApprovers] = useState(null), [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    request(`/api/staff/approvers?branchId=${branchId}`)
      .then(result => { if (!live) return; const rows = Array.isArray(result) ? result : []; setApprovers(rows); if (rows.length === 1) onChange(current => current.managerId ? current : { ...current, managerId: String(rows[0].id) }); })
      .catch(failure => { if (live) setError(failure.message); });
    return () => { live = false; };
  }, [request, branchId]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <fieldset className="sw-adjust-group" data-approval="">
      <legend>Quản lý duyệt</legend>
      <div className="sw-adjust-row">
        <select aria-label="Quản lý duyệt" data-approval="manager" value={value.managerId} disabled={!approvers?.length} onChange={event => onChange({ ...value, managerId: event.target.value })}>
          <option value="">{error || (!approvers ? 'Đang tải…' : approvers.length ? 'Chọn quản lý' : 'Chưa có quản lý đặt mã PIN')}</option>
          {(approvers || []).map(user => <option key={user.id} value={user.id}>{user.fullName}</option>)}
        </select>
        <input aria-label="Mã PIN quản lý" data-approval="pin" type="password" inputMode="numeric" autoComplete="off" maxLength={6} placeholder="Mã PIN" value={value.pin} onChange={event => onChange({ ...value, pin: event.target.value.replace(/\D/g, '') })} />
      </div>
    </fieldset>
  );
}
export const NO_APPROVAL = { managerId: '', pin: '' };
export const approvalReady = value => Boolean(value.managerId) && /^\d{4,6}$/.test(value.pin);
export const approvalBody = value => ({ managerId: Number(value.managerId), pin: value.pin });
const managerHere = store => store.isManager || MANAGER_ROLES.includes(store.role);

/** A service-screen form popup in the shared frame: the server's refusal shows inline and the inputs stay. */
export function AdjustDialog({ dispose, title, tone = 'primary', confirmLabel, ready, submit, details = [], detailsFirst = false, message = '', closer, size = 'md', children }) {
  const ref = useRef(null);
  const [error, setError] = useState(''), [pending, setPending] = useState(false);
  const close = () => { if (ref.current?.open) ref.current.close(); };
  if (closer) closer.close = close;
  async function onSubmit() {
    if (pending || !ready) return;
    setPending(true); setError('');
    try { await submit(); close(); }
    catch (failure) { setError(failure.message); }
    finally { setPending(false); }
  }
  return (
    <DialogFrame dialogRef={ref} className="sw-adjust-dialog" title={title} tone={tone} size={size} onClose={dispose} onSubmit={onSubmit} validate={false}
      submitLabel={confirmLabel} submitDisabled={!ready} pending={pending} pendingLabel="Đang xử lý…" cancelLabel="Đóng"
      error={error} summary={details} summaryFirst={detailsFirst} message={message}>
      <div className="sw-adjust">{children}</div>
    </DialogFrame>
  );
}

/** One row per order line with a 0…quantity stepper; a locked row says why instead of its status. */
export function LinePicker({ lines, picked, onChange, locked = () => '', note = () => '' }) {
  if (!lines.length) return <p className="sw-adjust-empty">Không có món có thể chọn.</p>;
  return (
    <ul className="sw-adjust-lines" aria-label="Chọn món">
      {lines.map(item => {
        const count = picked[item.id] || 0, reason = locked(item);
        return (
          <li key={item.id} data-adjust-line={item.id} data-locked={reason ? 'true' : undefined}>
            <div className="sw-adjust-line"><b>{dishName(item)}</b><small>{reason || note(item) || `${statusText(item)} · ${item.quantity} phần · ${money(item.price * item.quantity)}`}</small></div>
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

function TableSelect({ value, onChange, tables, error, describe, label = 'Bàn chuyển đến' }) {
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const onOutside = event => { if (!root.current?.contains(event.target)) setOpen(false); };
    const onKey = event => { if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); } };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onOutside); document.removeEventListener('keydown', onKey); };
  }, [open]);
  const selected = (tables || []).find(table => String(table.id) === String(value));
  const placeholder = error || (!tables ? 'Đang tải bàn…' : tables.length ? 'Chọn bàn' : 'Không có bàn phù hợp');
  return (
    <div className="sw-adjust-field sw-table-picker" ref={root}>
      <span>{label}</span>
      <button type="button" className="sw-table-picker__trigger" data-adjust="target" aria-haspopup="listbox" aria-expanded={open} disabled={!tables?.length} onClick={() => setOpen(v => !v)}>
        <span>{selected ? describe(selected) : placeholder}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open ? (
        <ul role="listbox" className="sw-table-picker__menu" aria-label={label}>
          {(tables || []).map(table => {
            const active = String(table.id) === String(value);
            return (
              <li key={table.id} role="option" aria-selected={active}>
                <button type="button" className={active ? 'is-selected' : undefined} data-target-option={table.id} onClick={() => { onChange(String(table.id)); setOpen(false); }}>
                  {describe(table)}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

function CancelItemsDialog({ dispose, store }) {
  const s = store.getState(), lines = adjustableLines(s.session);
  const isManager = managerHere(store);
  const [picked, setPicked] = useState({}), [reason, setReason] = useState(''), [other, setOther] = useState(''), [approval, setApproval] = useState(NO_APPROVAL);
  const summary = cancelSummary(lines, picked), text = reason === 'OTHER' ? other.trim() : reason;
  const needsApproval = !isManager && lines.some(item => picked[item.id] && cancelKind(item).managerOnly);
  const details = summary.portions ? [
    ['Giảm tiền món', `−${money(summary.amount)}`],
    ...(summary.released ? [['Trả lại kho', `${summary.released} phần`]] : []),
    ...(summary.wasted ? [['Ghi hao hụt', `${summary.wasted} phần`]] : []),
  ] : [];
  return (
    <AdjustDialog dispose={dispose} tone="danger" title={`Hủy món · ${s.table.tableName}`} confirmLabel={summary.portions ? `Hủy ${summary.portions} phần` : 'Hủy món'}
      ready={summary.portions > 0 && text.length >= 2 && (!needsApproval || approvalReady(approval))} details={details}
      submit={() => store.actions.cancelItems(pickedLines(picked), text, needsApproval ? approvalBody(approval) : undefined)}>
      <LinePicker lines={lines} picked={picked} onChange={setPicked} note={item => cancelKind(item).managerOnly && !isManager ? `${item.servedAt ? 'Đã mang ra' : item.kdsStatus === 'COOKING' ? 'Bếp đang nấu' : 'Bếp đã nấu xong'} · cần quản lý duyệt` : ''} />
      <div className="sw-adjust-field"><span id="sw-cancel-reason">Lý do</span>
        <FilterChips label="Lý do hủy món" items={[...CANCEL_REASONS.map(label => ({ id: label, label })), { id: 'OTHER', label: 'Khác' }]} value={reason} onChange={setReason} chipProps={id => ({ 'data-adjust-reason': id })} />
        {reason === 'OTHER' ? <input data-adjust="reason" aria-labelledby="sw-cancel-reason" maxLength={200} placeholder="Nhập lý do" value={other} onChange={event => setOther(event.target.value)} /> : null}
      </div>
      {needsApproval ? <ApprovalFields request={store.request} branchId={store.branchId} value={approval} onChange={setApproval} /> : null}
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
    <AdjustDialog dispose={dispose} title={`Chuyển bàn · ${s.table.tableName}`} detailsFirst confirmLabel={chosen ? `Chuyển sang ${chosen.tableName}` : 'Chuyển bàn'}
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
  const savedParty = s.session.partySize || 1;
  const [party, setParty] = useState(String(savedParty)), [extra, setExtra] = useState(() => savedParty > capacity);
  const partySize = partyValue(party);
  return (
    <AdjustDialog dispose={dispose} title={`Số khách · ${s.table.tableName}`} confirmLabel="Lưu số khách"
      ready={Boolean(partySize && partySize !== s.session.partySize && (partySize <= capacity || extra))}
      submit={() => store.actions.updatePartySize(partySize, extra)}>
      <label className="sw-adjust-field">Số khách thực tế<input data-adjust="party-size" type="number" min={1} max={200} value={party} onChange={event => { const next = event.target.value; setParty(next); const n = partyValue(next); setExtra(Boolean(n && n === savedParty && savedParty > capacity)); }} /></label>
      <CapacityCheck partySize={partySize} capacity={capacity} checked={extra} onChange={setExtra} />
    </AdjustDialog>
  );
}


export function PaymentLines({ due, lines, onChange }) {
  const [people, setPeople] = useState('2');
  const state = paymentState(lines, due);
  const update = (index, patch) => onChange(lines.map((line, i) => i === index ? { ...line, ...patch } : line));
  return (
    <div className="sw-pay">
      <div className="sw-pay-head" aria-hidden="true"><span>Phương thức</span><span>Số tiền</span><span>Khách đưa</span></div>
      <ul className="sw-pay-lines" aria-label="Các khoản thanh toán">
        {lines.map((line, index) => (
          <li key={index} data-pay-line={index}>
            <select aria-label={`Phương thức khoản ${index + 1}`} data-pay="method" value={line.method} onChange={event => update(index, { method: event.target.value, tendered: '' })}>
              {Object.entries(TENDER_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
            <input aria-label={`Số tiền khoản ${index + 1}`} data-pay="amount" type="number" min={1} step={1000} inputMode="numeric" value={line.amount} onChange={event => update(index, { amount: event.target.value === '' ? '' : Number(event.target.value) })} />
            {line.method === 'CASH'
              ? <input aria-label={`Khách đưa khoản ${index + 1}`} data-pay="tendered" type="number" min={0} step={1000} inputMode="numeric" placeholder="Khách đưa" value={line.tendered} onChange={event => update(index, { tendered: event.target.value === '' ? '' : Number(event.target.value) })} />
              : <span />}
            <button type="button" className="sw-button" aria-label={`Bỏ khoản ${index + 1}`} disabled={lines.length === 1} onClick={() => onChange(lines.filter((_, i) => i !== index))}>×</button>
          </li>
        ))}
      </ul>
      <div className="sw-pay-tools">
        <button type="button" className="sw-button" data-pay="add" disabled={lines.length >= 8} onClick={() => onChange([...lines, { method: 'POS_CARD', amount: Math.max(state.left, 0) || '', tendered: '' }])}>Thêm khoản</button>
        <label className="sw-pay-split">Chia đều<input aria-label="Số người chia đều" data-pay="people" type="number" min={2} max={8} value={people} onChange={event => setPeople(event.target.value)} /></label>
        <button type="button" className="sw-button" data-pay="split" onClick={() => onChange(splitEvenly(due, Number(people)))}>Chia</button>
      </div>
      <dl className="sw-pay-sum" aria-live="polite">
        <div><dt>Đã nhập</dt><dd>{money(state.total)}</dd></div>
        {state.left ? <div data-pay-left=""><dt>{state.left > 0 ? 'Còn thiếu' : 'Thừa'}</dt><dd>{money(Math.abs(state.left))}</dd></div> : null}
        {state.change ? <div data-pay-change=""><dt>Tiền thối</dt><dd>{money(state.change)}</dd></div> : null}
      </dl>
    </div>
  );
}

function PaymentDialog({ dispose, store }) {
  const s = store.getState(), due = sessionView(s.session).total;
  const [lines, setLines] = useState([{ method: s.paymentMethod === 'POS_CARD' ? 'POS_CARD' : 'CASH', amount: due, tendered: '' }]);
  const state = paymentState(lines, due);
  return (
    <AdjustDialog dispose={dispose} title={`Thanh toán · ${s.table.tableName}`} detailsFirst confirmLabel={state.change ? `Đã nhận, thối ${money(state.change)}` : 'Đã nhận đủ tiền'}
      ready={state.valid} details={[['Cần thu', money(due)]]} submit={() => store.actions.checkoutWith(paymentBody(lines))}>
      <PaymentLines due={due} lines={lines} onChange={setLines} />
    </AdjustDialog>
  );
}

function PayItemsDialog({ dispose, store }) {
  const s = store.getState(), lines = payableLines(s.session);
  const [picked, setPicked] = useState({}), [payments, setPayments] = useState([]);
  const due = selectionDue(lines, picked);
  useEffect(() => { setPayments(due ? [{ method: 'CASH', amount: due, tendered: '' }] : []); }, [due]);
  const state = paymentState(payments, due);
  return (
    <AdjustDialog dispose={dispose} title={`Thanh toán riêng · ${s.table.tableName}`} confirmLabel={due ? `Thu ${money(due)}` : 'Thu tiền'}
      ready={due > 0 && state.valid} submit={() => store.actions.payItems(pickedLines(picked), paymentBody(payments))}>
      <LinePicker lines={lines} picked={picked} onChange={setPicked} />
      {due ? <PaymentLines due={due} lines={payments} onChange={setPayments} /> : null}
    </AdjustDialog>
  );
}

/**
 * Bill shared evenly: pick how many guests, then take each guest's share as they leave.
 * Once someone has paid, the bill is frozen (no cancel, move, discount or extra order) until all shares are in.
 */
function SplitBillDialog({ dispose, store }) {
  const s = store.getState(), split = s.session?.billSplit;
  const [parts, setParts] = useState(split?.parts || Math.max(2, s.session?.partySize || 2));
  const unpaid = split ? split.shares.map((amount, index) => ({ index, amount })).filter(share => !split.paid.some(p => p.index === share.index)) : [];
  const [index, setIndex] = useState(unpaid[0]?.index ?? 0), [payments, setPayments] = useState([]);
  const share = split ? split.shares[index] : 0;
  useEffect(() => { setPayments(share ? [{ method: 'CASH', amount: share, tendered: '' }] : []); }, [share]);
  const state = paymentState(payments, share);
  if (!split) return (
    <AdjustDialog dispose={dispose} title={`Chia đều hóa đơn · ${s.table.tableName}`} confirmLabel={`Chia cho ${parts} người`} ready={parts >= 2 && parts <= 20} submit={() => store.actions.splitEven(Number(parts))}>
      <label className="sw-adjust-field">Số người trả<input data-adjust="parts" type="number" min={2} max={20} value={parts} onChange={event => setParts(event.target.value)} /></label>
      <p className="sw-adjust-note">Mỗi người trả một phần bằng nhau, phần lẻ đồng tính vào những người đầu. Khi đã có người trả, hóa đơn được giữ nguyên cho đến khi thu đủ.</p>
    </AdjustDialog>
  );
  return (
    <AdjustDialog dispose={dispose} title={`Thu từng phần · ${s.table.tableName}`} confirmLabel={share ? `Thu phần ${index + 1}: ${money(share)}` : 'Đã thu đủ'}
      ready={Boolean(unpaid.length) && state.valid} details={[['Tổng hóa đơn', money(split.total)], ['Đã thu', `${split.paid.length}/${split.parts} phần`]]} detailsFirst
      submit={() => store.actions.payShare(index, paymentBody(payments))}>
      <ul className="sw-split-shares" data-split-shares="">{split.shares.map((amount, i) => { const paid = split.paid.some(p => p.index === i); return (
        <li key={i}><label><input type="radio" name="split-share" disabled={paid} checked={index === i} onChange={() => setIndex(i)} />{`Phần ${i + 1}`}</label><strong>{money(amount)}</strong><span>{paid ? 'Đã trả' : 'Chưa trả'}</span></li>
      ); })}</ul>
      {unpaid.length ? <PaymentLines due={share} lines={payments} onChange={setPayments} /> : null}
      {!split.paid.length ? <button type="button" className="sw-button" data-split-clear="" onClick={async () => { await store.actions.splitEven(0); document.querySelector('dialog[open]')?.close(); }}>Bỏ chia hóa đơn</button> : null}
    </AdjustDialog>
  );
}

function AdjustmentFields({ label, value, onChange, disabled, maxPercent }) {
  return (
    <fieldset className="sw-adjust-group" disabled={disabled} data-adjust-group={label}>
      <legend>{label}</legend>
      <div className="sw-adjust-row">
        <select aria-label={`${label}: cách tính`} data-adjust="mode" value={value.mode} onChange={event => onChange({ ...value, mode: event.target.value })}>
          <option value="">Không</option><option value="PERCENT">Theo %</option><option value="AMOUNT">Số tiền</option>
        </select>
        {value.mode ? <input aria-label={`${label}: giá trị`} data-adjust="value" type="number" min={1} max={value.mode === 'PERCENT' ? maxPercent : undefined} value={value.value} onChange={event => onChange({ ...value, value: event.target.value })} /> : null}
      </div>
      {value.mode ? <input aria-label={`${label}: lý do`} data-adjust="reason" maxLength={200} placeholder="Lý do" value={value.reason} onChange={event => onChange({ ...value, reason: event.target.value })} /> : null}
    </fieldset>
  );
}

function AdjustBillDialog({ dispose, store }) {
  const s = store.getState(), old = s.session.checkoutAdjustment;
  const isManager = managerHere(store);
  const [approval, setApproval] = useState(NO_APPROVAL);
  const start = part => part ? { mode: part.mode, value: String(part.value), reason: part.reason } : { mode: '', value: '', reason: '' };
  const [discount, setDiscount] = useState(start(old?.discount)), [surcharge, setSurcharge] = useState(start(old?.surcharge));
  const base = sessionView(s.session).total + (old?.discount?.amount || 0) - (old?.surcharge?.amount || 0);
  const part = value => value.mode ? { mode: value.mode, value: Number(value.value), reason: value.reason.trim() } : null;
  const valid = value => !value.mode || (Number.isSafeInteger(Number(value.value)) && Number(value.value) > 0 && value.reason.trim().length >= 2);
  const discountAmount = discount.mode === 'PERCENT' ? Math.round(base * Number(discount.value || 0) / 100) : discount.mode === 'AMOUNT' ? Number(discount.value || 0) : 0;
  const surchargeAmount = surcharge.mode === 'PERCENT' ? Math.round((base - discountAmount) * Number(surcharge.value || 0) / 100) : surcharge.mode === 'AMOUNT' ? Number(surcharge.value || 0) : 0;
  const keepsDiscount = old?.discount && discount.mode === old.discount.mode && Number(discount.value) === old.discount.value && discount.reason.trim() === old.discount.reason;
  const discountNeedsApproval = !isManager && Boolean(discount.mode) && !keepsDiscount;
  const changed = JSON.stringify([part(discount), part(surcharge)]) !== JSON.stringify([old?.discount ? { mode: old.discount.mode, value: old.discount.value, reason: old.discount.reason } : null, old?.surcharge ? { mode: old.surcharge.mode, value: old.surcharge.value, reason: old.surcharge.reason } : null]);
  return (
    <AdjustDialog dispose={dispose} title={`Giảm giá, phụ thu · ${s.table.tableName}`} confirmLabel={discount.mode || surcharge.mode ? 'Áp dụng' : 'Bỏ điều chỉnh'}
      ready={changed && valid(discount) && valid(surcharge) && discountAmount <= base && (!discountNeedsApproval || approvalReady(approval))}
      details={[['Tiền cần thu hiện tại', money(base)], ...(discountAmount ? [['Giảm giá', `−${money(discountAmount)}`]] : []), ...(surchargeAmount ? [['Phụ thu', `+${money(surchargeAmount)}`]] : []), ['Sau điều chỉnh', money(base - discountAmount + surchargeAmount)]]}
      submit={() => store.actions.adjustBill({ discount: part(discount), surcharge: part(surcharge), ...(discountNeedsApproval ? { approval: approvalBody(approval) } : {}) })}>
      <AdjustmentFields label="Giảm giá" value={discount} onChange={setDiscount} maxPercent={100} />
      <AdjustmentFields label="Phụ thu" value={surcharge} onChange={setSurcharge} maxPercent={50} />
      {discountNeedsApproval ? <ApprovalFields request={store.request} branchId={store.branchId} value={approval} onChange={setApproval} /> : null}
    </AdjustDialog>
  );
}

function MergeDialog({ dispose, store }) {
  const s = store.getState(), sessionId = s.session.id;
  const { tables, error } = useTables(store);
  const targets = tables && mergeTargets(tables, sessionId);
  const linked = (s.session.linkedTables || []).filter(table => table.id !== s.table.id);
  const [target, setTarget] = useState(''), [detachError, setDetachError] = useState(''), [pending, setPending] = useState(false);
  const closer = useRef({}).current;
  const chosen = targets?.find(table => String(table.id) === target);
  async function detach(table) {
    setPending(true); setDetachError('');
    try { await store.actions.detachTable(table.id); closer.close?.(); }
    catch (failure) { setDetachError(failure.message); }
    finally { setPending(false); }
  }
  return (
    <AdjustDialog dispose={dispose} closer={closer} title={`Gộp bàn · ${s.table.tableName}`} confirmLabel={chosen ? `Gộp ${chosen.tableName}` : 'Gộp bàn'}
      ready={Boolean(chosen)} details={chosen?.currentSessionId ? [['Khách của bàn đó', `${chosen.partySize || 0} khách`], ['Tiền món của bàn đó', money(chosen.sessionTotal || 0)]] : []}
      submit={() => store.actions.mergeTable(chosen.id)}>
      {linked.length ? <ul className="sw-adjust-lines" aria-label="Bàn đang gộp">{linked.map(table => (
        <li key={table.id} data-linked-table={table.id}><div className="sw-adjust-line"><b>{table.tableName}</b><small>{`${table.seatingCapacity} chỗ`}</small></div><button type="button" className="sw-button" data-adjust="detach" disabled={pending} onClick={() => detach(table)}>Tách ra</button></li>
      ))}</ul> : null}
      {detachError ? <p className="sw-adjust-empty" role="alert">{detachError}</p> : null}
      <TableSelect label="Bàn cần gộp" value={target} onChange={setTarget} tables={targets} error={error} describe={table => table.currentSessionId ? `${table.tableName} · Đang phục vụ · ${table.partySize || 0} khách` : `${table.tableName} · Trống · ${table.seatingCapacity} chỗ`} />
    </AdjustDialog>
  );
}


function WalkOutDialog({ dispose, store }) {
  const s = store.getState(), v = sessionView(s.session), isManager = managerHere(store);
  const [reason, setReason] = useState(''), [approval, setApproval] = useState(NO_APPROVAL);
  const unstarted = adjustableLines(s.session).filter(item => !cancelKind(item).wasted);
  const lost = v.total - unstarted.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return (
    <AdjustDialog dispose={dispose} tone="danger" title={`Khách bỏ về · ${s.table.tableName}`} detailsFirst confirmLabel="Ghi nhận và đóng bàn"
      message="Món chưa nấu được hủy và trả nguyên liệu; phần còn lại ghi thất thu."
      details={[['Ghi thất thu', money(Math.max(lost, 0))], ...(unstarted.length ? [['Hủy món chưa nấu', `${quantities(unstarted)} phần`]] : [])]}
      ready={reason.trim().length >= 2 && (isManager || approvalReady(approval))}
      submit={() => store.actions.writeOff(reason.trim(), isManager ? undefined : approvalBody(approval))}>
      <label className="sw-adjust-field">Lý do<input data-adjust="reason" maxLength={200} value={reason} onChange={event => setReason(event.target.value)} /></label>
      {isManager ? null : <ApprovalFields request={store.request} branchId={store.branchId} value={approval} onChange={setApproval} />}
    </AdjustDialog>
  );
}

const opener = Dialog => store => openDialog(dispose => <Dialog dispose={dispose} store={store} />);
export const openCancelItems = opener(CancelItemsDialog);
export const openMoveItems = opener(MoveItemsDialog);
export const openMoveTable = opener(MoveTableDialog);
export const openPartySize = opener(PartySizeDialog);
export const openPayment = opener(PaymentDialog);
export const openPayItems = opener(PayItemsDialog);
export const openSplitBill = opener(SplitBillDialog);
export const openAdjustBill = opener(AdjustBillDialog);
export const openMerge = opener(MergeDialog);
export const openWalkOut = opener(WalkOutDialog);

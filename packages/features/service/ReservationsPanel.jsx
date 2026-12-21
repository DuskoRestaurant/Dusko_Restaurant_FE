// Table bookings of one day on the service board: add, edit, seat the guests when they arrive,
// or close a booking as cancelled or no-show.
import { useEffect, useState } from 'react';
import { openDialog } from '@dusko/ui/react/dialog.jsx';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { DateField, Icon, ToneBadge } from '@dusko/ui/react/components.jsx';
import { AdjustDialog } from './AdjustDialogs.jsx';
import { partyValue } from './service-adjust.js';

const VN = 'Asia/Ho_Chi_Minh';
const dayOf = value => new Intl.DateTimeFormat('en-CA', { timeZone: VN }).format(value);
const timeOf = value => new Date(value).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: VN });
const STATUS = { BOOKED: ['Chờ khách', 'info'], SEATED: ['Đã nhận bàn', 'success'], CANCELLED: ['Đã hủy', 'neutral'], NO_SHOW: ['Không đến', 'danger'] };
const naturalOrder = (a, b) => a.tableName.localeCompare(b.tableName, 'vi', { numeric: true });

/** Booking form values from a stored booking, or a fresh one an hour from now. */
export function bookingForm(row, day) {
  if (row) return { customerName: row.customerName, phone: row.phone, partySize: String(row.partySize), day: dayOf(new Date(row.reservedAt)), time: timeOf(row.reservedAt), tableId: row.tableId ? String(row.tableId) : '', durationMinutes: String(row.durationMinutes), note: row.note || '' };
  const soon = new Date(Date.now() + 3600000);
  return { customerName: '', phone: '', partySize: '2', day, time: day === dayOf(new Date()) ? `${timeOf(soon).slice(0, 2)}:00` : '18:00', tableId: '', durationMinutes: '90', note: '' };
}

/** The request body; times are entered in Vietnam time. */
export const bookingBody = form => ({
  customerName: form.customerName.trim(), phone: form.phone.trim(), partySize: Number(form.partySize),
  reservedAt: new Date(`${form.day}T${form.time}:00+07:00`).toISOString(), durationMinutes: Number(form.durationMinutes),
  tableId: form.tableId ? Number(form.tableId) : null, note: form.note.trim(),
});

function BookingDialog({ dispose, store, tables, row, day, onSaved }) {
  const [form, setForm] = useState(() => bookingForm(row, day)), [extra, setExtra] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const edit = name => event => { setForm({ ...form, [name]: event.target.value }); if (name === 'tableId' || name === 'partySize') setExtra(false); };
  const table = tables.find(t => String(t.id) === form.tableId), party = partyValue(form.partySize);
  const over = table && party && party > table.seatingCapacity;
  const ready = form.customerName.trim() && /^0\d{9,10}$/.test(form.phone.replace(/[\s.-]/g, '')) && party && form.day && form.time && (!over || extra);
  useEffect(() => {
    if (!party || !form.day || !form.time) { setSuggestion(null); return undefined; }
    let active = true;
    const reservedAt = new Date(`${form.day}T${form.time}:00+07:00`).toISOString();
    const params = new URLSearchParams({ branchId: String(store.branchId), partySize: String(party), reservedAt, durationMinutes: String(form.durationMinutes), ...(row?.id ? { exceptId: String(row.id) } : {}) });
    store.request(`/api/staff/reservations/suggest?${params}`)
      .then(result => { if (active) setSuggestion(result); })
      .catch(() => { if (active) setSuggestion(null); });
    return () => { active = false; };
  }, [store, party, form.day, form.time, form.durationMinutes, row?.id]);
  const pickTable = id => { setForm(curr => ({ ...curr, tableId: String(id) })); setExtra(false); };
  const recommendedList = suggestion?.single?.slice(0, 3) || [];
  return (
    <AdjustDialog dispose={dispose} title={row ? 'Sửa đặt bàn' : 'Thêm đặt bàn'} confirmLabel="Lưu" ready={Boolean(ready)}
      submit={async () => { const body = { branchId: store.branchId, ...bookingBody(form), allowOverCapacity: extra }; await store.request(row ? `/api/staff/reservations/${row.id}` : '/api/staff/reservations', { method: 'POST', body }); onSaved(row ? 'Đã sửa đặt bàn.' : 'Đã thêm đặt bàn.'); }}>
      <div className="sw-adjust-row">
        <label className="sw-adjust-field">Tên khách<input data-booking="name" maxLength={80} value={form.customerName} onChange={edit('customerName')} /></label>
        <label className="sw-adjust-field">Số điện thoại<input data-booking="phone" type="tel" inputMode="tel" maxLength={14} value={form.phone} onChange={edit('phone')} /></label>
      </div>
      <div className="sw-adjust-row">
        <div className="sw-adjust-field">
          <span>Ngày</span>
          <DateField label="Ngày đặt bàn" value={form.day} onChange={next => next && setForm(curr => ({ ...curr, day: next }))} required />
        </div>
        <label className="sw-adjust-field">Giờ<input data-booking="time" type="time" value={form.time} onChange={edit('time')} /></label>
      </div>
      <div className="sw-adjust-row">
        <label className="sw-adjust-field">Số khách<input data-booking="party" type="number" min={1} max={200} value={form.partySize} onChange={edit('partySize')} /></label>
        <label className="sw-adjust-field">Giữ bàn<select data-booking="duration" value={form.durationMinutes} onChange={edit('durationMinutes')}>{[60, 90, 120, 180].map(n => <option key={n} value={n}>{`${n} phút`}</option>)}</select></label>
      </div>
      {suggestion ? (
        <div className="sw-adjust-field" data-booking="suggestions">
          <span>Gợi ý bàn phù hợp</span>
          {recommendedList.length ? (
            <>
              <div className="sw-suggest-chips">
                {recommendedList.map((s, idx) => {
                  const active = String(s.tableIds[0]) === form.tableId || (!form.tableId && idx === 0);
                  return (
                    <button key={s.tableIds[0]} type="button" className={`sw-suggest-chip${active ? ' is-selected' : ''}`}
                      data-suggest-table={s.tableIds[0]} onClick={() => pickTable(s.tableIds[0])}>
                      <strong>{`${idx === 0 ? '★ ' : ''}${s.label} · ${s.capacity} chỗ`}</strong>
                      <small>{s.reason || (idx === 0 ? 'Đề xuất tốt nhất' : 'Bàn trống')}</small>
                    </button>
                  );
                })}
              </div>
              {suggestion.summary ? <small className="sw-suggest-note">{suggestion.summary}</small> : null}
            </>
          ) : suggestion.pairs?.length ? (
            <small className="sw-suggest-note">{`${suggestion.summary || 'Không còn bàn đơn đủ chỗ.'} Gợi ý ghép: ${suggestion.pairs.map(p => `${p.label} (${p.capacity} chỗ)`).join(' · ')}`}</small>
          ) : <small className="sw-suggest-note is-error">{suggestion.summary || 'Không còn bàn trống phù hợp khung giờ này.'}</small>}
        </div>
      ) : null}
      <label className="sw-adjust-field">Bàn<select data-booking="table" value={form.tableId} onChange={edit('tableId')}><option value="">Chưa xếp bàn</option>{[...tables].sort(naturalOrder).map(t => <option key={t.id} value={t.id}>{`${t.tableName} · ${t.seatingCapacity} chỗ`}</option>)}</select></label>
      {over ? <label className="sw-adjust-check"><input type="checkbox" data-adjust="over-capacity" checked={extra} onChange={event => setExtra(event.target.checked)} />{`Kê thêm ghế: ${party} khách, bàn có ${table.seatingCapacity} chỗ`}</label> : null}
      <label className="sw-adjust-field">Ghi chú<input data-booking="note" maxLength={300} value={form.note} onChange={edit('note')} /></label>
    </AdjustDialog>
  );
}

function SeatDialog({ dispose, store, tables, row, onSeated }) {
  // Sort best-fit free tables first (smallest capacity >= partySize, then smaller tables, then name).
  const free = tables
    .filter(t => t.status === 'EMPTY' && !t.currentSessionId && !Number(t.pendingOrderCount))
    .sort((a, b) => {
      const aFit = a.seatingCapacity >= row.partySize ? 0 : 1;
      const bFit = b.seatingCapacity >= row.partySize ? 0 : 1;
      if (aFit !== bFit) return aFit - bFit;
      if (aFit === 0 && a.seatingCapacity !== b.seatingCapacity) return a.seatingCapacity - b.seatingCapacity;
      return naturalOrder(a, b);
    });
  const bestId = free.find(t => t.seatingCapacity >= row.partySize)?.id ?? null;
  const [tableId, setTableId] = useState(row.tableId && free.some(t => t.id === row.tableId) ? String(row.tableId) : bestId ? String(bestId) : ''), [extra, setExtra] = useState(false);
  const table = free.find(t => String(t.id) === tableId), over = table && row.partySize > table.seatingCapacity;
  return (
    <AdjustDialog dispose={dispose} title={`Nhận khách · ${row.customerName}`} detailsFirst confirmLabel={table ? `Mở ${table.tableName}` : 'Nhận khách'} ready={Boolean(table && (!over || extra))}
      details={[['Giờ đặt', timeOf(row.reservedAt)], ['Số khách', `${row.partySize} khách`]]}
      submit={async () => { await store.request(`/api/staff/reservations/${row.id}/seat`, { method: 'POST', body: { branchId: store.branchId, tableId: table.id, allowOverCapacity: extra } }); onSeated(table.id); }}>
      <label className="sw-adjust-field">Bàn<select data-booking="seat-table" value={tableId} onChange={event => { setTableId(event.target.value); setExtra(false); }}><option value="">{free.length ? 'Chọn bàn trống' : 'Không còn bàn trống'}</option>{free.map(t => <option key={t.id} value={t.id}>{`${t.tableName} · ${t.seatingCapacity} chỗ${t.id === bestId ? ' (Gợi ý)' : ''}`}</option>)}</select></label>
      {over ? <label className="sw-adjust-check"><input type="checkbox" data-adjust="over-capacity" checked={extra} onChange={event => setExtra(event.target.checked)} />{`Kê thêm ghế: ${row.partySize} khách, bàn có ${table.seatingCapacity} chỗ`}</label> : null}
    </AdjustDialog>
  );
}

export function ReservationsPanel({ store, tables, onClose, confirm = confirmDialog }) {
  const [day, setDay] = useState(() => dayOf(new Date())), [reload, setReload] = useState(0);
  const [state, setState] = useState({ loading: true, rows: [], error: '' }), [notice, setNotice] = useState('');
  useEffect(() => {
    let live = true;
    setState(current => ({ ...current, loading: true, error: '' }));
    store.request(`/api/staff/reservations?branchId=${store.branchId}&day=${day}`)
      .then(rows => { if (live) setState({ loading: false, rows: Array.isArray(rows) ? rows : [], error: '' }); })
      .catch(error => { if (live) setState({ loading: false, rows: [], error: error.message }); });
    return () => { live = false; };
  }, [store, day, reload]);
  const saved = message => { setNotice(message); setReload(n => n + 1); store.refresh().catch(() => {}); };
  const openForm = row => openDialog(dispose => <BookingDialog dispose={dispose} store={store} tables={tables} row={row} day={day} onSaved={saved} />);
  const seat = row => openDialog(dispose => <SeatDialog dispose={dispose} store={store} tables={tables} row={row} onSeated={async tableId => { await store.refresh().catch(() => {}); onClose(); await store.actions.openTable(tableId); }} />);
  async function close(row, status) {
    const label = status === 'NO_SHOW' ? 'Khách không đến' : 'Hủy đặt bàn';
    if (!await confirm({ title: `${label}?`, message: `${row.customerName} · ${timeOf(row.reservedAt)} · ${row.partySize} khách`, confirmLabel: label, tone: 'warning' })) return;
    try { await store.request(`/api/staff/reservations/${row.id}/close`, { method: 'POST', body: { branchId: store.branchId, status } }); saved(status === 'NO_SHOW' ? 'Đã ghi nhận khách không đến.' : 'Đã hủy đặt bàn.'); }
    catch (error) { setNotice(error.message); }
  }
  return (
    <section className="sw-bookings" aria-label="Đặt bàn">
      <div className="sw-bookings-head">
        <button type="button" className="sw-back" data-sw="bookings-back" onClick={onClose}><Icon name="back" />Sơ đồ bàn</button>
        <h3>Đặt bàn</h3>
        <DateField label="Ngày đặt bàn" className="sw-bookings-date" value={day} onChange={next => next && setDay(next)} required />
        <button type="button" className="sw-button sw-primary" data-sw="booking-add" onClick={() => openForm(null)}>Thêm đặt bàn</button>
      </div>
      {notice ? <p className="sw-message" role="status">{notice}</p> : null}
      {state.error ? <p className="sw-message sw-error" role="alert">{state.error}</p> : null}
      {state.loading ? <p className="sw-empty">Đang tải đặt bàn…</p> : state.rows.length ? (
        <ul className="sw-booking-list">{state.rows.map(row => {
          const [label, tone] = row.late ? ['Trễ hẹn', 'warning'] : STATUS[row.status] || [row.status, 'neutral'];
          return (
            <li key={row.id} data-booking-row={row.id} data-status={row.status}>
              <div className="sw-booking-time"><strong>{timeOf(row.reservedAt)}</strong><ToneBadge tone={tone}>{label}</ToneBadge></div>
              <div className="sw-booking-info"><b>{`${row.customerName} · ${row.partySize} khách`}</b><small>{[row.phone, row.tableName || 'Chưa xếp bàn', row.note].filter(Boolean).join(' · ')}</small></div>
              {row.status === 'BOOKED' ? <div className="sw-booking-actions">
                <button type="button" className="sw-button sw-primary" data-booking-action="seat" onClick={() => seat(row)}>Nhận khách</button>
                <button type="button" className="sw-button" data-booking-action="edit" onClick={() => openForm(row)}>Sửa</button>
                <button type="button" className="sw-button" data-booking-action="no-show" onClick={() => close(row, 'NO_SHOW')}>Không đến</button>
                <button type="button" className="sw-button" data-booking-action="cancel" onClick={() => close(row, 'CANCELLED')}>Hủy</button>
              </div> : null}
            </li>
          );
        })}</ul>
      ) : <div className="sw-empty"><strong>Chưa có khách đặt bàn trong ngày</strong></div>}
    </section>
  );
}

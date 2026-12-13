// Kitchen stations are restaurant data (admins only): add a station, rename it, turn it off or back on,
// and delete one no dish has used. Every change reloads the policy form so its slot fields match.
import { useEffect, useState } from 'react';

export function KitchenStations({ request, onChanged }) {
  const [stations, setStations] = useState(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const load = () => request('/api/kds/stations').then(setStations).catch(error => setStatus(error.message));
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(work, done) {
    if (busy) return;
    setBusy(true); setStatus('');
    try { await work(); setStatus(done); await load(); onChanged?.(); }
    catch (error) { setStatus(error.message); }
    finally { setBusy(false); }
  }
  const add = event => {
    event.preventDefault();
    const value = name.trim();
    if (value) void run(async () => { await request('/api/kds/stations', { method: 'POST', body: { name: value } }); setName(''); }, `Đã thêm ${value}.`);
  };
  const rename = (station, value) => {
    const next = value.trim();
    if (next && next !== station.name) void run(() => request(`/api/kds/stations/${station.code}`, { method: 'PATCH', body: { name: next } }), `Đã đổi tên thành ${next}.`);
  };
  const toggle = station => void run(() => request(`/api/kds/stations/${station.code}`, { method: 'PATCH', body: { isActive: !station.isActive } }),
    station.isActive ? `Đã tắt ${station.name}.` : `Đã bật ${station.name}.`);
  const remove = station => void run(() => request(`/api/kds/stations/${station.code}`, { method: 'DELETE' }), `Đã xóa ${station.name}.`);

  return (
    <section className="ks-stations" aria-label="Trạm bếp" data-ks-stations="">
      <h3>Trạm bếp</h3>
      {stations ? <ul>{stations.map(station => (
        <li key={station.code} className={station.isActive ? undefined : 'is-off'} data-station-row={station.code}>
          <input aria-label={`Tên ${station.name}`} defaultValue={station.name} key={station.name} maxLength={40} disabled={busy}
            onBlur={event => rename(station, event.currentTarget.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); } }} />
          <span className="ks-stations__count">{station.isActive ? `${station.dishCount} món` : 'Đã tắt'}</span>
          <button type="button" className="btn secondary" disabled={busy} data-station-toggle={station.code} onClick={() => toggle(station)}>{station.isActive ? 'Tắt' : 'Bật'}</button>
          {station.dishCount ? null : <button type="button" className="btn secondary" disabled={busy} data-station-delete={station.code} onClick={() => remove(station)}>Xóa</button>}
        </li>
      ))}</ul> : null}
      <form className="ks-stations__add" onSubmit={add}>
        <input aria-label="Tên trạm mới" placeholder="Tên trạm mới" value={name} maxLength={40} disabled={busy} onChange={event => setName(event.currentTarget.value)} />
        <button type="submit" className="btn primary" disabled={busy || !name.trim()}>Thêm trạm</button>
      </form>
      <p className="ks-status" role="status">{status}</p>
    </section>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { readStoredJson, tryStoreJson } from '@dusko/core/browser-storage.js';

const MODES = [['returning', 'Khách quen'], ['new', 'Đăng ký thành viên'], ['guest', 'Bỏ qua']];
const storageOf = () => ({ getItem: key => localStorage.getItem(key), setItem: (key, value) => localStorage.setItem(key, value) });

/** Optional loyalty lookup/registration; staff confirm the guest at the table, then this polls for it. */
export function Recognition({ token, request, sessionId, store }) {
  const key = `dusko-customer-mode:${token}`;
  const [mode, setMode] = useState(() => readStoredJson(storageOf(), key, 'guest', value => ['guest', 'new', 'returning'].includes(value)));
  const [verified, setVerified] = useState(null);
  const [pending, setPending] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [phone, setPhone] = useState('');
  const [fullName, setFullName] = useState('');
  const [message, setMessage] = useState('');
  const session = useRef(sessionId), timer = useRef(null), current = useRef(null);
  current.current = verified;

  // A new table session forgets the previous guest.
  if (session.current !== sessionId) {
    session.current = sessionId;
    clearInterval(timer.current); timer.current = null;
    if (verified || phone || fullName || message) { setVerified(null); setPhone(''); setFullName(''); setMessage(''); }
  }

  const poll = useCallback(async () => {
    const asked = session.current; if (!asked) return;
    try {
      const data = await request(`/api/public/tables/${token}/customer`);
      if (asked !== session.current) return;
      const next = data?.verified ? data : null;
      if (JSON.stringify(next) !== JSON.stringify(current.current)) { setVerified(next); setMessage(next ? 'Đã xác nhận tại bàn. Ưu đãi áp dụng theo điều kiện của nhà hàng.' : ''); }
    } catch (error) { setMessage(`Chưa cập nhật được thành viên: ${error.message}`); }
  }, [request, token]);

  useEffect(() => { poll(); return store.on('customer.verified', poll); }, [poll, store, sessionId]);
  useEffect(() => () => clearInterval(timer.current), []);

  async function submit(event) {
    event.preventDefault(); if (pending) return;
    setPending(true); const asked = session.current; setMessage('Đang xử lý…');
    try {
      const register = mode === 'new';
      const data = await request(`/api/public/tables/${token}/customer/${register ? 'register' : 'lookup'}`, { method: 'POST', body: JSON.stringify(register ? { phone, fullName } : { phone }) });
      if (asked !== session.current) return;
      setMessage(register ? 'Đã đăng ký. Nhờ nhân viên xác nhận tại bàn để nhận ưu đãi.' : data.exists ? `Tìm thấy ${data.maskedName} · ${data.phone}. Nhờ nhân viên xác nhận tại bàn.` : 'Chưa tìm thấy khách. Bạn vẫn có thể gọi món hoặc đăng ký thành viên.');
      if (register || data.exists) { if (!timer.current) timer.current = setInterval(poll, 15000); poll(); }
    } catch (error) { setMessage(error.message); }
    finally { setPending(false); }
  }

  return (
    <div id="customer-recognition">
      <details className="customer-recognition" open={expanded} onToggle={event => setExpanded(event.currentTarget.open)}>
        <summary>{verified ? 'Thành viên đã được xác nhận' : 'Ưu đãi thành viên · Không bắt buộc'}</summary>
        <p>Bạn có thể chọn món và gửi yêu cầu mà không cần đăng ký.</p>
        {verified ? <>
          <p>Xin chào <strong>{verified.maskedName}</strong>{` · ${verified.tierName || 'Khách quen'}`}</p>
          {verified.promotions?.length ? <ul>{verified.promotions.map(p => <li key={p.code}>{`${p.name} (${p.code})`}</li>)}</ul> : null}
        </> : <>
          <div className="recognition-choices">{MODES.map(([id, label]) => <button key={id} type="button" data-rec-mode={id} aria-pressed={mode === id} onClick={() => { setMode(id); tryStoreJson(storageOf(), key, id); setMessage(''); }}>{label}</button>)}</div>
          {mode !== 'guest' ? <form onSubmit={submit}>
            {mode === 'new' ? <label>Họ tên<input name="fullName" value={fullName} onChange={event => setFullName(event.target.value)} required maxLength={100} autoComplete="name" /></label> : null}
            <label>Số điện thoại<input name="phone" value={phone} onChange={event => setPhone(event.target.value)} type="tel" inputMode="tel" required maxLength={20} autoComplete="tel" /></label>
            <button type="submit" disabled={pending}>{mode === 'new' ? 'Đăng ký' : 'Tra cứu'}</button>
          </form> : null}
        </>}
        <p role="status" data-rec-message="">{message}</p>
      </details>
    </div>
  );
}

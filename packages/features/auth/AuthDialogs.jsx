// Sign-in security dialogs (same markup as the previous vanilla dialogs; mfa-login.css applies unchanged,
// accounts.css is imported by each app where the password dialog was before).
import './mfa-login.css';
import { useEffect, useRef, useState } from 'react';
import { ModalDialog } from '@dusko/ui/react/dialog.jsx';

const close = ref => ref.current?.close();

export function PasswordDialog({ api, signedOut, onClose }) {
  const ref = useRef(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (data.newPassword !== data.repeatPassword) { setStatus('Hai mật khẩu mới chưa khớp.'); return; }
    setBusy(true);
    try { await api('/api/auth/password', { method: 'POST', body: { currentPassword: data.currentPassword, newPassword: data.newPassword } }); close(ref); signedOut(); }
    catch (error) { setStatus(error.message); }
    finally { setBusy(false); }
  }
  return (
    <ModalDialog dialogRef={ref} className="account-dialog" onClose={onClose}>
      <form onSubmit={submit}><h2>Đổi mật khẩu</h2><p>Sau khi đổi, bạn cần đăng nhập lại trên các thiết bị.</p>
        <label>Mật khẩu hiện tại<input type="password" name="currentPassword" autoComplete="current-password" required /></label>
        <label>Mật khẩu mới<input type="password" name="newPassword" autoComplete="new-password" minLength={10} required /></label><small>Ít nhất 10 ký tự, có chữ và số.</small>
        <label>Nhập lại mật khẩu mới<input type="password" name="repeatPassword" autoComplete="new-password" required /></label>
        <p role="status">{status}</p>
        <div className="account-actions"><button className="btn secondary close" type="button" onClick={() => close(ref)}>Đóng</button><button className="btn primary" type="submit" disabled={busy}>Đổi mật khẩu</button></div>
      </form>
    </ModalDialog>
  );
}

/** A manager's short PIN, typed on a staff device to approve one action there. */
export function ApprovalPinDialog({ api, onClose, onSaved }) {
  const ref = useRef(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (data.pin !== data.repeatPin) { setStatus('Hai mã PIN chưa khớp.'); return; }
    setBusy(true);
    try { await api('/api/auth/approval-pin', { method: 'POST', body: { currentPassword: data.currentPassword, pin: data.pin } }); close(ref); onSaved?.(); }
    catch (error) { setStatus(error.message); }
    finally { setBusy(false); }
  }
  return (
    <ModalDialog dialogRef={ref} className="account-dialog" onClose={onClose}>
      <form onSubmit={submit}><h2>Mã PIN duyệt</h2>
        <label>Mật khẩu hiện tại<input type="password" name="currentPassword" autoComplete="current-password" required /></label>
        <label>Mã PIN mới<input type="password" name="pin" inputMode="numeric" autoComplete="off" pattern="[0-9]{4,6}" minLength={4} maxLength={6} required /></label>
        <label>Nhập lại mã PIN<input type="password" name="repeatPin" inputMode="numeric" autoComplete="off" maxLength={6} required /></label>
        <p role="status">{status}</p>
        <div className="account-actions"><button className="btn secondary close" type="button" onClick={() => close(ref)}>Đóng</button><button className="btn primary" type="submit" disabled={busy}>Lưu mã PIN</button></div>
      </form>
    </ModalDialog>
  );
}

const CloseX = ({ dialog }) => <button type="button" data-close="" className="mfa-close" aria-label="Đóng" onClick={() => close(dialog)}>×</button>;

function downloadCodes(codes) {
  const url = URL.createObjectURL(new Blob(['DUSKO - MÃ KHÔI PHỤC XÁC THỰC\nMỗi mã dùng một lần. Không chia sẻ.\n\n' + codes.join('\n')], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = 'Dusko-ma-khoi-phuc.txt'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Authenticator code (or recovery code) for a login challenge; first-time setup shows the QR. */
export function MfaDialog({ result, setup, request, remember, onVerified, onClose }) {
  const ref = useRef(null);
  const input = useRef(null);
  const [recovery, setRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [trust, setTrust] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(null);
  const [ack, setAck] = useState(false);
  const toggled = useRef(false);
  useEffect(() => { if (toggled.current) input.current?.focus(); toggled.current = true; }, [recovery]);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    try {
      const verified = await request('/api/auth/mfa/verify', { method: 'POST', body: { challengeToken: result.challengeToken, code: code.trim(), trustDevice: !recovery && trust } });
      remember?.(verified);
      if (!ref.current?.isConnected) return;
      if (verified.recoveryCodes) setSaved(verified);
      else onVerified(verified, () => close(ref));
    } catch (err) {
      if (ref.current?.isConnected) { setError(err.message); setCode(''); input.current?.focus(); }
    } finally { setBusy(false); }
  }

  if (saved) {
    return (
      <ModalDialog dialogRef={ref} className="mfa-dialog" aria-labelledby="mfa-title" onClose={onClose}>
        <span className="mfa-kicker">THIẾT LẬP THÀNH CÔNG</span><h2>Lưu mã khôi phục</h2>
        <p>Dùng khi mất điện thoại. Mỗi mã dùng một lần cùng mật khẩu đăng nhập. Các mã chỉ hiển thị tại bước này.</p>
        <div className="mfa-recovery-codes">{saved.recoveryCodes.map(c => <code key={c}>{c}</code>)}</div>
        <button type="button" data-download="" className="btn secondary" onClick={() => downloadCodes(saved.recoveryCodes)}>Tải mã khôi phục</button>
        <label className="mfa-ack"><input type="checkbox" checked={ack} onChange={event => setAck(event.target.checked)} /> Tôi đã lưu mã ở nơi an toàn</label>
        <button type="button" data-continue="" className="btn" disabled={!ack} onClick={() => onVerified(saved, () => close(ref))}>Tiếp tục vào hệ thống</button>
      </ModalDialog>
    );
  }
  return (
    <ModalDialog dialogRef={ref} className="mfa-dialog" aria-labelledby="mfa-title" onClose={onClose} focus="input[name=code]">
      <CloseX dialog={ref} />
      <span className="mfa-kicker">BẢO VỆ TÀI KHOẢN QUẢN TRỊ</span>
      <h2 id="mfa-title">{setup ? 'Thiết lập Authenticator' : 'Xác thực hai bước'}</h2>
      {setup ? <>
        <p>Mở Google Authenticator hoặc Microsoft Authenticator, chọn thêm tài khoản và quét mã QR bên dưới.</p>
        <img alt="QR liên kết Authenticator" width="240" height="240" src={setup.qrDataUrl} />
        <details><summary>Không quét được mã QR?</summary><p>Chọn nhập khóa thiết lập trong ứng dụng:</p><code className="mfa-secret">{setup.secret}</code></details>
        <p>Nhập mã 6 số đang hiển thị để xác nhận thiết lập.</p>
      </> : <p>Nhập mã 6 số từ ứng dụng Authenticator đã liên kết với tài khoản.</p>}
      <form onSubmit={submit}>
        <label data-code-label="">{recovery ? 'Mã khôi phục dùng một lần' : 'Mã Authenticator'}<input ref={input} name="code" inputMode={recovery ? 'text' : 'numeric'} autoComplete="one-time-code" pattern={recovery ? '[A-Fa-f0-9 -]{16,32}' : '[0-9]{6}'} minLength={recovery ? 16 : 6} maxLength={recovery ? 32 : 6} required value={code} onChange={event => setCode(event.target.value)} /></label>
        <label className="mfa-trust"><input name="trustDevice" type="checkbox" disabled={recovery} checked={!recovery && trust} onChange={event => setTrust(event.target.checked)} /> Lưu thiết bị này trong 1 ngày (chỉ dùng trên thiết bị cá nhân)</label>
        <p className="mfa-error" role="status">{error}</p>
        <button type="submit" className="btn" disabled={busy}>{setup ? 'Xác nhận và bật xác thực' : 'Xác thực'}</button>
      </form>
      {!setup ? <>
        <button type="button" data-recovery="" className="mfa-link" onClick={() => { setCode(''); setRecovery(r => !r); }}>{recovery ? 'Dùng mã Authenticator' : 'Mất Authenticator? Dùng mã khôi phục'}</button>
        <p data-recovery-help="" className="mfa-help" hidden={!recovery}>Nhập một mã khôi phục đã lưu khi liên kết thiết bị. Sau khi đăng nhập, vào Tài khoản → Authenticator để liên kết điện thoại mới. Nếu mất cả mã khôi phục, liên hệ người vận hành hệ thống để xác minh danh tính và nhận mã cấp quyền thiết lập lại. Chỉ có mật khẩu không đủ để đổi thiết bị.</p>
      </> : null}
      <p className="mfa-help">Phiên xác thực có hiệu lực 5 phút. Bật ngày giờ tự động trên điện thoại. Mỗi mã chỉ dùng một lần. Thiết bị đã lưu hết hạn sau đúng 24 giờ và không tự gia hạn.</p>
    </ModalDialog>
  );
}

/** One-time enrollment token from the operator, before the first Authenticator setup. */
export function EnrollmentDialog({ request, username, password, onAuthorized, onClose }) {
  const ref = useRef(null);
  const [token, setToken] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const result = await request('/api/auth/login', { method: 'POST', body: { username, password, enrollmentToken: token.trim() } });
      if (!ref.current?.isConnected) return;
      if (result.enrollmentRequired || !result.challengeToken) throw Error('Chưa được cấp quyền thiết lập. Liên hệ người vận hành hệ thống.');
      onAuthorized(result, () => close(ref));
    } catch (error) { if (ref.current?.isConnected) { setStatus(error.message); setToken(''); } }
    finally { setBusy(false); }
  }
  return (
    <ModalDialog dialogRef={ref} className="mfa-dialog" onClose={onClose} focus="input">
      <CloseX dialog={ref} />
      <h2>Cấp quyền thiết lập Authenticator</h2>
      <p>Tài khoản chưa liên kết thiết bị xác thực. Liên hệ người vận hành để xác minh danh tính và nhận mã cấp quyền riêng. Mã này khác với mã 6 số trong Authenticator.</p>
      <form onSubmit={submit}>
        <label>Mã cấp quyền thiết lập<input name="enrollmentToken" type="password" autoComplete="off" required minLength={64} maxLength={64} pattern="[a-f0-9]{64}" value={token} onChange={event => setToken(event.target.value)} /></label>
        <p className="mfa-error" role="status">{status}</p>
        <button type="submit" className="btn" disabled={busy}>Tiếp tục thiết lập</button>
      </form>
    </ModalDialog>
  );
}

/** Confirms password and current code, then hands the new challenge to the setup dialog. */
export function ReconfigureDialog({ request, complete, onDone, onClose }) {
  const ref = useRef(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    try {
      const challenge = await request('/api/auth/mfa/reset', { method: 'POST', body: { password: form.elements.password.value, code: form.elements.code.value.trim() } });
      close(ref);
      await complete(challenge);
      onDone();
    } catch (error) { if (ref.current?.isConnected) setStatus(error.message); else onDone(); }
    finally { setBusy(false); }
  }
  return (
    <ModalDialog dialogRef={ref} className="mfa-dialog" onClose={onClose}>
      <CloseX dialog={ref} />
      <h2>Đổi ứng dụng Authenticator</h2>
      <p>Xác nhận mật khẩu và mã Authenticator hiện tại hoặc một mã khôi phục. Thiết lập cũ vẫn hoạt động cho đến khi bạn quét và xác nhận khóa mới.</p>
      <form onSubmit={submit}>
        <label>Mật khẩu hiện tại<input name="password" type="password" autoComplete="current-password" required /></label>
        <label>Mã Authenticator hoặc mã khôi phục<input name="code" autoComplete="one-time-code" required maxLength={32} /></label>
        <p className="mfa-error" role="status">{status}</p>
        <button type="submit" className="btn" disabled={busy}>Thiết lập lại</button>
      </form>
    </ModalDialog>
  );
}

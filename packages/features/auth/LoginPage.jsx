import './app-entry.css';
import { useState } from 'react';
import { managementUrl, staffUrl } from './entry-urls.js';

const loginError = err => {
  const text = String(err?.message || '');
  return /can.t reach database|database server|prisma/i.test(text) ? 'Hệ thống đang tạm thời không kết nối được cơ sở dữ liệu. Vui lòng thử lại sau.' : (text || 'Không thể đăng nhập. Vui lòng thử lại.');
};

/** Sign-in page shared by the management and staff apps (same markup as the previous mountLogin()). */
export function LoginPage({ staff = false, submit, message = '' }) {
  const [error, setError] = useState({ text: message, kind: undefined });
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  async function onSubmit(event) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true); setError(e => ({ ...e, text: '' }));
    // progress(text) shows a step of a longer sign-in (Authenticator) in the same status line.
    const progress = text => setError({ text, kind: 'progress' });
    try { await submit(form.elements.username.value.trim(), form.elements.password.value, progress); }
    catch (err) { setError({ text: loginError(err), kind: 'error' }); }
    finally { setBusy(false); }
  }
  return (
    <main className="entry-page">
      <header><a className="entry-brand" href={managementUrl}><img className="dusko-logo" src="/dusko-logo-v1.png" alt="" />Dusko Restaurant</a>
        <nav className="entry-destinations" aria-label="Khu vực đăng nhập"><a href={managementUrl} aria-current={!staff ? 'page' : undefined}>Quản lý</a><a href={staffUrl} aria-current={staff ? 'page' : undefined}>Nhân viên</a></nav></header>
      <section className="entry-form-panel"><div className="entry-form-box">
        <h1>{`Đăng nhập ${staff ? 'nhân viên' : 'quản lý'}`}</h1><p>Nhập tài khoản để bắt đầu làm việc.</p>
        <form onSubmit={onSubmit}>
          <label>Tên đăng nhập<input name="username" autoComplete="username" required placeholder="Nhập tên đăng nhập" autoCapitalize="none" spellCheck="false" /></label>
          <label>Mật khẩu<div className="entry-password"><input name="password" type={shown ? 'text' : 'password'} autoComplete="current-password" required placeholder="Nhập mật khẩu" /><button type="button" data-password="" aria-label={shown ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShown(s => !s)}>{shown ? 'Ẩn' : 'Hiện'}</button></div></label>
          <p className="entry-error" role="status" aria-live="polite" data-kind={error.kind}>{error.text}</p>
          <button className="entry-submit" type="submit" disabled={busy}>{busy ? 'Đang đăng nhập…' : 'Đăng nhập'}</button>
        </form>
        <div className="entry-account-help">Chưa có tài khoản hoặc quên mật khẩu?<br />Liên hệ quản lý nhà hàng để được hỗ trợ.</div>
      </div></section>
    </main>
  );
}

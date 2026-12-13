import { FilterSelect } from '@dusko/ui/react/components.jsx';
import { useCallback, useEffect, useRef, useState } from 'react';
import { jsonRequest } from '@dusko/core/json-request.js';
import { canAdminister, canManage } from '@dusko/core/permissions.js';
import { sharedToast } from '@dusko/ui/components/toast.js';
import { authenticatorLogin, reconfigureAuthenticator } from '@dusko/features/auth/mfa-login.js';
import { approvalPinDialog, passwordDialog } from '@dusko/features/auth/accounts.js';
import { managementUrl } from '@dusko/features/auth/entry-urls.js';
import { LoginPage } from '@dusko/features/auth/LoginPage.jsx';
import { KitchenWorkspace } from '@dusko/features/kitchen/KitchenWorkspace.jsx';
import { CustomerLookup } from '@dusko/features/receipt/CustomerLookup.jsx';
import { ReceiptManager } from '@dusko/features/receipt/ReceiptManager.jsx';
import { DailyReport } from '@dusko/features/receipt/DailyReport.jsx';
import { createServiceStore } from '@dusko/features/service/service-store.js';
import { ServiceWorkspace } from '@dusko/features/service/ServiceWorkspace.jsx';
import { shellLabels, staffShellsFor } from './role-picker.js';

const ROLE_NAMES = { ADMIN: 'Quản trị viên', MANAGER: 'Quản lý', CASHIER: 'Thu ngân', WAITER: 'Nhân viên phục vụ', CHEF: 'Bếp' };
const readAuth = () => { try { return JSON.parse(sessionStorage.getItem('dusko-auth') || 'null'); } catch { return null; } };

function RolePicker({ user, shells, onPick, onLogout }) {
  const [selecting, setSelecting] = useState(false);
  const [error, setError] = useState('');
  async function pick(id) {
    if (selecting) return;
    setSelecting(true);
    try { await onPick(id); } catch (err) { setError(err.message); } finally { setSelecting(false); }
  }
  return (
    <main className="role-picker">
      <div className="role-picker-header"><img className="dusko-logo" src="/dusko-logo-v1.png" alt="Dusko Restaurant" /><button type="button" data-picker-logout="" onClick={onLogout}>Đăng xuất</button></div>
      <h1>Chọn khu vực làm việc</h1><p>{user.fullName}</p>
      <div className="role-picker-grid">{shells.map(id => (
        <button key={id} type="button" className="role-card" data-shell={id} disabled={selecting} onClick={() => pick(id)}><strong>{shellLabels[id]}</strong><span className="role-card-enter">Vào khu vực</span></button>
      ))}</div>
      <p role="status" data-picker-error="">{error}</p>
    </main>
  );
}

// Waiter or cashier tables; the cashier also gets receipts and customer lookup.
function ServiceArea({ request, branchId, cashier, userId, imageBase, manager }) {
  const [store] = useState(() => createServiceStore({ request, branchId, role: cashier ? 'CASHIER' : 'WAITER', userId, imageBase, toast: sharedToast(), manager }));
  const [view, setView] = useState('service');
  return <>
    {cashier ? <nav className="staff-work-nav" aria-label="Không gian làm việc">{[['service', 'Bàn chờ thanh toán'], ['receipts', 'Hóa đơn'], ['daily', 'Tổng kết ngày'], ['customers', 'Khách hàng']].map(([id, label]) => <button key={id} type="button" data-view={id} aria-pressed={String(view === id)} onClick={() => setView(id)}>{label}</button>)}</nav> : null}
    <div id="service-workspace" className="staff-app-surface">
      <ServiceWorkspace store={store} data-service-pane="" hidden={view !== 'service'} />
      <div data-other-pane="" hidden={view === 'service'}>
        {view === 'receipts' ? <ReceiptManager request={request} branchId={branchId} canAdjust manager={manager} onNotice={message => sharedToast().success(message)} /> : null}
        {view === 'daily' ? <DailyReport request={request} branchId={branchId} /> : null}
        {view === 'customers' ? <CustomerLookup request={request} branchId={branchId} /> : null}
      </div>
    </div>
  </>;
}

function Workspace({ user, shell, branches, request, api, onSwitch, onPassword, onMfa, onLogout }) {
  const [branchId, setBranchId] = useState(Number(user.branchId || branches[0].id));
  return <>
    <header className="staff-app-header"><b><img className="dusko-logo" src="/dusko-logo-v1.png" alt="Dusko Restaurant" /><span>DUSKO<small>{shellLabels[shell]}</small></span></b>
      <div>{canManage(user) ? <a href={managementUrl}>Trang quản lý ↗</a> : null}{canAdminister(user) ? <button id="mfa-settings" onClick={onMfa}>Authenticator</button> : null}{canManage(user) ? <button id="approval-pin" onClick={() => approvalPinDialog(request, () => sharedToast().success?.('Đã lưu mã PIN duyệt'))}>Mã PIN duyệt</button> : null}<button id="switch-role" onClick={onSwitch}>Đổi khu vực</button><button id="password" onClick={onPassword}>Đổi mật khẩu</button><button id="logout" onClick={onLogout}>Đăng xuất</button></div></header>
    <main className="staff-main">
      <div className="staff-toolbar">
        <p className="staff-identity"><span className="staff-avatar">{(user.fullName || 'N').slice(0, 1).toLocaleUpperCase('vi')}</span><span><strong>{user.fullName}</strong><small>{ROLE_NAMES[user.role]}</small></span></p>
        {branches.length ? <div className="staff-branch"><FilterSelect label="Chi nhánh" id="staff-branch" value={branchId} onChange={event => setBranchId(Number(event.target.value))}>{branches.map(branch => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</FilterSelect></div> : null}
      </div>
      {shell === 'kitchen'
        ? <div id="service-workspace" className="staff-app-surface"><KitchenWorkspace key={branchId} request={request} branchId={branchId} canConfigure={canManage(user)} /></div>
        : <ServiceArea key={branchId} request={request} branchId={branchId} cashier={shell === 'cashier'} userId={user.id} imageBase={api} manager={canManage(user)} />}
    </main>
  </>;
}

export function StaffApp({ api = '' }) {
  const auth = useRef(readAuth());
  const [screen, setScreen] = useState({ name: auth.current ? 'loading' : 'login', message: '' });

  const signOut = useCallback((message = '', keepShell = false) => {
    auth.current = null;
    sessionStorage.removeItem('dusko-auth');
    if (!keepShell) sessionStorage.removeItem('dusko-shell');
    setScreen({ name: 'login', message, key: Date.now() });
  }, []);
  // A failed start shows the sign-in page but keeps the session, like the previous app.
  const showLogin = useCallback(message => setScreen({ name: 'login', message, key: Date.now() }), []);

  const request = useCallback(async (path, options = {}) => {
    try { return await jsonRequest(api, path, { ...options, token: auth.current?.token }); }
    catch (error) { if (error.status === 401 && auth.current) signOut('Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.'); throw error; }
  }, [api, signOut]);

  const startWorkspace = useCallback(async (selectedShell = null) => {
    const profile = await request('/api/auth/profile');
    if (!auth.current) return;
    auth.current.user = { ...auth.current.user, ...profile };
    sessionStorage.setItem('dusko-auth', JSON.stringify(auth.current));
    const user = auth.current.user;
    const shells = staffShellsFor(user);
    if (!shells.length) throw Error('Tài khoản chưa có vai trò làm việc. Liên hệ quản lý.');
    const shell = shells.includes(selectedShell) ? selectedShell : null;
    if (!shell) { setScreen({ name: 'picker', user, shells, key: Date.now() }); return; }
    let branches = [];
    if (!user.branchId) {
      if (!canAdminister(user)) throw Error('Tài khoản chưa được gán chi nhánh. Nhờ quản lý cập nhật.');
      branches = await request('/api/catalog/branches');
      if (!branches.length) throw Error('Chưa có chi nhánh để phục vụ.');
    }
    setScreen({ name: 'workspace', user, shell, branches, key: Date.now() });
  }, [request]);

  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !auth.current) return;
    started.current = true;
    startWorkspace().catch(error => showLogin(error.message));
  }, [startWorkspace, showLogin]);

  if (screen.name === 'login') {
    return <LoginPage key={screen.key} staff message={screen.message} submit={async (username, password) => {
      const result = await authenticatorLogin(request, username, password);
      if (!staffShellsFor(result.user).length) throw Error('Tài khoản này không có quyền truy cập web nhân viên');
      auth.current = result;
      sessionStorage.setItem('dusko-auth', JSON.stringify(result));
      await startWorkspace();
    }} />;
  }
  if (screen.name === 'picker') {
    return <RolePicker key={screen.key} user={screen.user} shells={screen.shells} onPick={startWorkspace} onLogout={() => signOut()} />;
  }
  if (screen.name === 'workspace') {
    return <Workspace key={screen.key} user={screen.user} shell={screen.shell} branches={screen.branches} request={request} api={api}
      onSwitch={() => { sessionStorage.removeItem('dusko-shell'); startWorkspace().catch(error => showLogin(error.message)); }}
      onPassword={() => passwordDialog(request, () => signOut('Đã đổi mật khẩu. Vui lòng đăng nhập lại.', true))}
      onMfa={() => reconfigureAuthenticator(request, () => signOut('Đã đổi Authenticator. Hãy đăng nhập lại.', true))}
      onLogout={() => signOut()} />;
  }
  return null;
}

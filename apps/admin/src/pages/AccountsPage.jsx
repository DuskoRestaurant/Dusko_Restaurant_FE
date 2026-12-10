// Tài khoản nhân viên: list (?page=users), create (?id=new) and account detail (?id=<userId>).
// The page loads /api/users itself so the loading and retry states stay on the page.
import { useEffect, useRef, useState } from 'react';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { DetailList, Icon, MetricCard, MetricGrid, RowMenu, SearchField, StatusBadge } from '@dusko/ui/react/components.jsx';
import { passwordDialog } from '@dusko/features/auth/accounts.js';
import { reconfigureAuthenticator } from '@dusko/features/auth/mfa-login.js';
import { PagedTable } from './kit.jsx';

export const ROLES = { ADMIN: 'Quản trị viên', MANAGER: 'Quản lý', CASHIER: 'Thu ngân', WAITER: 'Phục vụ', CHEF: 'Bếp' };
const ROLE_TONE = { ADMIN: 'danger', MANAGER: 'warning', CASHIER: 'info', WAITER: 'neutral', CHEF: 'neutral' };
const formatDate = value => { const d = value ? new Date(value) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—'; };
const RoleBadge = ({ role }) => <StatusBadge tone={ROLE_TONE[role] || 'neutral'}>{ROLES[role] || role}</StatusBadge>;
const ActiveBadge = ({ active }) => <StatusBadge tone={active ? 'success' : 'neutral'}>{active ? 'Hoạt động' : 'Đã khóa'}</StatusBadge>;
const Loading = ({ text }) => <div className="empty"><p role="status">{text}</p></div>;

async function revokeSessions({ request, user, userId, signedOut, setStatus, setBusy }) {
  if (!user) return;
  if (!await confirmDialog({ title: 'Thu hồi phiên đăng nhập?', message: 'Tài khoản sẽ bị đăng xuất khỏi mọi thiết bị và phải đăng nhập lại.', details: [['Tài khoản', user.username], ['Họ tên', user.fullName], ['Vai trò', ROLES[user.role] || user.role]], confirmLabel: 'Thu hồi phiên', tone: 'warning' })) return;
  setBusy?.(true);
  try { await request(`/api/users/${user.id}/revoke-sessions`, { method: 'POST' }); if (user.id === userId) { signedOut(); return; } setStatus('Đã thu hồi phiên đăng nhập của tài khoản.'); }
  catch (error) { setStatus(error.message); }
  finally { setBusy?.(false); }
}

function AccountList({ users, branchName, open, revoke }) {
  const [search, setSearch] = useState(''), [role, setRole] = useState(''), [active, setActive] = useState('');
  const [revoking, setRevoking] = useState(null);
  const q = search.trim().toLocaleLowerCase('vi');
  const activeCount = users.filter(user => user.isActive).length;
  const rows = users.map(user => ({
    key: user.id, filtered: !(`${user.username} ${user.fullName}`.toLocaleLowerCase('vi').includes(q) && (!role || user.role === role) && (!active || String(user.isActive) === active)),
    props: { 'data-search': `${user.username} ${user.fullName}`.toLocaleLowerCase('vi'), 'data-role': user.role, 'data-active': String(user.isActive) },
    cellClass: [, 'mod-desktop-only', 'mod-desktop-only', 'mod-desktop-only', , 'mod-actions-cell'],
    cells: [
      <><button type="button" className="mod-code" data-edit={user.id} onClick={() => open(user.id)}>{user.username}</button><span className="mod-mobile-only">{`${user.fullName} · ${ROLES[user.role]} · ${branchName(user)}`}</span></>,
      user.fullName, <RoleBadge role={user.role} />, branchName(user), <ActiveBadge active={user.isActive} />,
      <RowMenu label={`Thao tác cho ${user.username}`} items={[
        { action: 'account-view', label: 'Xem chi tiết', icon: 'eye', props: { 'data-edit': user.id }, onSelect: () => open(user.id) },
        { action: 'account-revoke', label: 'Thu hồi phiên đăng nhập', icon: 'logout', danger: true, props: { 'data-revoke': user.id, disabled: revoking === user.id || undefined }, onSelect: () => revoke(user, busy => setRevoking(busy ? user.id : null)) },
      ]} />,
    ],
  }));
  return <>
    <MetricGrid>
      <MetricCard label="Tổng tài khoản" value={String(users.length)} description="Tất cả vai trò" icon={<Icon name="users" />} layout="badge" tint="teal" />
      <MetricCard label="Đang hoạt động" value={String(activeCount)} description="Có thể đăng nhập" icon={<Icon name="userCheck" />} layout="badge" tint="green" />
      <MetricCard label="Đã khóa" value={String(users.length - activeCount)} description="Không thể đăng nhập" icon={<Icon name="ban" />} layout="badge" tint="rose" />
      <MetricCard label="Quản trị & quản lý" value={String(users.filter(user => ['ADMIN', 'MANAGER'].includes(user.role)).length)} description="Dùng trang quản lý" icon={<Icon name="shield" />} layout="badge" tint="violet" />
    </MetricGrid>
    <div className="mod-filters">
      <SearchField id="account-search" placeholder="Tìm tên đăng nhập hoặc họ tên" value={search} onChange={setSearch} />
      <select id="account-role" aria-label="Lọc theo vai trò" value={role} onChange={event => setRole(event.target.value)}><option value="">Tất cả vai trò</option>{Object.entries(ROLES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
      <select id="account-active" aria-label="Lọc theo trạng thái" value={active} onChange={event => setActive(event.target.value)}><option value="">Tất cả trạng thái</option><option value="true">Hoạt động</option><option value="false">Đã khóa</option></select>
      <button type="button" className="mod-clear" id="account-clear" disabled={!q && !role && !active} onClick={() => { setSearch(''); setRole(''); setActive(''); }}>Xóa bộ lọc</button>
    </div>
    <PagedTable compact scrollClassName="" headers={['Tài khoản', 'Họ tên', 'Vai trò', 'Chi nhánh', 'Trạng thái', '']} rows={rows} resetKey={`${q}|${role}|${active}`} />
  </>;
}

function AccountDetail({ request, branches, userId, signedOut, goTo, users, detailId, branchName, reload, note }) {
  const creating = detailId === 'new';
  const user = creating ? null : users.find(item => String(item.id) === detailId);
  const [status, setStatus] = useState(note), [formStatus, setFormStatus] = useState(''), [saving, setSaving] = useState(false), [revoking, setRevoking] = useState(false);
  const formRef = useRef(null);
  if (!creating && !user) return <div className="empty"><p>{`Không tìm thấy tài khoản #${detailId}.`}</p></div>;
  const self = user?.id === userId;
  const submit = async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    data.isActive = data.isActive === 'true'; data.branchId = data.branchId ? Number(data.branchId) : null;
    if (user && !data.password) delete data.password;
    if (user) {
      const changes = [];
      if (data.fullName !== user.fullName) changes.push(['Họ tên', data.fullName]);
      if (data.role !== user.role) changes.push(['Vai trò', `${ROLES[user.role] || user.role} → ${ROLES[data.role] || data.role}`]);
      if (data.branchId !== (user.branchId ?? null)) changes.push(['Chi nhánh', `${branchName(user)} → ${branchName(data)}`]);
      if (data.isActive !== user.isActive) changes.push(['Trạng thái', data.isActive ? 'Mở khóa đăng nhập' : 'Khóa đăng nhập']);
      if (data.password) changes.push(['Mật khẩu', 'Đặt lại mật khẩu mới']);
      if (!changes.length) { setFormStatus('Chưa có thay đổi nào.'); return; }
      if (!await confirmDialog({ title: 'Lưu thay đổi tài khoản?', message: 'Tài khoản sẽ bị đăng xuất khỏi các thiết bị đang dùng.', details: [['Tài khoản', user.username], ...changes], confirmLabel: 'Lưu thay đổi', tone: data.isActive ? 'primary' : 'warning' })) return;
    }
    setSaving(true);
    try {
      const saved = await request(`/api/users${user ? '/' + user.id : ''}`, { method: user ? 'PATCH' : 'POST', body: data });
      if (user?.id === userId) { signedOut(); return; }
      // A new account opens its own detail page; an edit re-renders in place.
      if (!user) { goTo(saved?.id ?? null); return; }
      await reload('Đã lưu tài khoản.');
    }
    catch (error) { setFormStatus(error.message); }
    finally { setSaving(false); }
  };
  const resetPassword = () => {
    if (self) return passwordDialog(request, signedOut);
    const input = formRef.current.elements.password; input.focus(); input.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    setFormStatus('Nhập mật khẩu mới rồi bấm Lưu thay đổi.');
  };
  const resetMfa = async () => {
    if (!await confirmDialog({ title: 'Đặt lại Authenticator?', message: 'Bạn sẽ quét mã QR mới và cần đăng nhập lại bằng mã mới. Ứng dụng Authenticator cũ sẽ không dùng được nữa.', details: [['Tài khoản', user.username], ['Vai trò', ROLES[user.role]], ['Cần chuẩn bị', 'Mật khẩu và mã Authenticator hiện tại']], confirmLabel: 'Tiếp tục', tone: 'warning' })) return;
    reconfigureAuthenticator(request, signedOut);
  };
  const mfaLabel = user?.role !== 'ADMIN' ? ['Không áp dụng', 'neutral'] : self ? ['Đang bật', 'success'] : ['Bắt buộc khi đăng nhập', 'info'];
  const defaultBranch = user?.branchId ?? (!user ? branches[0]?.id : null);
  return <>
    <div className="page-head"><div><h1>{creating ? 'Thêm tài khoản' : user.fullName}</h1><p>{creating ? 'Tạo tài khoản nhân viên mới và gán chi nhánh.' : `Tài khoản ${user.username}${self ? ' · tài khoản của bạn' : ''}`}</p></div></div>
    <p role="status" data-account-status="">{status}</p>
    {creating ? null : <section className="panel mod-detail-card account-summary"><h2>Tóm tắt</h2><DetailList pairs={[
      ['Họ tên', user.fullName], ['Tên đăng nhập', user.username],
      ['Vai trò', <RoleBadge role={user.role} />], ['Trạng thái', <ActiveBadge active={user.isActive} />],
      ['Chi nhánh', branchName(user)], ['Ngày tạo', formatDate(user.createdAt)],
      ['Đăng nhập gần nhất', <span className="account-muted">Chưa ghi nhận</span>],
    ]} /></section>}
    <div className="mod-detail-grid account-detail-grid">
      <section className="panel mod-detail-card account-edit-card"><h2>{creating ? 'Thông tin tài khoản' : 'Chỉnh sửa thông tin'}</h2>
        <form className="account-form account-form-grid" ref={formRef} onSubmit={submit}>
          <label>Tên đăng nhập<input name="username" defaultValue={user?.username || ''} readOnly={!!user} required={!user} pattern="[a-zA-Z0-9_.-]{3,50}" /></label>
          <label>Họ tên<input name="fullName" defaultValue={user?.fullName || ''} maxLength={100} required /></label>
          <label>Vai trò<select name="role" defaultValue={user?.role || 'WAITER'}>{Object.entries(ROLES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label>Chi nhánh<select name="branchId" defaultValue={branches.some(b => b.id === defaultBranch) ? String(defaultBranch) : ''}><option value="">Toàn hệ thống (chỉ Admin)</option>{branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <label>{user ? 'Đặt lại mật khẩu (để trống nếu giữ nguyên)' : 'Mật khẩu'}<input name="password" type="password" autoComplete="new-password" minLength={10} required={!user} /></label>
          <label>Trạng thái<select name="isActive" defaultValue={user?.isActive === false ? 'false' : 'true'}><option value="true">Hoạt động</option><option value="false">Khóa đăng nhập</option></select></label>
          <p className="account-form-note">{user ? 'Lưu thay đổi sẽ thu hồi các phiên đăng nhập cũ của tài khoản này.' : 'Mật khẩu ít nhất 10 ký tự, có chữ và số.'}</p>
          <p role="status">{formStatus}</p>
          <div className="account-actions"><button className="btn secondary" type="button" data-account-cancel="" onClick={() => goTo(null)}>Hủy</button><button className="btn primary" type="submit" disabled={saving}>{user ? 'Lưu thay đổi' : 'Tạo tài khoản'}</button></div>
        </form>
      </section>
      {creating ? null : <section className="panel mod-detail-card account-security"><h2>Bảo mật</h2>
        <DetailList pairs={[['Xác thực Authenticator', <StatusBadge tone={mfaLabel[1]}>{mfaLabel[0]}</StatusBadge>]]} />
        <div className="account-security-actions">
          {self && user.role === 'ADMIN' ? <button type="button" className="btn secondary" data-account-mfa="" onClick={resetMfa}><Icon name="shield" />Đặt lại Authenticator</button> : null}
          <button type="button" className="btn secondary" data-account-password="" onClick={resetPassword}><Icon name="key" />{self ? 'Đổi mật khẩu' : 'Đặt lại mật khẩu'}</button>
          <button type="button" className="btn secondary account-danger" data-account-revoke="" disabled={revoking} onClick={() => revokeSessions({ request, user, userId, signedOut, setStatus, setBusy: setRevoking })}><Icon name="logout" />Thu hồi phiên đăng nhập</button>
        </div>
        <p className="account-muted">{self ? 'Đổi Authenticator cần mật khẩu và mã hiện tại.' : user.role === 'ADMIN' ? 'Chỉ chủ tài khoản tự đổi Authenticator (cần mã hiện tại).' : 'Nhân viên đăng nhập bằng mật khẩu, không dùng Authenticator.'}</p>
      </section>}
    </div>
  </>;
}

// detailId 'new' opens the create page, a user id opens that account's detail page, nothing lists all.
export function Accounts({ request, branches, userId, detailId: rawDetail, goTo, signedOut }) {
  const detailId = rawDetail == null || rawDetail === '' ? null : String(rawDetail);
  const [load, setLoad] = useState({ users: null, error: null, version: 0, note: '' });
  const [listStatus, setListStatus] = useState('');
  const fetchUsers = async (note = '') => {
    try { const users = await request('/api/users'); setLoad(current => ({ users, error: null, version: current.version + 1, note })); }
    catch (error) { setLoad(current => ({ ...current, users: null, error })); }
  };
  useEffect(() => { fetchUsers(); }, []);
  const retry = () => { setLoad(current => ({ ...current, error: null })); fetchUsers(); };
  const branchName = user => branches.find(b => b.id === user.branchId)?.name || 'Toàn hệ thống';
  const { users, error } = load;
  const body = error
    ? <div className="empty"><p>{`Không tải được danh sách tài khoản: ${error.message}`}</p><p><button className="btn secondary" type="button" id="accounts-retry" onClick={retry}>Thử lại</button></p></div>
    : !users ? <Loading text={detailId ? 'Đang tải tài khoản…' : 'Đang tải danh sách tài khoản…'} />
      : detailId ? <AccountDetail key={load.version} request={request} branches={branches} userId={userId} signedOut={signedOut} goTo={goTo} users={users} detailId={detailId} branchName={branchName} reload={fetchUsers} note={load.note} />
        : <AccountList users={users} branchName={branchName} open={goTo} revoke={(user, setBusy) => revokeSessions({ request, user, userId, signedOut, setStatus: setListStatus, setBusy })} />;
  if (detailId) return <><button type="button" className="mod-back" data-account-back="" onClick={() => goTo(null)}><Icon name="back" />Quay lại</button><div id="accounts-body">{body}</div></>;
  return <>
    <div className="page-head"><div><h1>Tài khoản nhân viên</h1><p>Phân quyền, gán chi nhánh và quản lý quyền đăng nhập.</p></div><div className="head-tools"><button className="btn primary" id="new-account" onClick={() => goTo('new')}><span className="btn-icon"><Icon name="plus" /></span>Thêm tài khoản</button></div></div>
    <p role="status">{listStatus}</p>
    <div id="accounts-body">{body}</div>
  </>;
}

export function AccountsPage({ engine }) {
  const { state } = engine;
  return <div id="accounts-root"><Accounts request={engine.api} branches={state.branches} userId={state.user.id} detailId={state.detailId}
    goTo={id => engine.goTo('users', { detailId: id })}
    signedOut={() => { engine.signOut(); engine.toast('Tài khoản đã thay đổi. Vui lòng đăng nhập lại.', 'info', 'Cần đăng nhập lại'); }} /></div>;
}

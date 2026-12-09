import {dataTable,metricCard,metricGrid,statusBadge} from '@dusko/ui/components/admin-components.js';
import {icon,rowMenu,searchField,paginateTable,detailList} from '@dusko/ui/components/module-kit.js';
import {reconfigureAuthenticator} from './mfa-login.js';
import {confirmDialog} from '@dusko/ui/components/confirm-dialog.js';
import { escapeHtml as e } from '@dusko/core/api.js';

export function passwordDialog(api, signedOut) {
  const dialog = document.createElement('dialog');
  dialog.className = 'account-dialog';
  dialog.innerHTML = `<form><h2>Đổi mật khẩu</h2><p>Sau khi đổi, bạn cần đăng nhập lại trên các thiết bị.</p><label>Mật khẩu hiện tại<input type="password" name="currentPassword" autocomplete="current-password" required></label><label>Mật khẩu mới<input type="password" name="newPassword" autocomplete="new-password" minlength="10" required></label><small>Ít nhất 10 ký tự, có chữ và số.</small><label>Nhập lại mật khẩu mới<input type="password" name="repeatPassword" autocomplete="new-password" required></label><p role="status"></p><div class="account-actions"><button class="btn secondary close" type="button">Đóng</button><button class="btn primary" type="submit">Đổi mật khẩu</button></div></form>`;
  document.body.append(dialog); dialog.showModal();
  dialog.addEventListener('close', () => dialog.remove());
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.querySelector('form').onsubmit = async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const status = dialog.querySelector('[role=status]');
    if (data.newPassword !== data.repeatPassword) { status.textContent = 'Hai mật khẩu mới chưa khớp.'; return; }
    const button = dialog.querySelector('[type=submit]'); button.disabled = true;
    try { await api('/api/auth/password', { method: 'POST', body: { currentPassword: data.currentPassword, newPassword: data.newPassword } }); dialog.close(); signedOut(); }
    catch (error) { status.textContent = error.message; }
    finally { button.disabled = false; }
  };
}

const ROLES = { ADMIN: 'Quản trị viên', MANAGER: 'Quản lý', CASHIER: 'Thu ngân', WAITER: 'Phục vụ', CHEF: 'Bếp' };
const ROLE_TONE = { ADMIN: 'danger', MANAGER: 'warning', CASHIER: 'info', WAITER: 'neutral', CHEF: 'neutral' };
const formatDate = value => { const d = value ? new Date(value) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' }) : '—'; };

// session: { userId, signedOut, detailId, goTo }. detailId 'new' opens the
// create page, a user id opens that account's detail page, nothing lists all.
export async function mountAccounts(root, api, branches, session = {}) {
  const open = id => session.goTo ? session.goTo(id) : mountAccounts(root, api, branches, { ...session, detailId: id });
  const detailId = session.detailId == null || session.detailId === '' ? null : String(session.detailId);
  // Render the shell and a loading state before awaiting, so the screen is never
  // blank. A failed request used to leave the page empty with no explanation.
  root.innerHTML = detailId
    ? `<button type="button" class="mod-back" data-account-back>${icon('back')}Quay lại</button><div id="accounts-body"><div class="empty"><p role="status">Đang tải tài khoản…</p></div></div>`
    : `<div class="page-head"><div><h1>Tài khoản nhân viên</h1><p>Phân quyền, gán chi nhánh và quản lý quyền đăng nhập.</p></div><div class="head-tools"><button class="btn primary" id="new-account"><span class="btn-icon">${icon('plus')}</span>Thêm tài khoản</button></div></div><p role="status"></p><div id="accounts-body"><div class="empty"><p role="status">Đang tải danh sách tài khoản…</p></div></div>`;
  root.querySelector('[data-account-back]')?.addEventListener('click', () => open(null));
  root.querySelector('#new-account')?.addEventListener('click', () => open('new'));
  let users;
  try { users = await api('/api/users'); }
  catch (error) {
    const body = root.querySelector('#accounts-body');
    if (body) body.innerHTML = `<div class="empty"><p>Không tải được danh sách tài khoản: ${e(error.message)}</p><p><button class="btn secondary" type="button" id="accounts-retry">Thử lại</button></p></div>`;
    root.querySelector('#accounts-retry')?.addEventListener('click', () => mountAccounts(root, api, branches, session));
    return;
  }
  if (!root.isConnected) return;
  const branchName = user => branches.find(b => b.id === user.branchId)?.name || 'Toàn hệ thống';
  if (detailId) return accountDetail(root, api, branches, session, users, detailId, { open, branchName });
  const activeCount = users.filter(user => user.isActive).length;
  root.querySelector('#accounts-body').innerHTML = metricGrid([
    metricCard({label:'Tổng tài khoản',value:users.length,description:'Tất cả vai trò',iconHtml:icon('users'),layout:'badge',tint:'teal'}),
    metricCard({label:'Đang hoạt động',value:activeCount,description:'Có thể đăng nhập',iconHtml:icon('userCheck'),layout:'badge',tint:'green'}),
    metricCard({label:'Đã khóa',value:users.length-activeCount,description:'Không thể đăng nhập',iconHtml:icon('ban'),layout:'badge',tint:'rose'}),
    metricCard({label:'Quản trị & quản lý',value:users.filter(user=>['ADMIN','MANAGER'].includes(user.role)).length,description:'Dùng trang quản lý',iconHtml:icon('shield'),layout:'badge',tint:'violet'}),
  ]) + `<div class="mod-filters">${searchField({id:'account-search',placeholder:'Tìm tên đăng nhập hoặc họ tên'})}<select id="account-role" aria-label="Lọc theo vai trò"><option value="">Tất cả vai trò</option>${Object.entries(ROLES).map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select><select id="account-active" aria-label="Lọc theo trạng thái"><option value="">Tất cả trạng thái</option><option value="true">Hoạt động</option><option value="false">Đã khóa</option></select><button type="button" class="mod-clear" id="account-clear" disabled>Xóa bộ lọc</button></div>` + dataTable({headers:['Tài khoản','Họ tên','Vai trò','Chi nhánh','Trạng thái',''],className:'mod-paged',tableClassName:'mod-compact',rowsHtml:users.map(user => `<tr data-search="${e(`${user.username} ${user.fullName}`.toLocaleLowerCase('vi'))}" data-role="${e(user.role)}" data-active="${user.isActive}"><td><button type="button" class="mod-code" data-edit="${user.id}">${e(user.username)}</button><span class="mod-mobile-only">${e(user.fullName)} · ${e(ROLES[user.role])} · ${e(branchName(user))}</span></td><td class="mod-desktop-only">${e(user.fullName)}</td><td class="mod-desktop-only">${statusBadge(ROLES[user.role]||user.role,{tone:ROLE_TONE[user.role]||'neutral'})}</td><td class="mod-desktop-only">${e(branchName(user))}</td><td>${statusBadge(user.isActive ? 'Hoạt động' : 'Đã khóa',{tone:user.isActive?'success':'neutral'})}</td><td class="mod-actions-cell">${rowMenu([{action:'account-view',label:'Xem chi tiết',icon:'eye',attrs:`data-edit="${user.id}"`},{action:'account-revoke',label:'Thu hồi phiên đăng nhập',icon:'logout',danger:true,attrs:`data-revoke="${user.id}"`}],{label:`Thao tác cho ${user.username}`})}</td></tr>`).join('')});
  const frame = root.querySelector('#accounts-body .ui-table-frame'); paginateTable(frame);
  const search = root.querySelector('#account-search'), roleFilter = root.querySelector('#account-role'), activeFilter = root.querySelector('#account-active'), clear = root.querySelector('#account-clear');
  const applyFilter = () => { const q = search.value.trim().toLocaleLowerCase('vi'); frame.querySelectorAll('tbody tr').forEach(tr => { tr.dataset.filtered = tr.dataset.search.includes(q) && (!roleFilter.value || tr.dataset.role === roleFilter.value) && (!activeFilter.value || tr.dataset.active === activeFilter.value) ? '' : '1'; }); frame.pager.refresh(); clear.disabled = !q && !roleFilter.value && !activeFilter.value; };
  search.oninput = applyFilter; roleFilter.onchange = applyFilter; activeFilter.onchange = applyFilter;
  clear.onclick = () => { search.value = ''; roleFilter.value = ''; activeFilter.value = ''; applyFilter(); };
  root.querySelectorAll('[data-edit]').forEach(button => { button.onclick = () => open(button.dataset.edit); });
  root.querySelectorAll('[data-revoke]').forEach(button => { button.onclick = () => revokeSessions(api, users.find(item => item.id === Number(button.dataset.revoke)), session, root.querySelector('[role=status]'), button); });
}

async function revokeSessions(api, user, session, status, button) {
  if (!user) return;
  if (!await confirmDialog({ title: 'Thu hồi phiên đăng nhập?', message: 'Tài khoản sẽ bị đăng xuất khỏi mọi thiết bị và phải đăng nhập lại.', details: [['Tài khoản', user.username], ['Họ tên', user.fullName], ['Vai trò', ROLES[user.role] || user.role]], confirmLabel: 'Thu hồi phiên', tone: 'warning' })) return;
  if (button) button.disabled = true;
  try { await api(`/api/users/${user.id}/revoke-sessions`, { method: 'POST' }); if (user.id === session.userId) { session.signedOut?.(); return; } if (status) status.textContent = 'Đã thu hồi phiên đăng nhập của tài khoản.'; }
  catch (error) { if (status) status.textContent = error.message; }
  finally { if (button) button.disabled = false; }
}

function accountDetail(root, api, branches, session, users, detailId, { open, branchName }) {
  const body = root.querySelector('#accounts-body');
  const creating = detailId === 'new';
  const user = creating ? null : users.find(item => String(item.id) === detailId);
  if (!creating && !user) { body.innerHTML = `<div class="empty"><p>Không tìm thấy tài khoản #${e(detailId)}.</p></div>`; return; }
  const self = user?.id === session.userId;
  const roleBadge = role => statusBadge(ROLES[role] || role, { tone: ROLE_TONE[role] || 'neutral' });
  const head = `<div class="page-head"><div><h1>${creating ? 'Thêm tài khoản' : e(user.fullName)}</h1><p>${creating ? 'Tạo tài khoản nhân viên mới và gán chi nhánh.' : `Tài khoản ${e(user.username)}${self ? ' · tài khoản của bạn' : ''}`}</p></div></div><p role="status" data-account-status></p>`;
  const summary = creating ? '' : `<section class="panel mod-detail-card account-summary"><h2>Tóm tắt</h2>${detailList([
    ['Họ tên', e(user.fullName)], ['Tên đăng nhập', e(user.username)],
    ['Vai trò', roleBadge(user.role)], ['Trạng thái', statusBadge(user.isActive ? 'Hoạt động' : 'Đã khóa', { tone: user.isActive ? 'success' : 'neutral' })],
    ['Chi nhánh', e(branchName(user))], ['Ngày tạo', e(formatDate(user.createdAt))],
    ['Đăng nhập gần nhất', '<span class="account-muted">Chưa ghi nhận</span>'],
  ])}</section>`;
  const form = `<section class="panel mod-detail-card account-edit-card"><h2>${creating ? 'Thông tin tài khoản' : 'Chỉnh sửa thông tin'}</h2><form class="account-form account-form-grid"><label>Tên đăng nhập<input name="username" value="${e(user?.username || '')}" ${user ? 'readonly' : 'required'} pattern="[a-zA-Z0-9_.-]{3,50}"></label><label>Họ tên<input name="fullName" value="${e(user?.fullName || '')}" maxlength="100" required></label><label>Vai trò<select name="role">${Object.entries(ROLES).map(([value, label]) => `<option value="${value}" ${value === (user?.role || 'WAITER') ? 'selected' : ''}>${label}</option>`).join('')}</select></label><label>Chi nhánh<select name="branchId"><option value="">Toàn hệ thống (chỉ Admin)</option>${branches.map(b => `<option value="${b.id}" ${b.id === (user?.branchId ?? (!user ? branches[0]?.id : null)) ? 'selected' : ''}>${e(b.name)}</option>`).join('')}</select></label><label>${user ? 'Đặt lại mật khẩu (để trống nếu giữ nguyên)' : 'Mật khẩu'}<input name="password" type="password" autocomplete="new-password" minlength="10" ${user ? '' : 'required'}></label><label>Trạng thái<select name="isActive"><option value="true">Hoạt động</option><option value="false" ${user?.isActive === false ? 'selected' : ''}>Khóa đăng nhập</option></select></label><p class="account-form-note">${user ? 'Lưu thay đổi sẽ thu hồi các phiên đăng nhập cũ của tài khoản này.' : 'Mật khẩu ít nhất 10 ký tự, có chữ và số.'}</p><p role="status"></p><div class="account-actions"><button class="btn secondary" type="button" data-account-cancel>Hủy</button><button class="btn primary" type="submit">${user ? 'Lưu thay đổi' : 'Tạo tài khoản'}</button></div></form></section>`;
  const mfaLabel = user?.role !== 'ADMIN' ? ['Không áp dụng', 'neutral'] : self ? ['Đang bật', 'success'] : ['Bắt buộc khi đăng nhập', 'info'];
  const security = creating ? '' : `<section class="panel mod-detail-card account-security"><h2>Bảo mật</h2>${detailList([['Xác thực Authenticator', statusBadge(mfaLabel[0], { tone: mfaLabel[1] })]])}<div class="account-security-actions">`
    + (self && user.role === 'ADMIN' ? `<button type="button" class="btn secondary" data-account-mfa>${icon('shield')}Đặt lại Authenticator</button>` : '')
    + `<button type="button" class="btn secondary" data-account-password>${icon('key')}${self ? 'Đổi mật khẩu' : 'Đặt lại mật khẩu'}</button>`
    + `<button type="button" class="btn secondary account-danger" data-account-revoke>${icon('logout')}Thu hồi phiên đăng nhập</button></div>`
    + `<p class="account-muted">${self ? 'Đổi Authenticator cần mật khẩu và mã hiện tại.' : user.role === 'ADMIN' ? 'Chỉ chủ tài khoản tự đổi Authenticator (cần mã hiện tại).' : 'Nhân viên đăng nhập bằng mật khẩu, không dùng Authenticator.'}</p></section>`;
  body.innerHTML = head + summary + `<div class="mod-detail-grid account-detail-grid">${form}${security}</div>`;
  const status = body.querySelector('[data-account-status]');
  const editForm = body.querySelector('form');
  body.querySelector('[data-account-cancel]').onclick = () => open(null);
  editForm.onsubmit = async event => {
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
      if (!changes.length) { editForm.querySelector('[role=status]').textContent = 'Chưa có thay đổi nào.'; return; }
      if (!await confirmDialog({ title: 'Lưu thay đổi tài khoản?', message: 'Tài khoản sẽ bị đăng xuất khỏi các thiết bị đang dùng.', details: [['Tài khoản', user.username], ...changes], confirmLabel: 'Lưu thay đổi', tone: data.isActive ? 'primary' : 'warning' })) return;
    }
    const button = editForm.querySelector('[type=submit]'); button.disabled = true;
    try {
      const saved = await api(`/api/users${user ? '/' + user.id : ''}`, { method: user ? 'PATCH' : 'POST', body: data });
      if (user?.id === session.userId) { session.signedOut?.(); return; }
      const nextId = user ? user.id : saved?.id;
      // A new account opens its own detail page; an edit re-renders in place.
      if (!user && session.goTo) { session.goTo(nextId ?? null); return; }
      await mountAccounts(root, api, branches, { ...session, detailId: nextId ?? null });
      const note = root.querySelector('[data-account-status]') || root.querySelector('[role=status]');
      if (note) note.textContent = user ? 'Đã lưu tài khoản.' : 'Đã tạo tài khoản.';
    }
    catch (error) { editForm.querySelector('[role=status]').textContent = error.message; }
    finally { button.disabled = false; }
  };
  if (creating) return;
  body.querySelector('[data-account-revoke]').onclick = event => revokeSessions(api, user, session, status, event.currentTarget);
  body.querySelector('[data-account-password]').onclick = () => {
    if (self) return passwordDialog(api, () => session.signedOut?.());
    const input = editForm.elements.password; input.focus(); input.scrollIntoView({ block: 'center', behavior: 'smooth' });
    editForm.querySelector('[role=status]').textContent = 'Nhập mật khẩu mới rồi bấm Lưu thay đổi.';
  };
  body.querySelector('[data-account-mfa]')?.addEventListener('click', async () => {
    if (!await confirmDialog({ title: 'Đặt lại Authenticator?', message: 'Bạn sẽ quét mã QR mới và cần đăng nhập lại bằng mã mới. Ứng dụng Authenticator cũ sẽ không dùng được nữa.', details: [['Tài khoản', user.username], ['Vai trò', ROLES[user.role]], ['Cần chuẩn bị', 'Mật khẩu và mã Authenticator hiện tại']], confirmLabel: 'Tiếp tục', tone: 'warning' })) return;
    reconfigureAuthenticator(api, () => session.signedOut?.());
  });
}

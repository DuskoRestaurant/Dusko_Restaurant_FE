import {dataTable,metricCard,metricGrid,statusBadge} from './ui/admin-components.js';
import {icon,rowMenu,searchField,paginateTable} from './ui/module-kit.js';
import {confirmDialog} from './confirm-dialog.js';
import { escapeHtml as e } from './api.js';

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

export async function mountAccounts(root, api, branches, session = {}) {
  const roles = { ADMIN: 'Quản trị viên', MANAGER: 'Quản lý', CASHIER: 'Thu ngân', WAITER: 'Phục vụ', CHEF: 'Bếp' };
  let selected;
  // Render the shell and a loading state before awaiting, so the screen is never
  // blank. A failed request used to leave the page empty with no explanation.
  root.innerHTML = `<div class="page-head"><div><h1>Tài khoản nhân viên</h1><p>Phân quyền, gán chi nhánh và quản lý quyền đăng nhập.</p></div><div class="head-tools"><button class="btn primary" id="new-account"><span class="btn-icon">${icon('plus')}</span>Thêm tài khoản</button></div></div><p role="status"></p><div id="accounts-body"><div class="empty"><p role="status">Đang tải danh sách tài khoản…</p></div></div><section id="account-editor" class="panel" hidden></section>`;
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
  const roleTone = { ADMIN: 'danger', MANAGER: 'warning', CASHIER: 'info', WAITER: 'neutral', CHEF: 'neutral' };
  const activeCount = users.filter(user => user.isActive).length;
  root.querySelector('#accounts-body').innerHTML = metricGrid([
    metricCard({label:'Tổng tài khoản',value:users.length,description:'Tất cả vai trò',iconHtml:icon('users'),layout:'badge',tint:'teal'}),
    metricCard({label:'Đang hoạt động',value:activeCount,description:'Có thể đăng nhập',iconHtml:icon('userCheck'),layout:'badge',tint:'green'}),
    metricCard({label:'Đã khóa',value:users.length-activeCount,description:'Không thể đăng nhập',iconHtml:icon('ban'),layout:'badge',tint:'rose'}),
    metricCard({label:'Quản trị & quản lý',value:users.filter(user=>['ADMIN','MANAGER'].includes(user.role)).length,description:'Dùng trang quản lý',iconHtml:icon('shield'),layout:'badge',tint:'violet'}),
  ]) + `<div class="mod-filters">${searchField({id:'account-search',placeholder:'Tìm tên đăng nhập hoặc họ tên'})}<select id="account-role" aria-label="Lọc theo vai trò"><option value="">Tất cả vai trò</option>${Object.entries(roles).map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select><select id="account-active" aria-label="Lọc theo trạng thái"><option value="">Tất cả trạng thái</option><option value="true">Hoạt động</option><option value="false">Đã khóa</option></select><button type="button" class="mod-clear" id="account-clear" disabled>Xóa bộ lọc</button></div>` + dataTable({headers:['Tài khoản','Họ tên','Vai trò','Chi nhánh','Trạng thái',''],className:'mod-paged',tableClassName:'mod-compact',rowsHtml:users.map(user => `<tr data-search="${e(`${user.username} ${user.fullName}`.toLocaleLowerCase('vi'))}" data-role="${e(user.role)}" data-active="${user.isActive}"><td><button type="button" class="mod-code" data-edit="${user.id}">${e(user.username)}</button><span class="mod-mobile-only">${e(user.fullName)} · ${e(roles[user.role])} · ${e(branchName(user))}</span></td><td class="mod-desktop-only">${e(user.fullName)}</td><td class="mod-desktop-only">${statusBadge(roles[user.role]||user.role,{tone:roleTone[user.role]||'neutral'})}</td><td class="mod-desktop-only">${e(branchName(user))}</td><td>${statusBadge(user.isActive ? 'Hoạt động' : 'Đã khóa',{tone:user.isActive?'success':'neutral'})}</td><td class="mod-actions-cell">${rowMenu([{action:'account-edit',label:'Chỉnh sửa',icon:'edit',attrs:`data-edit="${user.id}"`},{action:'account-revoke',label:'Thu hồi phiên đăng nhập',icon:'logout',danger:true,attrs:`data-revoke="${user.id}"`}],{label:`Thao tác cho ${user.username}`})}</td></tr>`).join('')});
  const frame = root.querySelector('#accounts-body .ui-table-frame'); paginateTable(frame);
  const search = root.querySelector('#account-search'), roleFilter = root.querySelector('#account-role'), activeFilter = root.querySelector('#account-active'), clear = root.querySelector('#account-clear');
  const applyFilter = () => { const q = search.value.trim().toLocaleLowerCase('vi'); frame.querySelectorAll('tbody tr').forEach(tr => { tr.dataset.filtered = tr.dataset.search.includes(q) && (!roleFilter.value || tr.dataset.role === roleFilter.value) && (!activeFilter.value || tr.dataset.active === activeFilter.value) ? '' : '1'; }); frame.pager.refresh(); clear.disabled = !q && !roleFilter.value && !activeFilter.value; };
  search.oninput = applyFilter; roleFilter.onchange = applyFilter; activeFilter.onchange = applyFilter;
  clear.onclick = () => { search.value = ''; roleFilter.value = ''; activeFilter.value = ''; applyFilter(); };
  const editor = root.querySelector('#account-editor');
  function edit(user) {
    selected = user; editor.hidden = false;
    editor.innerHTML = `<h2>${user ? 'Chỉnh sửa tài khoản' : 'Tạo tài khoản'}</h2><form class="account-form"><label>Tên đăng nhập<input name="username" value="${e(user?.username || '')}" ${user ? 'readonly' : 'required'} pattern="[a-zA-Z0-9_.-]{3,50}"></label><label>Họ tên<input name="fullName" value="${e(user?.fullName || '')}" maxlength="100" required></label><label>Vai trò<select name="role">${Object.entries(roles).map(([value, label]) => `<option value="${value}" ${value === (user?.role || 'WAITER') ? 'selected' : ''}>${label}</option>`).join('')}</select></label><label>Chi nhánh<select name="branchId"><option value="">Toàn hệ thống (chỉ Admin)</option>${branches.map(b => `<option value="${b.id}" ${b.id === (user?.branchId ?? (!user ? branches[0]?.id : null)) ? 'selected' : ''}>${e(b.name)}</option>`).join('')}</select></label><label>${user ? 'Đặt lại mật khẩu (để trống nếu giữ nguyên)' : 'Mật khẩu'}<input name="password" type="password" autocomplete="new-password" minlength="10" ${user ? '' : 'required'}></label><label>Trạng thái<select name="isActive"><option value="true">Hoạt động</option><option value="false" ${user?.isActive === false ? 'selected' : ''}>Khóa đăng nhập</option></select></label><p>Thay đổi tài khoản sẽ thu hồi các phiên đăng nhập cũ.</p><p role="status"></p><div class="account-actions"><button class="btn primary" type="submit">Lưu tài khoản</button><button class="btn secondary" type="button" id="cancel-account">Đóng</button></div></form>`;
    editor.querySelector('#cancel-account').onclick = () => { editor.hidden = true; };
    editor.querySelector('form').onsubmit = async event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(event.currentTarget));
      data.isActive = data.isActive === 'true'; data.branchId = data.branchId ? Number(data.branchId) : null;
      if (selected && !data.password) delete data.password;
      const button = editor.querySelector('[type=submit]'); button.disabled = true;
      try { await api(`/api/users${selected ? '/' + selected.id : ''}`, { method: selected ? 'PATCH' : 'POST', body: data }); if(selected?.id === session.userId) { session.signedOut?.(); return; } await mountAccounts(root, api, branches, session); root.querySelector('[role=status]').textContent = 'Đã lưu tài khoản.'; }
      catch (error) { editor.querySelector('[role=status]').textContent = error.message; }
      finally { button.disabled = false; }
    };
    editor.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
  root.querySelector('#new-account').onclick = () => edit();
  root.querySelectorAll('[data-edit]').forEach(button => { button.onclick = () => edit(users.find(user => user.id === Number(button.dataset.edit))); });
  root.querySelectorAll('[data-revoke]').forEach(button => { button.onclick = async () => {
    const user = users.find(item => item.id === Number(button.dataset.revoke));
    if (!await confirmDialog({ title: 'Thu hồi phiên đăng nhập?', message: 'Tài khoản sẽ bị đăng xuất khỏi mọi thiết bị và phải đăng nhập lại.', details: [['Tài khoản', user?.username || ''], ['Họ tên', user?.fullName || ''], ['Vai trò', roles[user?.role] || user?.role || '']], confirmLabel: 'Thu hồi phiên', tone: 'warning' })) return;
    button.disabled = true;
    try { await api(`/api/users/${button.dataset.revoke}/revoke-sessions`, { method: 'POST' }); if(Number(button.dataset.revoke) === session.userId) { session.signedOut?.(); return; } root.querySelector('[role=status]').textContent = 'Đã thu hồi phiên đăng nhập của tài khoản.'; }
    catch (error) { root.querySelector('[role=status]').textContent = error.message; }
    finally { button.disabled = false; }
  }; });
}

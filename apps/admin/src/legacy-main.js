import '@dusko/features/service/operational-notices.css';
import {forecastCanPlan,forecastQualityNotice,forecastNextStepMarkup} from './forecast-quality.js';
import {mountForecastTraining} from './forecast-training.js';
import {readDispatchStatus} from '@dusko/features/kitchen/kitchen-dispatch.js';
import {metricCard,metricGrid,dataTable,statusBadge} from '@dusko/ui/components/admin-components.js';
import {bindCatalog} from './catalog-manager.js';
import './catalog-manager.css';
import {businessExcelDate} from '@dusko/core/business-time.js';
import {forecastEvidenceMarkup,ruleEvidenceMarkup} from './ai-explanations.js';
import {effectiveRoles,hasRole,canAdminister} from '@dusko/core/permissions.js';
import {mountReceiptManager} from '@dusko/features/receipt/receipt-manager.js';
import '@dusko/ui/styles/tokens.css';
import {authenticatorLogin,reconfigureAuthenticator,clearTrustedDevice} from '@dusko/features/auth/mfa-login.js';
import {forecastSummary,showAiActionResult,ingredientPlanMarkup} from './ai-workflow.js';
import {openReceipt} from '@dusko/features/receipt/receipt.js';
import { showVnpayPayment } from '@dusko/features/service/vnpay-payment.js';
import { mountAccounts, passwordDialog } from '@dusko/features/auth/accounts.js';
import '@dusko/features/auth/accounts.css';
import { mountComboApproval } from './combo-approval.js';
import { createCustomerAdmin } from './customer-admin.js';
import { canAccessManagement as canAccessManagementFn } from '@dusko/core/management-access.js';
import { mountBackupAdmin, readBackupMonitor, clearBackupMonitor } from './backup-admin.js';
import { watchChanges } from '@dusko/core/live-updates.js';
import { sharedToast } from '@dusko/ui/components/toast.js';
import { mountFpPipeline } from './fp-pipeline.js';
import { mountLogin, staffUrl } from '@dusko/features/auth/app-entry.js';
import './style.css';
import './offline.css';
import './management.css';
import './management-workflows.css';
import { request, uploadProductImage, ApiError, money, number, dateTime, tomorrow, escapeHtml as e } from '@dusko/core/api.js';
import { readQueue, saveQueue, pendingFor, applySyncResults } from './offline.js';
import { locationsHtml, bindLocations, catalogHtml, numberField, recipeEntries } from './management.js';
import { productPhoto } from '@dusko/features/service/product-photo.js';
import { API_BASE } from '@dusko/core/api.js';
import { createServiceWorkspace } from '@dusko/features/service/service-workspace.js';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { showQrPreview } from '@dusko/features/service/qr-preview.js';
import '@dusko/ui/styles/font.css';
import './forecast.css';
import { kitchenControls, renderKitchenPanel, kitchenAgeText } from '@dusko/features/kitchen/kitchen-view.js';
import { mountKitchenPolicy, readKitchenSchedule } from '@dusko/features/kitchen/kitchen-scheduling.js';
import { navIcon } from '@dusko/ui/components/ui-icons.js';
import { createReadCache } from '@dusko/core/read-cache.js';
import { actionIcon, icon, enhanceTables, bindModuleMenus, rowMenu, searchField } from '@dusko/ui/components/module-kit.js';
import '@dusko/ui/styles/foundation.css';
import './backup-status.css';
import '@dusko/ui/components/admin-components.css';
import '@dusko/ui/components/module-polish.css';

// Vanilla app, started once by the React entry (main.jsx) until it is rewritten in React.
let booted = false;
export function bootLegacy() {
if (booted) return;
booted = true;
const app = document.querySelector('#app');
bindModuleMenus();
let serviceWorkspace;
const catalogViews=new Map();
const catalogView=()=>{const key=state.user?.id+':'+state.branch;if(!catalogViews.has(key))catalogViews.set(key,{});return catalogViews.get(key);};
function readSessionUser() { try { return JSON.parse(sessionStorage.getItem('dusko_user') || 'null'); } catch { sessionStorage.removeItem('dusko_user'); return null; } }
document.addEventListener('error', event => {
  const image = event.target;
  if (image instanceof HTMLImageElement && image.classList.contains('product-photo')) {
    const placeholder = document.createElement('div');
    placeholder.className = `${image.className} no-photo`;
    placeholder.textContent = 'Ảnh không tải được';
    image.replaceWith(placeholder);
  }
}, true);
const state = { page: new URLSearchParams(location.search).get('page') || 'overview', backupId: new URLSearchParams(location.search).get('backup') || null, detailId: new URLSearchParams(location.search).get('id') || null, pageLoadSeq: 0, branch: Number(localStorage.getItem('dusko_branch') || 1), token: sessionStorage.getItem('dusko_token') || '', user: readSessionUser(), branches: [], data: {}, cart: [], tableId: '', date: tomorrow(), status: '', loading: false, kitchenStatus:'ALL', kitchenStation:'ALL', kitchenLastUpdated:null, kitchenError:null, ordersTab:'tables' };
const nav = [ ['overview','Tổng quan','◫'], ['orders','Phục vụ & thu ngân','▤'], ['receipts','Hóa đơn','▤'], ['kitchen','Màn hình bếp','◈'], ['inventory','Kho hiện tại','▦'], ['forecast','Dự báo AI','✧'], ['combos','Duyệt combo','◇'], ['pipeline','Luồng FP-Growth','◇'], ['analytics','Phân tích món','◉'], ['locations','Chi nhánh & bàn','▥'], ['catalog','Thực đơn','◧'], ['users','Tài khoản','◉'], ['customers','Khách hàng','◎'], ['tiers','Hạng thành viên','◆'], ['promotions','Khuyến mãi','%'], ['backups','Sao lưu dữ liệu','▦'] ];
const pages = { ADMIN: nav.map(x=>x[0]), MANAGER: ['overview','orders','receipts','kitchen','inventory','forecast','pipeline','analytics','locations','catalog','customers'] };
// Split lock (user decision 2026-10-25): management is ADMIN/MANAGER only.
// CASHIER/WAITER/CHEF work in staff-app; BE operational APIs stay open to
// them (staff-app needs them), so this is a frontend-app lock, not an API lock.
// Effective roles include UserRole extras from /api/auth/profile when present.
const canAccessManagement = () => canAccessManagementFn(state.user);
const allowedPages = () => [...new Set(effectiveRoles(state.user).flatMap(role=>pages[role]||[]))];
const defaultPage = () => allowedPages()[0] || 'overview';
const statusLabel = { AWAITING_CONFIRMATION:'Chờ nhân viên xác nhận', PENDING:'Chờ thanh toán', PAID:'Đã thanh toán', CANCELLED:'Đã hủy', SCHEDULED:'Chờ nấu', COOKING:'Đang nấu', COMPLETED:'Hoàn thành' };
const badge = s => statusBadge(statusLabel[s]||s,{tone:['PAID','COMPLETED','GOOD'].includes(s)?'success':['PENDING','SCHEDULED','WARNING'].includes(s)?'warning':['CANCELLED','FAILED'].includes(s)?'danger':s==='COOKING'?'info':'neutral',className:`badge ${String(s).toLowerCase()}`});
const originBadge = order => order.dataOrigin==='SYNTHETIC'?'<span class="data-origin">Dữ liệu mô phỏng đồ án</span>':'';
const empty = (title, detail) => `<div class="empty"><strong>${title}</strong><p>${detail}</p></div>`;
const row = (cells) => `<tr>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
// paged: client-side footer (rows per page, total, pagination); compact: two-line rows on phones.
const table = (headers, rows, {paged=false,compact=false}={}) => dataTable({headers,rowsHtml:rows.join(''),scrollClassName:'table-scroll',className:paged?'mod-paged':'',tableClassName:compact?'mod-compact':''});
const field = (label, html) => `<label class="field"><span>${label}</span>${html}</label>`;
// Header and toolbar buttons get an icon chosen from their action (refresh, add, export…).
const btn = (label, action, kind='primary', extra='') => { const name=['primary','secondary'].includes(kind)?actionIcon(action):''; return `<button class="btn ${kind}" data-action="${action}" ${extra}>${name?`<span class="btn-icon">${icon(name)}</span>`:''}${label}</button>`; };
const access = roles => !roles || !!state.user && hasRole(state.user,roles);

function showDataNotice(text = 'Cập nhật để xem thay đổi.', tone = 'info', heading = 'Có dữ liệu mới') {
  if (!state.token || !document.querySelector('#page')) return;
  let notice = document.querySelector('#data-refresh-notice');
  if (!notice) {
    notice = document.createElement('div'); notice.id = 'data-refresh-notice'; notice.setAttribute('role', 'status');
    document.querySelector('#page').before(notice);
  }
  notice.className = `data-refresh-notice ui-alert ui-alert--${tone}`;
  notice.innerHTML = `<div><strong class="ui-alert__title">${e(heading)}</strong><p class="ui-alert__message">${e(text)}</p></div><button class="btn secondary" data-action="reload">Cập nhật dữ liệu</button>`;
}
const reads = createReadCache({
  onRefresh: () => showDataNotice(),
  onError: error => { if (error.status === 401) signOut(); else if (error.status === 403) { invalidateReads(); loadPage(); } else showDataNotice('Nhấn cập nhật để thử lại.', 'danger', 'Chưa cập nhật được dữ liệu'); },
});
const pipelineViews = new Map();
const startupReads = new Map();
let stopLive, closeVnpayPayment, startSeq = 0;
function invalidateReads() { startupReads.clear(); reads.clear(); }
// Live events: money and service data (orders, overview, kitchen, tables) is dropped and refetched;
// slower-moving reads stay usable and refresh in the background behind the data notice.
const LIVE_VOLATILE=/workspace\?module=(?:overview|orders)&|\/orders\?|\/kds\/|\/tables(?:\?|$)|\/combos\//;
function expireLiveReads() { startupReads.clear(); reads.clear(key => LIVE_VOLATILE.test(key)); reads.expire(key => !LIVE_VOLATILE.test(key)); }
async function api(path, options = {}) {
  const token = state.token, method = (options.method || 'GET').toUpperCase();
  const execute = () => request(path, { ...options, token });
  if (method !== 'GET') {
    invalidateReads();
    try { return await execute(); } finally { invalidateReads(); }
  }
  const key = `${token}:${path}`;
  if (!options.signal && options.cache !== 'no-store' && startupReads.has(key)) {
    const value = startupReads.get(key); startupReads.delete(key);
    if (!path.startsWith('/api/users')) reads.prime(key, value);
    return value;
  }
  // Session/live endpoints and account administration always check the server.
  if (!/^\/api\/(workspace\?|catalog\/|analytics\/|inventory\/|orders\?|kds\/batches\?|fp-pipeline\?|combos\/approval\?)/.test(path) || options.signal || options.cache === 'no-store') return execute();
  const volatile = /workspace\?module=(?:overview|orders|inventory|locations)&|\/orders\?|\/kds\/|\/inventory\/|\/combos\/|\/tables(?:\?|$)/.test(path);
  return reads.read(`${token}:${path}`, execute, volatile ? { ttl: 3000, maxAge: 15000 } : undefined);
}
const toasts = sharedToast();
/**
 * Open a modal as a native <dialog>.
 *
 * The console's three form modals used to be a positioned <div> with
 * role="dialog" aria-modal="true", which promised inertness the markup never
 * delivered: Tab walked straight out into the page behind, focus was not
 * restored on close, and Escape was hand-rolled (and missing entirely on the
 * recipe dialog). showModal() provides the focus trap, Escape handling and focus
 * restoration natively, matching the seven dialogs that already use it.
 */
function openModal(html, { className = '', label } = {}) {
  document.querySelector('.modal-wrap')?.close();
  const dialog = document.createElement('dialog');
  dialog.className = `modal-wrap${className ? ` ${className}` : ''}`;
  if (label) dialog.setAttribute('aria-label', label);
  dialog.innerHTML = html;
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
  return dialog;
}
function closeModal(dialog) { if (dialog?.open) dialog.close(); }
// Clicking the dimmed area dismisses, matching the previous overlay behaviour.
document.addEventListener('click', event => {
  const dialog = event.target?.closest?.('dialog.modal-wrap');
  if (dialog && event.target === dialog) dialog.close();
});
// Action feedback routes through the shared toast so it is announced by a live
// region like every other notice. It previously built a bare `.toast` div with
// no role, which screen readers silently ignored.
// kind: false = success, true = error, or 'warning' / 'info'. Every toast has a
// bold title; when the caller gives none the shared component derives it from
// the type, so the text passed here always becomes the message body.
function toast(message, kind=false, title='') {
  const type = kind===true ? 'error' : kind===false ? 'success' : kind;
  toasts.show({type, title, message});
}
// Real-time notices for the console. Scoped events say exactly what changed,
// so the console can point the manager at the right screen.
function notifyLiveEvent(message) {
  const name = message.tableName ? String(message.tableName) : '';
  if (message.action === 'service.request') {
    const title = name ? `${name}: khách cần nhân viên hỗ trợ` : 'Khách cần nhân viên hỗ trợ', body = message.kind === 'BILL' ? 'Khách yêu cầu thanh toán tại bàn.' : 'Nhân viên hãy đến bàn hỗ trợ ngay.';
    toasts.warning(title, body); rememberNotice(title, body);
    return;
  }
  if (message.action === 'order.created' && ['orders', 'kitchen'].includes(state.page)) {
    toasts.info('Có yêu cầu gọi món mới', name ? `Khách tại ${name} vừa gửi yêu cầu.` : 'Khách vừa gửi yêu cầu gọi món.');
  }
  if (message.action === 'order.created') rememberNotice('Có yêu cầu gọi món mới', name ? `Khách tại ${name} vừa gửi yêu cầu.` : 'Khách vừa gửi yêu cầu gọi món.');
}
let busyControls=[];
function busy(value) {
  state.loading=value;
  if(value){
    const active=document.activeElement;
    busyControls=[...document.querySelectorAll('button[data-action]')].map(button=>({button,disabled:button.disabled,label:button.innerHTML,active:button===active}));
    busyControls.forEach(({button,active})=>{button.disabled=true;if(active){button.textContent='Đang xử lý…';button.setAttribute('aria-busy','true');}});
  }else{busyControls.forEach(({button,disabled,label,active})=>{button.disabled=disabled;if(active){button.innerHTML=label;button.removeAttribute('aria-busy');}});busyControls=[];}
}
async function perform(work, success) { try { busy(true); const result=await work(); if(success) toast(success); return result; } catch(err) { toast(err.message, true); return null; } finally { busy(false); } }

function navigationMarkup(){
  const groups=[[null,['overview']],['Vận hành',['orders','receipts','kitchen','locations','catalog']],['Kho',['inventory']],['Khách hàng & ưu đãi',['customers','tiers','promotions','combos']],['Phân tích',['forecast','analytics','pipeline']],['Hệ thống',['users','backups']]];
  // Flat groups with a small section label; every page stays one click away.
  // Overview is a single page, so it sits on top without a label repeating its name.
  return groups.map(([label,keys])=>{
    const items=nav.filter(([key])=>keys.includes(key)&&allowedPages().includes(key));if(!items.length)return '';
    return `<div class="nav-group" ${label?`role="group" aria-label="${label}"`:''}>${label?`<p class="nav-group-label">${label}</p>`:''}<div>${items.map(([key,title])=>`<button class="nav-item ${state.page===key?'active':''}" data-page="${key}" ${state.page===key?'aria-current="page"':''}><span class="nav-icon">${navIcon(key)}</span>${title}</button>`).join('')}</div></div>`;
  }).join('');
}
const ROLE_LABELS={ADMIN:'Quản trị viên',MANAGER:'Quản lý',CASHIER:'Thu ngân',WAITER:'Phục vụ',CHEF:'Bếp'};
// First and last word, e.g. "Nguyễn Văn Tòng" -> "NT".
const initials=name=>{const parts=String(name||'').trim().split(/\s+/).filter(Boolean);return ((parts[0]?.[0]||'K')+(parts.length>1?parts.at(-1)[0]:'')).toUpperCase();};
// Recent live notices for the header bell; the newest first, kept in memory only.
const recentNotices=[];
function rememberNotice(title,message){
  recentNotices.unshift({title,message,at:new Date()});recentNotices.length=Math.min(recentNotices.length,8);
  const bell=document.querySelector('[data-notice-bell]');if(bell){bell.dataset.unread='true';renderNoticeList();}
}
function renderNoticeList(){
  const list=document.querySelector('[data-notice-list]');if(!list)return;
  list.innerHTML=recentNotices.length?recentNotices.map(item=>`<li><strong>${e(item.title)}</strong>${item.message?`<span>${e(item.message)}</span>`:''}<small>${e(item.at.toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}))}</small></li>`).join(''):'<li class="app-notice-empty">Chưa có thông báo mới</li>';
}
function shell() {
  if(!state.token||!state.user){showEntry();return;}
  if(!canAccessManagement()){
    serviceWorkspace?.destroy(); serviceWorkspace=null;
    app.innerHTML = `<main class="entry-page"><section class="entry-form-panel"><div class="entry-form-box"><h2>Tài khoản vận hành</h2><p>Xin chào ${e(state.user.fullName)} (${e(state.user.role)}). Trang quản lý chỉ dành cho Quản trị viên và Quản lý. Vui lòng làm việc trên App nhân viên.</p><p><a class="btn" href="${e(staffUrl)}">Mở App nhân viên →</a></p><p><button class="btn secondary" data-action="logout">Đăng xuất</button></p></div></section></main>`;
    return;
  }
  serviceWorkspace?.destroy(); serviceWorkspace=null;
  if(!allowedPages().includes(state.page)) state.page=defaultPage();
  const branchSelect=id=>canAdminister(state.user) ? `<select ${id?'id="branch" ':''}data-branch-select aria-label="Chi nhánh">${state.branches.map(b=>`<option value="${b.id}" ${b.id===state.branch?'selected':''}>${e(b.name)}</option>`).join('')}</select>` : `<span>${e(state.user?.branchName || state.branches.find(b=>b.id===state.branch)?.name || 'Chi nhánh')}</span>`;
  app.innerHTML = `<div class="layout app-shell ${state.page==='orders'?'service-layout':''} ${state.user?'':'auth-layout'}"><header class="app-header"><button type="button" class="mobile-nav-toggle" data-navigation-toggle aria-expanded="false" aria-controls="management-sidebar" aria-label="Mở menu">${navIcon('menu')}</button><div class="brand"><span class="brand-logo"><img class="dusko-logo" src="/dusko-logo-v1.png" alt=""></span><div><strong>DUSKO</strong><small>Quản lý nhà hàng</small></div></div><div class="top-actions app-header-actions"><label class="branch-picker"><span class="ui-sr-only">Chi nhánh</span>${branchSelect(true)}</label><span class="date-pill">${new Intl.DateTimeFormat('vi-VN',{dateStyle:'medium'}).format(new Date())}</span><details class="app-notices"><summary class="app-icon-button" data-notice-bell aria-label="Thông báo">${navIcon('bell')}</summary><div class="app-popover"><strong>Thông báo</strong><ul data-notice-list></ul></div></details></div></header><div class="app-body"><aside class="sidebar" id="management-sidebar" data-nav-open="false"><label class="branch-picker sidebar-branch"><span>Chi nhánh</span>${branchSelect(false)}</label><nav id="management-navigation" aria-label="Điều hướng quản lý">${navigationMarkup()}<div class="nav-group"><div><a class="nav-item staff-entry-link" href="${e(staffUrl)}"><span class="nav-icon">${navIcon('staff')}</span>App nhân viên ↗</a></div></div></nav><button type="button" class="nav-item nav-logout" data-action="logout"><span class="nav-icon">${navIcon('logout')}</span>Đăng xuất</button></aside><div class="nav-scrim" data-nav-scrim hidden></div><main class="main"><div class="content"><div id="page"></div><footer class="app-footer">© ${new Date().getFullYear()} Dusko Restaurant</footer></div></main></div></div>`;
  renderNoticeList();
  app.querySelector('[data-notice-bell]')?.addEventListener('click',event=>{delete event.currentTarget.dataset.unread;});
  document.querySelectorAll('[data-branch-select]').forEach(select=>select.addEventListener('change', ev=>{ state.branch=Number(ev.target.value); state.cart=[]; state.tableId=''; localStorage.setItem('dusko_branch',state.branch); document.querySelectorAll('[data-branch-select]').forEach(other=>{other.value=ev.target.value;}); loadPage(); }));
  document.querySelectorAll('.sidebar [data-page]').forEach(el=>{el.addEventListener('click',()=>{goTo(el.dataset.page);});['pointerenter','focus','touchstart'].forEach(type=>el.addEventListener(type,()=>prefetchPage(el.dataset.page),{passive:true}));});
  const navigationToggle = app.querySelector("[data-navigation-toggle]");
  if (navigationToggle) navigationToggle.onclick = () => setNavigation(navigationToggle.getAttribute("aria-expanded") !== "true");
  app.querySelector('[data-nav-scrim]')?.addEventListener('click',()=>setNavigation(false,{returnFocus:true}));
  loginPanel();
}
// Client-side navigation: keep the shell mounted, update the active item,
// push the URL (back/forward work) and scroll only the content to the top.
// Detail views of other modules use &id= (customers, promotions…).
function pageUrl(page=state.page,backupId=state.backupId,detailId=state.detailId){const params=new URLSearchParams(location.search);params.set('page',page);if(page==='backups'&&backupId)params.set('backup',backupId);else params.delete('backup');if(page!=='backups'&&detailId)params.set('id',detailId);else params.delete('id');return '?'+params.toString()+location.hash;}
function syncShell(){
  const layout=app.querySelector('.app-shell');if(!layout)return false;
  layout.classList.toggle('service-layout',state.page==='orders');
  layout.querySelectorAll('.sidebar [data-page]').forEach(item=>{const active=item.dataset.page===state.page;item.classList.toggle('active',active);if(active)item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');});
  setNavigation(false);
  return true;
}
// Phone drawer: the scrim, Escape and a tap outside close it; focus returns to the menu button.
function setNavigation(open,{returnFocus=false}={}){
  const toggle=document.querySelector('[data-navigation-toggle]'),sidebar=document.querySelector('.app-shell .sidebar'),scrim=document.querySelector('[data-nav-scrim]');
  if(!toggle||!sidebar)return;
  const wasOpen=toggle.getAttribute('aria-expanded')==='true';
  toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Đóng menu':'Mở menu');
  sidebar.dataset.navOpen=String(open);if(scrim)scrim.hidden=!open;
  if(open&&!wasOpen)(sidebar.querySelector('.nav-item.active')||sidebar.querySelector('.nav-item'))?.focus({preventScroll:true});
  if(!open&&wasOpen&&returnFocus)toggle.focus();
}
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&document.querySelector('[data-navigation-toggle][aria-expanded="true"]'))setNavigation(false,{returnFocus:true});});
function goTo(page,{push=true,backupId=null,detailId=null}={}){
  if(!state.user||!allowedPages().includes(page))page=defaultPage();
  if(page===state.page&&page==='backups'&&serviceWorkspace?.showDetail){state.backupId=backupId;if(push)history.pushState({page,backupId},'',pageUrl());serviceWorkspace.showDetail(backupId);window.scrollTo({top:0});return Promise.resolve();}
  state.page=page;state.backupId=page==='backups'?backupId:null;state.detailId=page==='backups'?null:(detailId==null?null:String(detailId));
  if(push)history.pushState({page,backupId:state.backupId,detailId:state.detailId},'',pageUrl());
  if(!syncShell())shell();
  window.scrollTo({top:0});
  return loadPage();
}
window.addEventListener('popstate',()=>{if(!state.user||!state.token)return;const params=new URLSearchParams(location.search);goTo(params.get('page')||defaultPage(),{push:false,backupId:params.get('backup'),detailId:params.get('id')});});
// Warm the read cache while the pointer rests on a sidebar item, so the click
// usually finds its data already on the way (saves about one round trip).
const prefetched=new Map();
function prefetchPage(page){
  if(!state.token||!allowedPages().includes(page)||page===state.page)return;
  const key=state.token+':'+state.branch+':'+page,last=prefetched.get(key);if(last&&Date.now()-last<10000)return;prefetched.set(key,Date.now());
  const path=['overview','orders','inventory','locations','catalog'].includes(page)?`/api/workspace?module=${page}&branchId=${state.branch}${page==='inventory'?`&targetDate=${state.date}`:''}`:page==='analytics'?'/api/analytics/recipe-cost':page==='forecast'?'/api/catalog/products':page==='combos'?`/api/combos/approval?branchId=${state.branch}`:page==='pipeline'?`/api/fp-pipeline/datasets?branchId=${state.branch}`:null;
  if(path)api(path).catch(()=>{});
  if(page==='backups')prefetchBackups();
}
// The backup inventory is not cached by the read cache (it is polled); keep the
// last response for one minute so revisiting renders at once, then refresh.
let backupSnapshot=null;
function prefetchBackups(){const token=state.token;if(backupSnapshot?.token===token&&backupSnapshot.pending)return backupSnapshot.pending;const pending=api('/api/admin/backups',{cache:'no-store'}).then(data=>{if(token===state.token)backupSnapshot={token,data,at:Date.now()};return data;}).catch(()=>{if(backupSnapshot?.pending===pending)backupSnapshot={...backupSnapshot,pending:null};return null;});backupSnapshot={...(backupSnapshot?.token===token?backupSnapshot:{}),token,pending};return pending;}
function title(kicker, heading, text, tools='') { return `<div class="page-head"><div><h1>${heading}</h1>${text?`<p>${text}</p>`:''}</div><div class="head-tools">${tools}</div></div>`; }
function render(html) { const page=document.querySelector('#page'); page.innerHTML=html; enhanceTables(page); }
async function loadPage() {
  if(state.page==='catalog'&&document.querySelector('#menu-admin'))catalogView().scrollY=window.scrollY;
  const loadSeq=++state.pageLoadSeq,perfStart=performance.now();
  serviceWorkspace?.destroy(); serviceWorkspace=null;
  if(!state.token || !state.user) { showEntry(); return; }
  if(!canAccessManagement()) { shell(); return; }
  if(!allowedPages().includes(state.page)) { state.page=defaultPage(); shell(); }
  const requestedPage=state.page, requestedBranch=state.branch, requestedToken=state.token;
  const stillCurrent=()=>loadSeq===state.pageLoadSeq&&requestedPage===state.page&&requestedBranch===state.branch&&requestedToken===state.token;
  document.querySelector('#data-refresh-notice')?.remove();
  render('<div class="loading">Đang tải dữ liệu…</div>');
  try {
    if(['overview','orders','inventory','locations','catalog'].includes(requestedPage)) {
      const path=`/api/workspace?module=${requestedPage}&branchId=${requestedBranch}${requestedPage==='inventory'?`&targetDate=${state.date}`:''}`;
      const data=await workspaceRead(path,requestedPage,requestedBranch);
      if(!stillCurrent())return;
      state.data=data;
      if(requestedPage==='locations')state.branches=data.branches;
      ({overview,orders:ordersPage,inventory,locations,catalog})[requestedPage]();
    }
    if(requestedPage==='receipts') { serviceWorkspace=mountReceiptManager({root:document.querySelector('#page'),request:api,branchId:requestedBranch}); }
    if(requestedPage==='kitchen') {
      const batches = await api(`/api/kds/batches?branchId=${requestedBranch}`, {cache:'no-store'});
      if (!stillCurrent()) return;
      state.data.batches = batches;
      state.data.kitchenSchedule = null;
      state.kitchenError=null;state.kitchenLastUpdated=null;
      kitchen();
      void refreshKitchen(false, batches);
    }

    if(requestedPage==='forecast') { const products=await api('/api/catalog/products'); if(!stillCurrent())return; state.data.forecastProducts=products; state.data.forecast=undefined; state.forecastResultDate=null; state.aiAnalysis={}; forecast(); }
    if(requestedPage==='backups') { const inFlight=backupSnapshot?.token===requestedToken&&backupSnapshot.pending&&!backupSnapshot.data?await backupSnapshot.pending:null; if(!stillCurrent())return; const fresh=inFlight||(backupSnapshot?.token===requestedToken&&backupSnapshot.data&&Date.now()-backupSnapshot.at<3000?backupSnapshot.data:null); const snapshot=fresh||(backupSnapshot?.token===requestedToken&&backupSnapshot.data&&Date.now()-backupSnapshot.at<60000?backupSnapshot.data:null); serviceWorkspace=mountBackupAdmin({initialFresh:Boolean(fresh),root:document.querySelector('#page'),request:api,canCreate:state.user.role==='ADMIN',onAuthError:signOut,initialData:snapshot,detailId:state.backupId,onData:data=>{backupSnapshot={token:requestedToken,data,at:Date.now()};},onDetail:id=>{if(state.page!=='backups'||state.backupId===id)return;state.backupId=id;history.pushState({page:'backups',backupId:id},'',pageUrl());window.scrollTo({top:0});}}); if(!snapshot)await serviceWorkspace.ready; }
    if(requestedPage==='users'){render('<div id=accounts-root></div>');await mountAccounts(document.querySelector('#accounts-root'),api,state.branches,{userId:state.user.id,detailId:state.detailId,goTo:id=>goTo('users',{detailId:id}),signedOut:()=>{signOut();toast('Tài khoản đã thay đổi. Vui lòng đăng nhập lại.','info','Cần đăng nhập lại');}});}
    if(['customers','tiers','promotions'].includes(requestedPage)){const adminPages=createCustomerAdmin({api:async (p,o)=>api(p,o),branchId:requestedBranch,e,title,table,row,btn,empty,access,formModal,confirmDialog: (await import('@dusko/ui/components/confirm-dialog.js')).confirmDialog,toast,reload:loadPage,detailId:state.detailId,goTo:(page,detailId=null)=>goTo(page,{detailId})});render(await adminPages[requestedPage]());}
    if(requestedPage==='combos'){render('<div id="combo-approval"></div>');await mountComboApproval(document.querySelector('#combo-approval'),api,requestedBranch);}
    if(requestedPage==='pipeline') { const key=`${requestedToken}:${requestedBranch}`; if(!pipelineViews.has(key))pipelineViews.set(key,{}); render('<div id="fp-root"></div>'); await mountFpPipeline(document.querySelector('#fp-root'),api,requestedBranch,pipelineViews.get(key),{ canApproveCombos:access(['ADMIN']), goToCombos:()=>{goTo('combos');} }); }
    if(requestedPage==='analytics') { const products=await api('/api/analytics/recipe-cost'); if(!stillCurrent())return; state.data.products=products; analytics(); }


    if(stillCurrent())markPageTiming(requestedPage,perfStart);
  } catch(err) { if(!stillCurrent())return; if(err.status===401) { signOut(); toast('Vui lòng đăng nhập lại để tiếp tục.','warning','Phiên đăng nhập đã hết hạn'); return; } render(title('KẾT NỐI','Không tải được dữ liệu','Kiểm tra kết nối backend và thử lại.',btn('Thử lại','reload'))+`<div class="error-panel">${e(err.message)}</div>`); }
}
// performance.measure entries "dusko:page:<page>"; set localStorage.dusko_perf=1 to log them.
function markPageTiming(page,start){try{const measure=performance.measure('dusko:page:'+page,{start,end:performance.now()});if(localStorage.getItem('dusko_perf'))console.info('[dusko] '+page+' ready in '+Math.round(measure.duration)+' ms');}catch{}}
async function workspaceRead(path,page,branch) {
  try { return await api(path); } catch(error) { if(error.status!==404)throw error; }
  const legacy={
    overview:{dashboard:`/api/analytics/dashboard?branchId=${branch}`,orders:`/api/orders?branchId=${branch}`,batches:`/api/kds/batches?branchId=${branch}`},
    orders:{orders:`/api/orders?branchId=${branch}`,products:'/api/catalog/products',tables:`/api/catalog/branches/${branch}/tables`},
    inventory:{ingredients:'/api/inventory/ingredients',plan:`/api/inventory/plan?targetDate=${state.date}&branchId=${branch}`,history:'/api/inventory/history'},
    locations:{branches:'/api/catalog/branches',tables:`/api/catalog/branches/${branch}/tables`,qr:`/api/catalog/branches/${branch}/table-qr`},
    catalog:{categories:'/api/catalog/categories',products:access(['ADMIN'])?'/api/catalog/products/manage':'/api/catalog/products'},
  };
  return Object.fromEntries(await Promise.all(Object.entries(legacy[page]).map(async([key,url])=>[key,await api(url)])));
}
// "HD-CN01-20261209-0007" may wrap before the date, never inside the date or the number.
const orderCodeParts=code=>{const text=String(code??''),match=text.match(/^(.*-)(\d{8}-\d+)$/);return match?`<span>${e(match[1])}</span><span>${e(match[2])}</span>`:e(text);};
function overview() {
  const {dashboard:d,orders,batches}=state.data;
  render(title('TRUNG TÂM ĐIỀU HÀNH','Tổng quan vận hành','Doanh thu, đơn hàng, bếp và kho của chi nhánh trong ngày.',btn('Làm mới','reload','secondary'))+
  metricGrid([
    metricCard({label:'Doanh thu đơn tạo hôm nay',value:money(d.todayRevenue),description:`${number(d.totalOrdersCount)} đơn đã thanh toán · ngày tạo đơn UTC+7`,iconHtml:icon('wallet'),layout:'badge',tint:'teal'}),
    metricCard({label:'Đơn chờ thanh toán',value:orders.filter(o=>o.status==='PENDING').length,description:'Cần thu ngân xử lý',iconHtml:icon('receipt'),layout:'badge',tone:'warning'}),
    metricCard({label:'Mẻ bếp đang hoạt động',value:batches.length,description:`${batches.filter(b=>b.status==='SCHEDULED').length} chờ nấu · ${batches.filter(b=>b.status==='COOKING').length} đang nấu`,iconHtml:icon('chef'),layout:'badge',tone:'accent'}),
    metricCard({label:'Nguyên liệu sắp hết',value:d.lowStockCount,description:'Dưới mức nhắc bổ sung',iconHtml:icon('alert'),layout:'badge',tone:'danger'})
  ],{className:'overview-metrics'})+
  `<div class="two-col"><section class="panel overview-recent"><div class="panel-head"><div><h2>Đơn hàng gần đây</h2></div>${btn('Xem tất cả →','goto-orders','text')}</div>${orders.length?table(['Mã đơn','Thời gian','Giá trị','Trạng thái'],orders.slice(0,5).map(o=>`<tr><td><span class="order-ref mod-code">${orderCodeParts(o.orderCode)}</span><span class="mod-mobile-only">${dateTime(o.createdAt)} · ${money(o.finalAmount)}</span></td><td class="mod-desktop-only">${dateTime(o.createdAt)}</td><td class="mod-desktop-only">${money(o.finalAmount)}</td><td>${badge(o.status)}</td></tr>`),{compact:true}):empty('Chưa có đơn hàng','Đơn mới sẽ xuất hiện tại đây.')}</section><section class="panel"><div class="panel-head"><div><h2>Nguyên liệu cần bổ sung</h2></div></div>${d.lowStockItems?.length?d.lowStockItems.slice(0,5).map(i=>`<div class="notice"><span class="notice-icon" aria-hidden="true">${icon('alert')}</span><div><strong>${e(i.name)}</strong><small>Còn ${number(i.availableStock??i.currentStock)} ${e(i.unit)} khả dụng · mức tối thiểu ${number(i.minStock)}</small></div></div>`).join(''):empty('Kho đang ổn định','Không có nguyên liệu dưới ngưỡng tối thiểu.')}</section></div>`);
}
function ordersPage() {
  serviceWorkspace?.destroy();
  legacyOrdersPage();
  const page=document.querySelector('#page'),legacy=page.querySelector('.order-layout');
  page.querySelector('.page-head')?.remove();
  const heading=document.createElement('div');heading.className='service-page-heading';
  heading.innerHTML='<div class="page-head"><h1>Phục vụ & thu ngân</h1></div>';page.prepend(heading);
  const nav=document.createElement('div');nav.className='service-operation-tabs';nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Công việc phục vụ và thu ngân');
  const definitions=[['tables','Phục vụ tại bàn'],['takeaway','Tạo đơn mang đi'],['orders','Đơn mang đi & đơn cũ']];
  nav.innerHTML=definitions.map(([id,label])=>'<button type="button" role="tab" id="service-section-'+id+'" data-service-section="'+id+'" aria-controls="service-panel-'+id+'">'+label+'</button>').join('');heading.after(nav);
  const workspace=document.createElement('div');workspace.id='service-workspace';
  const panels=definitions.map(([id])=>{const panel=document.createElement('section');panel.id='service-panel-'+id;panel.className='service-operation-panel';panel.setAttribute('role','tabpanel');panel.setAttribute('aria-labelledby','service-section-'+id);page.append(panel);return panel;});
  panels[0].append(workspace);panels[1].append(legacy.children[0]);panels[2].append(legacy.children[0]);legacy.remove();
  const takeaway=panels[1].querySelector('.panel');
  const compose=document.createElement('div');compose.className='takeaway-compose';
  const menu=document.createElement('div');menu.className='takeaway-menu';
  const basket=document.createElement('aside');basket.className='takeaway-summary';basket.setAttribute('aria-label','Đơn mang đi đang tạo');basket.innerHTML='<h3>Đơn đang tạo</h3>';
  [...takeaway.children].filter(el=>!el.matches('.panel-head')).forEach(el=>{(el.matches('.cart,.cart-total,[data-action="create-order"]')?basket:menu).append(el);});const quantity=menu.querySelector('.inline-controls'),picker=menu.querySelector('.product-picker');if(quantity&&picker)menu.insertBefore(quantity,picker);compose.append(menu,basket);takeaway.append(compose);
  const select=id=>{state.ordersTab=id;definitions.forEach(([key],index)=>{const active=key===id;panels[index].hidden=!active;const button=nav.querySelector('[data-service-section="'+key+'"]');button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;});};
  nav.addEventListener('click',event=>{const button=event.target.closest('[data-service-section]');if(button)select(button.dataset.serviceSection);});
  nav.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();let index=definitions.findIndex(([id])=>id===state.ordersTab);index=event.key==='Home'?0:event.key==='End'?definitions.length-1:(index+(event.key==='ArrowRight'?1:-1)+definitions.length)%definitions.length;select(definitions[index][0]);nav.querySelector('[aria-selected="true"]').focus();});
  select(definitions.some(([id])=>id===state.ordersTab)?state.ordersTab:'tables');
  serviceWorkspace=createServiceWorkspace({root:workspace,request:(path,options)=>api(path,{...options,cache:'no-store'}),branchId:state.branch,role:canAdminister(state.user)?'ADMIN':hasRole(state.user,['MANAGER'])?'MANAGER':state.user.role,userId:state.user.id,imageBase:API_BASE,initialData:{tables:state.data.tables,products:state.data.products}});
}

function updateTakeawayCart(){
  const basket=document.querySelector('.takeaway-summary');if(!basket)return;
  basket.querySelector('.cart').innerHTML=state.cart.length?state.cart.map((item,i)=>'<div class="cart-item"><div><strong>'+e(item.name)+'</strong><small>'+item.quantity+' × '+money(item.price)+(item.note?' · '+e(item.note):'')+'</small></div><span>'+money(item.price*item.quantity)+'</span><button data-action="remove-item" data-index="'+i+'" aria-label="Xóa món">×</button></div>').join(''):empty('Chưa chọn món','Thêm món để tạo đơn hàng.');
  basket.querySelector('.cart-total strong').textContent=money(state.cart.reduce((sum,item)=>sum+item.price*item.quantity,0));basket.querySelector('[data-action=create-order]').disabled=!state.cart.length;
}
async function refreshCounterOrders(branch){
  const orders=await api('/api/orders?branchId='+branch,{cache:'no-store'});
  if(state.page!=='orders'||state.branch!==branch)return;
  state.data.orders=orders;const filter=document.querySelector('#order-filter')?.value;
  const list=document.querySelector('#orders-list');if(list)list.innerHTML=orderCards(orders.filter(order=>!order.diningSessionId&&(!filter||order.status===filter)));
}

function legacyOrdersPage() {
 const {products,tables}=state.data; const orders=state.data.orders.filter(o=>!o.diningSessionId); const total=state.cart.reduce((s,x)=>s+x.price*x.quantity,0);
 const pending=pendingFor(readQueue(localStorage),state.user.id,state.branch);
 render(title('BÁN HÀNG','Đơn hàng','',btn('Làm mới','reload','secondary'))+
 `<div class="two-col order-layout"><section class="panel"><div class="panel-head"><div><h2>Tạo đơn mang đi</h2></div></div><div class="form-grid">${field('Loại đơn','<select id="table-id"><option value="">Mang đi</option></select>')}${field('Ghi chú món','<input id="item-note" placeholder="Ít cay, không hành…">')}</div>${field('Chọn món',`<select id="product-select"><option value="">Chọn món ăn</option>${products.filter(p=>p.isActive).map(p=>`<option value="${p.id}" ${p.canOrder===false?'disabled':''}>${e(p.name)} · ${money(p.sellingPrice)}${p.canOrder===false?' · '+e(p.availabilityReason):''}</option>`).join('')}</select>`)}<div class="product-picker">${products.filter(p=>p.isActive).map(p=>`<button type="button" class="product-choice" data-action="select-product" data-id="${p.id}" ${p.canOrder===false?'disabled':''}>${productPhoto(p)}<span><strong>${e(p.name)}</strong><small>${money(p.sellingPrice)}${p.canOrder===false?' · '+e(p.availabilityReason):''}</small></span></button>`).join('')}</div><div class="inline-controls">${field('Số lượng','<input id="qty" type="number" min="1" value="1">')}${btn('Thêm vào đơn','add-item','secondary')}</div><div class="cart">${state.cart.length?state.cart.map((item,i)=>`<div class="cart-item"><div><strong>${e(item.name)}</strong><small>${item.quantity} × ${money(item.price)}${item.note?` · ${e(item.note)}`:''}</small></div><span>${money(item.price*item.quantity)}</span><button data-action="remove-item" data-index="${i}" aria-label="Xóa món">×</button></div>`).join(''):empty('Chưa chọn món','Thêm món để tạo đơn hàng.')}</div><div class="cart-total"><span>Tổng thanh toán</span><strong>${money(total)}</strong></div>${btn('Tạo đơn hàng','create-order','primary',state.cart.length?'':'disabled')}</section><section class="panel"><div class="panel-head"><div><h2>Danh sách đơn</h2><p>${orders.length} đơn gần đây</p></div><select id="order-filter"><option value="">Tất cả</option><option value="PENDING">Chờ thanh toán</option><option value="PAID">Đã thanh toán</option></select></div>${pending.length?`<div class="offline-panel"><strong>${pending.length} đơn chờ đồng bộ</strong><p>Đơn đã lưu trên máy này. Kiểm tra trạng thái bàn và giá trước khi đồng bộ.</p>${btn('Đồng bộ đơn','sync-orders','secondary')}${pending.map(o=>`<div class="offline-item"><code>${e(o.id.slice(0,8))}</code> · ${o.items.length} món${o.error?` · <span>${e(o.error)}</span>`:''} ${btn('Xóa','remove-pending','text',`data-id="${e(o.id)}"`)}</div>`).join('')}</div>`:''}<div id="orders-list">${orderCards(orders)}</div></section></div>`);
 document.querySelector('#order-filter').addEventListener('change',ev=>document.querySelector('#orders-list').innerHTML=orderCards(orders.filter(o=>!ev.target.value||o.status===ev.target.value)));
}
function orderCards(orders) { return orders.length?orders.map(o=>`<div class="order-card"><div class="order-top"><div><strong>${`<span class="order-ref" title="${e(o.orderCode)}">${e(String(o.orderCode).length>18?String(o.orderCode).slice(0,12)+"…":o.orderCode)}</span> ${originBadge(o)}`}</strong><small>${dateTime(o.createdAt)} ${o.table?.tableName?'· '+e(o.table.tableName):''}</small></div>${badge(o.status)}</div><div class="order-items">${o.items.map(i=>`${i.quantity} × ${e(i.product?.name || `Món #${i.productId}`)}`).join(' · ')}</div><div class="order-bottom"><strong>${money(o.finalAmount)}</strong>${o.status==='PENDING'&&access(['ADMIN','MANAGER','CASHIER'])?`<div class="pay-controls"><select id="pay-${o.id}"><option value="CASH">Tiền mặt</option><option value="QR_BANKING">VNPay</option><option value="POS_CARD">Thẻ POS</option></select>${btn('Thanh toán','pay','small',`data-id="${e(o.id)}"`)}</div>`:o.status==='PAID'&&access(['ADMIN','MANAGER','CASHIER'])?btn('Xem hóa đơn','receipt','small',`data-id="${e(o.id)}" ${o.diningSessionId?`data-session="${e(o.diningSessionId)}"`:""}`):''}</div></div>`).join(''):empty('Chưa có đơn hàng','Tạo đơn ở biểu mẫu bên trái.'); }
function kitchen() {
  render(title('','Màn hình bếp','Mẻ chờ nấu và đang nấu theo trạm, cập nhật trực tiếp.',btn('Toàn màn hình','kitchen-fullscreen','secondary')+btn('Làm mới','reload','secondary'))+'<div id="kitchen-policy"></div>'+kitchenControls(state.kitchenStatus,state.kitchenStation));
  if (access(['ADMIN','MANAGER'])) {
    serviceWorkspace = mountKitchenPolicy({
      root: document.querySelector('#kitchen-policy'), request: api, branchId: state.branch,
      getBatches: () => state.data.batches || [],
      onSaved: () => {
        state.data.kitchenSchedule = null;
        updateKitchenLive();
        void refreshKitchen();
      },
    });
  }
  updateKitchenLive();
}
function updateKitchenLive() {
  const root=document.querySelector('#kds-live');if(!root)return;
  renderKitchenPanel(root,{batches:state.data.batches||[],status:state.kitchenStatus,station:state.kitchenStation,updated:state.kitchenLastUpdated,schedule:state.data.kitchenSchedule,dispatch:state.data.kitchenDispatch,error:state.kitchenError});
}
function inventory() {
  const number=value=>new Intl.NumberFormat('vi-VN',{maximumFractionDigits:3}).format(Number(value)||0);
  const items=state.data.ingredients, plan=state.data.plan;
  const history=(state.data.history||[]).map(log=>{let d={};try{d=JSON.parse(log.details||'{}')}catch{};const i=items.find(i=>i.id===log.entityId);const operation={ADJUST_STOCK:'Cập nhật sau khi đếm',RECEIVE_STOCK:'Nhập hàng',SALE_STOCK:'Trừ khi thanh toán'}[log.action]||log.action;const change=log.action==='ADJUST_STOCK'?`${number(d.before)} → ${number(d.after)} ${e(i?.unit||'')}`:log.action==='RECEIVE_STOCK'?`+${number(d.quantity)} ${e(i?.unit||'')}`:`−${number(Math.abs((d.after||0)-(d.before||0)))} ${e(i?.unit||'')}`;return row([dateTime(log.createdAt),e(i?.name||`Nguyên liệu #${log.entityId}`),e(operation),change,e(d.reason||d.reference||'—')]);});
  const rows=items.map(i=>{const low=Number(i.shortage)>0||Number(i.availableStock)<=Number(i.minStock);return `<tr data-inventory-row data-name="${e(i.name.toLocaleLowerCase('vi'))}" data-low="${low}"><td><strong>${e(i.name)}</strong><small class="cell-sub">${e(i.unit)} · Mức nhắc bổ sung ${number(i.minStock)} ${e(i.unit)}</small></td><td><strong>${number(i.currentStock)} ${e(i.unit)}</strong></td><td>${low?statusBadge('Cần kiểm tra',{tone:'warning'}):statusBadge('Đủ theo mức đặt',{tone:'success'})}</td><td><details><summary>${i.recipes?.length||0} món</summary>${(i.recipes||[]).map(r=>`<div class="inventory-recipe-link"><button class="btn text" data-action="inventory-recipe" data-id="${r.product.id}">${e(r.product.name)}</button><small>${number(r.quantity)} ${e(i.unit)}/suất</small></div>`).join('')}</details></td><td class="mod-actions-cell">${access(['ADMIN'])?rowMenu([{action:'receive-stock',label:'Nhập hàng',icon:'download',attrs:`data-id="${i.id}"`},{action:'adjust-stock',label:'Đếm kho',icon:'box',attrs:`data-id="${i.id}"`},{action:'edit-ingredient',label:'Sửa thông tin',icon:'edit',attrs:`data-id="${i.id}"`}],{label:`Thao tác cho ${i.name}`}):'<small>Chỉ quản trị viên</small>'}</td></tr>`;});
  const reserved=items.filter(i=>Number(i.committedStock)>0||Number(i.shortage)>0).map(i=>row([`<strong>${e(i.name)}</strong>`,`<strong>${number(i.committedStock)} ${e(i.unit)}</strong>`,`Tồn kho: ${number(i.currentStock)} ${e(i.unit)}`,`<strong>${number(i.availableStock)} ${e(i.unit)}</strong>${i.shortage?`<small class="cell-sub">Thiếu ${number(i.shortage)} ${e(i.unit)}</small>`:''}`,i.shortage?statusBadge('Thiếu hàng',{tone:'danger',className:'stock-status shortage'}):statusBadge('Đủ giữ đơn',{tone:'success',className:'stock-status'})]));
  const planHtml=plan?`<section class="panel space-top"><div class="panel-head"><div><h2>Dự trù cần mua</h2></div></div><div class="inventory-toolbar">${field('Ngày dự báo',`<input id="plan-date" type="date" value="${state.date}">`)}${btn('Tính lượng cần mua','plan')} ${btn('Xem dự báo','goto-forecast','secondary')}</div>${plan.length?table(['Nguyên liệu','Nhu cầu dự kiến','Nên mua','Đã nhận',''],plan.map(p=>row([e(p.ingredient.name),`${number(p.grossDemand)} ${e(p.ingredient.unit)}`,`${number(p.suggestedOrderQty)} ${e(p.ingredient.unit)}`,`${number(p.receivedQuantity||0)} ${e(p.ingredient.unit)}`,!p.approvedByUser?btn('Duyệt đề xuất','approve','small',`data-id="${p.id}"`):access(['ADMIN'])&&p.suggestedOrderQty>(p.receivedQuantity||0)?btn('Nhập hàng đã giao','receive-stock','small',`data-id="${p.ingredientId}" data-plan="${p.id}"`):'Đã nhận đủ']))):empty('Chưa có đề xuất','Tính lượng cần mua để xem nguyên liệu nào sắp thiếu.')}</section>`:'';
  render(title('NGUYÊN LIỆU','Kho hiện tại','Kho chung · Tất cả chi nhánh',(access(['ADMIN'])?btn('Nhập Excel','open-inventory-import','secondary')+btn('Thêm nguyên liệu','new-ingredient'):'')+btn('Làm mới','reload','secondary'))+
    `
    <section class="panel inventory-panel"><div class="panel-head"><div><h2>Hàng đang có trong kho</h2><p>${items.length} nguyên liệu</p></div></div><div class="mod-filters">${searchField({id:'inventory-search',placeholder:'Gõ tên nguyên liệu',label:'Tìm nguyên liệu'})}<select id="inventory-filter" aria-label="Hiển thị"><option value="all">Tất cả nguyên liệu</option><option value="low">Cần bổ sung</option></select><button type="button" class="mod-clear" id="inventory-clear" disabled>Xóa bộ lọc</button></div>${items.length?`${table(['Nguyên liệu','Tồn trong kho','Mức tồn','Món dùng',''],rows,{paged:true})}<p id="inventory-no-results" class="inventory-no-results" hidden>Không tìm thấy nguyên liệu phù hợp.</p>`:empty('Chưa có nguyên liệu','Thêm nguyên liệu rồi dùng Nhập hàng để ghi số lượng nhận được.')}</section>
    <section class="panel space-top"><div class="panel-head"><div><h2>Đã giữ cho đơn chưa thanh toán</h2></div></div>${reserved.length?table(['Nguyên liệu','Đang giữ cho đơn','Tồn trước khi trừ','Còn sau khi giao','Tình trạng'],reserved):empty('Chưa có nguyên liệu giữ cho đơn','Khi có đơn chờ thanh toán, định lượng món sẽ hiện tại đây.')}</section>
    <details class="inventory-advanced"><summary>Tính lượng cần mua theo dự báo</summary>${planHtml||`<div class="inventory-toolbar">${field('Ngày dự báo',`<input id="plan-date" type="date" value="${state.date}">`)}${btn('Tính lượng cần mua','plan')} ${btn('Xem dự báo','goto-forecast','secondary')}</div>`}</details>
    <details class="inventory-advanced"><summary>Lịch sử kho gần đây (${history.length} giao dịch)</summary>${history.length?table(['Thời gian','Nguyên liệu','Hoạt động','Thay đổi số lượng','Ghi chú'],history):empty('Chưa có giao dịch','Các lần nhập hàng, đếm kho và thanh toán sẽ hiện ở đây.')}</details>`);
  const search=document.querySelector('#inventory-search'),filter=document.querySelector('#inventory-filter'),noResults=document.querySelector('#inventory-no-results');
  const clear=document.querySelector('#inventory-clear');
  const applyFilter=()=>{let visible=0;document.querySelectorAll('[data-inventory-row]').forEach(tr=>{const match=tr.dataset.name.includes(search.value.trim().toLocaleLowerCase('vi'))&&(filter.value!=='low'||tr.dataset.low==='true');tr.dataset.filtered=match?'':'1';if(match)visible++;});document.querySelector('[data-inventory-row]')?.closest('.ui-table-frame')?.pager?.refresh();if(noResults)noResults.hidden=visible>0;if(clear)clear.disabled=!search.value.trim()&&filter.value==='all';};
  search?.addEventListener('input',applyFilter);filter?.addEventListener('change',applyFilter);clear?.addEventListener('click',()=>{search.value='';filter.value='all';applyFilter();});
}
function openInventoryImport() {
  const ingredients=state.data.ingredients||[];
  document.querySelector('.modal-wrap')?.remove();
  const wrap=openModal(`<section class="modal wide inventory-excel-modal"><button class="modal-close" type="button" aria-label="Đóng">×</button><h2>Nhập dữ liệu kho từ Excel</h2><p>Tối đa 500 dòng · .xlsx · 10 MB</p><div class="inventory-template-actions">${btn('Tải mẫu Excel có dữ liệu kho','inventory-template','secondary')}</div><div class="excel-form"><label class="field"><span>Thao tác</span><select id="inventory-import-mode"><option value="RECEIVE">Nhập hàng vừa giao · cộng vào số đang có</option><option value="COUNT">Đếm kho · thay bằng tổng số đang có</option></select></label><label class="field"><span>Chọn file Excel (.xlsx)</span><input id="inventory-excel-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label><p class="form-help">Dùng sheet “Nhap hang” hoặc “Dem kho” tương ứng. Không sửa mã nguyên liệu trong mẫu.</p></div><div id="inventory-excel-preview" aria-live="polite"></div></section>`, {className:'inventory-excel-wrap', label:'Nhập kho từ Excel'});
  const close=()=>closeModal(wrap);wrap.querySelector('.modal-close').onclick=close;
  // Preserve the old rule: a save in flight must not be dismissed.
  wrap.addEventListener('cancel',event=>{if(wrap.querySelector('#inventory-excel-submit:disabled'))event.preventDefault();});

  const modeEl=wrap.querySelector('#inventory-import-mode'),fileEl=wrap.querySelector('#inventory-excel-file'),previewEl=wrap.querySelector('#inventory-excel-preview');
  let excelToolsPromise;
  const loadExcelTools=()=>excelToolsPromise||(excelToolsPromise=import('./inventory-excel.js'));
  let parsed=null, parsedFile=null, parsedMode=null, importId=null, saving=false;
  wrap.querySelectorAll('[data-action="inventory-template"]').forEach(button=>button.addEventListener('click',async()=>{
    try { button.disabled=true;const {buildInventoryTemplate}=await loadExcelTools();const data=await buildInventoryTemplate(ingredients);const blob=new Blob([data],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});const url=URL.createObjectURL(blob);const link=document.createElement('a');link.href=url;link.download='Dusko_Mau_Nhap_Kho.xlsx';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000); }
    catch(error){toast(error.message,true,'Không tạo được mẫu Excel');}finally{button.disabled=false;}
  }));
  const showPreview=async()=>{
    const file=fileEl.files?.[0];if(!file)return;
    parsed=null;parsedFile=file;parsedMode=modeEl.value;importId=crypto.randomUUID();
    previewEl.innerHTML='<p class="excel-loading">Đang đọc và kiểm tra file…</p>';
    try {
      const {parseInventoryWorkbook}=await loadExcelTools();const result=await parseInventoryWorkbook(file,parsedMode,ingredients);parsed=result;
      const action=parsedMode==='RECEIVE'?'cộng thêm vào kho':'ghi đè số hiện tại bằng tổng đã đếm';
      const summary=`<div class="excel-preview-summary ${result.errors.length?'has-errors':''}"><strong>${result.errors.length?'Chưa thể nhập file':`${result.rows.length} dòng sẵn sàng`}</strong><p>${e(file.name)} · ${result.blankRows} dòng trống được bỏ qua. Thao tác sẽ ${action}.</p>${result.rows.length?`<ul>${result.rows.slice(0,8).map(row=>`<li><span>${e(row.name)}</span><strong>${new Intl.NumberFormat('vi-VN',{maximumFractionDigits:3}).format(row.quantity)} ${e(row.unit)}</strong></li>`).join('')}${result.rows.length>8?`<li class="muted">và ${result.rows.length-8} dòng khác</li>`:''}</ul>`:''}${result.errors.length?`<div class="excel-errors"><strong>Sửa các dòng này trong Excel rồi chọn lại file:</strong><ul>${result.errors.slice(0,8).map(error=>`<li>${e(error)}</li>`).join('')}</ul>${result.errors.length>8?`<p>Còn ${result.errors.length-8} lỗi khác.</p>`:''}</div>`:''}</div><button id="inventory-excel-submit" class="btn" ${result.errors.length||!result.rows.length?'disabled':''}>${parsedMode==='RECEIVE'?`Cộng ${result.rows.length} dòng vào kho`:`Cập nhật ${result.rows.length} số đếm`}</button>`;
      previewEl.innerHTML=summary;
      previewEl.querySelector('#inventory-excel-submit')?.addEventListener('click',async event=>{
        if(saving||!parsed||parsed.errors.length)return;
        const mode=parsedMode,rows=parsed.rows.map(({code,quantity,note})=>({code,quantity,note}));
        const accepted=await confirmDialog({title:mode==='RECEIVE'?'Nhập hàng từ Excel?':'Cập nhật tồn theo file đếm?',message:mode==='RECEIVE'?`${rows.length} dòng sẽ được cộng vào tồn hiện tại. Kiểm tra số lượng và phiếu giao trước khi tiếp tục.`:`${rows.length} dòng sẽ thay số tồn hiện tại bằng số đếm trong file. Các dòng trống sẽ được giữ nguyên.`,details:[['Tệp',parsedFile?.name||'—'],['Số dòng',String(rows.length)],['Thao tác',mode==='RECEIVE'?'Cộng vào tồn hiện tại':'Thay bằng số đã đếm']],confirmLabel:mode==='RECEIVE'?'Cộng hàng vào kho':'Cập nhật số đếm',danger:mode==='COUNT'});
        if(!accepted)return;
        saving=true;event.currentTarget.disabled=true;event.currentTarget.textContent='Đang lưu…';
        try {
          const result=await api('/api/inventory/import',{method:'POST',body:{mode,rows,importId}});
          toast(result.alreadyImported?'File này đã được nhập trước đó; không ghi trùng.':`Đã ${mode==='RECEIVE'?'cộng':'cập nhật'} ${result.importedCount} nguyên liệu.`,result.alreadyImported?'info':false,result.alreadyImported?'File đã được nhập':'Nhập kho thành công');
          close();
          await loadPage();
        } catch(error) {
          const message=document.createElement('p');message.className='excel-errors';message.textContent=error.message;previewEl.append(message);
          event.currentTarget.disabled=false;event.currentTarget.textContent=mode==='RECEIVE'?`Cộng ${rows.length} dòng vào kho`:`Cập nhật ${rows.length} số đếm`;
        } finally { saving=false; }
      });
    } catch(error) { previewEl.innerHTML=`<p class="excel-errors">${e(error.message)}</p>`; }
  };
  fileEl.addEventListener('change',showPreview);
  modeEl.addEventListener('change',()=>{if(fileEl.files?.[0])showPreview();});
}
function aiDay(offset=0) { return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Bangkok'}).format(new Date(Date.now()+offset*86400000)); }
function aiPanels() {
  const ai=state.aiAnalysis||{}, baskets=ai.baskets;
  const source=(real,synthetic)=>`${number(real)} đơn thật · ${number(synthetic)} đơn mô phỏng`;
  return `<section id="ai-combos" class="panel ai-section"><header class="ai-section-head"><div><h2>Món thường mua cùng</h2></div></header><div class="forecast-toolbar">${field('Từ ngày',`<input id="basket-from" type="date" value="${ai.from||aiDay(-60)}">`)}${field('Đến ngày',`<input id="basket-to" type="date" value="${ai.to||aiDay(-1)}">`)}${btn('Tìm nhóm món phù hợp','analyze-baskets')}</div><div class="ai-output" aria-live="polite">${ai.basketError?`<p class="error-panel">${e(ai.basketError)}</p>`:baskets?`<p class="ai-source">${number(baskets.transactions)} hóa đơn · ${source(baskets.realOrders,baskets.syntheticOrders)}<br>Khoảng phân tích: ${e(baskets.from)} → ${e(baskets.to)}</p>${baskets.rules.length?`<div class="ai-rule-list">${baskets.rules.map(rule=>`<article class="ai-rule"><div><strong>${rule.antecedents.map(e).join(' + ')}</strong><span class="ai-rule-arrow">→ Gợi ý thêm</span><strong>${rule.consequents.map(e).join(' + ')}</strong></div><p>${number(rule.confidence*100)}% hóa đơn có nhóm món đầu cũng có món gợi ý.</p><details><summary>Căn cứ gợi ý</summary>${ruleEvidenceMarkup(rule)}</details></article>`).join('')}</div><div class="ai-decision">${btn(access(['ADMIN'])?'Chuẩn bị combo để duyệt giá':'Chuẩn bị dữ liệu đề xuất combo','ai-prepare-combos')}</div>`:'<p>Chưa có nhóm món đạt ngưỡng trong khoảng ngày này.</p>'}`:'<p class="ai-idle">Chưa có kết quả phân tích.</p>'}</div></section>
  `;
}
function captureAiInputs() {
  state.aiAnalysis ||= {};
  for(const [id,key] of [['basket-from','from'],['basket-to','to']]) {
    const element=document.getElementById(id); if(element) state.aiAnalysis[key]=element.value;
  }
  const date=document.getElementById('forecast-date');if(date)state.date=date.value;
}
function forecast() {
  if(state.aiAnalysis?.branchId!==state.branch)state.aiAnalysis={branchId:state.branch};
  const scope=state.forecastScope||'REAL';
  const results=state.forecastResultBranch===state.branch&&state.forecastResultScope===scope?state.data.forecast:undefined;
  const products=state.data.forecastProducts||[];
  const dishes=results?[...results].sort((a,b)=>b.predictedQuantity-a.predictedQuantity):[];
  const summary=forecastSummary(dishes);
  const dateLabel=state.forecastResultDate?new Intl.DateTimeFormat('vi-VN',{dateStyle:'long'}).format(new Date(`${state.forecastResultDate}T12:00:00+07:00`)):'';
  const content=dishes.length
    ? `${forecastQualityNotice(dishes)}<div class="forecast-result-heading"><div><h2>${dishes.some(row=>row.preview)?'Kết quả minh họa từ dữ liệu mô phỏng':'Nhu cầu dự kiến để lên kế hoạch'}</h2><p>Dự kiến cho ${e(dateLabel)}</p></div><span>${dishes.length} món</span></div><div class="forecast-results">${dishes.map(r=>{
        const product=r.product||products.find(p=>p.id===r.productId)||{name:`Món ${r.productId}`};
        return `<article class="forecast-dish">${productPhoto(product)}<div class="forecast-dish-name"><strong>${e(product.name)}</strong><span>${r.modelType==='LSTM'?'Theo mô hình đã học':'Theo trung bình lịch sử'}</span></div><div class="forecast-quantity"><b>${number(r.predictedQuantity)}</b><span>suất</span></div>${forecastEvidenceMarkup(r)}</article>`;
      }).join('')}</div><div class="ai-summary"><span><b>${number(summary.portions)}</b> suất dự kiến / ${summary.dishes} món</span><span>${summary.learned} món dùng mô hình · ${summary.historical} món dùng lịch sử</span></div>${forecastNextStepMarkup(dishes,dateLabel)}`
    : `<div class="forecast-placeholder"><h2>${results?'Chưa đủ dữ liệu bán hàng':'Chưa có dự báo'}</h2>${results?'<p>Không có lịch sử bán hàng phù hợp cho ngày đã chọn.</p>':''}</div>`;
  render(title('HỖ TRỢ QUẢN LÝ NHÀ HÀNG','Dự báo & combo','Ước tính số suất từng món và nhóm món thường mua cùng để chuẩn bị nguyên liệu.')+
    `<section id="ai-prepare" class="panel forecast-controls"><header class="ai-section-head"><div><h2>Dự báo nhu cầu</h2></div></header><div class="forecast-toolbar">${field('Nguồn dữ liệu',`<select id="forecast-scope"><option value="REAL" ${scope==='REAL'?'selected':''}>Dữ liệu vận hành · Đơn thật</option><option value="DEMO" ${scope==='DEMO'?'selected':''}>Xem thử · Đơn mô phỏng</option></select>`)}${field('Ngày cần chuẩn bị',`<input type="date" id="forecast-date" value="${state.date}">`)}${btn('Ước tính nhu cầu món','run-forecast')}</div></section><section class="panel forecast-main" aria-live="polite">${content}</section>`+aiPanels()+`${access(['ADMIN'])?'<div id="forecast-training"></div>':''}`);
  document.querySelector('#forecast-scope').onchange=event=>{state.forecastScope=event.target.value;forecast();};
  if(access(['ADMIN']))mountForecastTraining(document.querySelector('#forecast-training'),api,state.branch,products);
}

function analytics() {
  const products=state.data.products, today=new Date(), pad=n=>String(n).padStart(2,'0');
  const to=`${today.getFullYear()}-${pad(today.getMonth()+1)}-${pad(today.getDate())}`;
  const from=`${today.getFullYear()}-${pad(today.getMonth()+1)}-01`;
  render(title('PHÂN TÍCH KINH DOANH','Hiệu quả thực đơn','Giá vốn, lợi nhuận gộp và tỷ lệ giá vốn của từng món; xuất báo cáo doanh thu.',btn('Làm mới','reload','secondary'))+
  `<section class="panel revenue-export"><div class="panel-head"><div><h2>Xuất báo cáo doanh thu</h2></div></div><div class="inventory-toolbar">${field('Từ ngày',`<input id="revenue-from" type="date" value="${from}">`)}${field('Đến ngày',`<input id="revenue-to" type="date" value="${to}">`)}${btn('Xuất file Excel','export-revenue','primary')}</div></section>`+
  metricGrid([metricCard({label:'Số món đang phân tích',value:products.length,description:'Toàn bộ thực đơn',iconHtml:icon('chart'),layout:'badge',tint:'teal'}),metricCard({label:'Món có giá vốn cao',value:products.filter(p=>p.isHighFoodCost).length,description:'Giá vốn trên 35% giá bán',iconHtml:icon('alert'),layout:'badge',tone:'warning'})],{className:'two-metrics'})+`<section class="panel">${products.length?table(['Món ăn','Giá bán','Giá vốn','Lợi nhuận gộp','Tỷ lệ giá vốn'],products.map(p=>row([`<strong>${e(p.productName)}</strong>`,money(p.sellingPrice),p.costPrice===null?'Chưa nhập giá vốn':money(p.costPrice),p.grossProfit===null?'—':money(p.grossProfit),p.foodCostRatioPct===null?'—':statusBadge(`${number(p.foodCostRatioPct)}%`,{tone:p.isHighFoodCost?'warning':'success',className:`ratio ${p.isHighFoodCost?'high':''}`})])),{paged:true}):empty('Chưa có dữ liệu món','Nhập sản phẩm trong backend để xem phân tích.')}</section>`);
}

async function exportRevenue() {
  const from=document.querySelector('#revenue-from')?.value, to=document.querySelector('#revenue-to')?.value;
  if(!from||!to||from>to) return toast('Chọn khoảng ngày hợp lệ.','warning');
  const report=await perform(()=>api(`/api/analytics/revenue-report?branchId=${state.branch}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`));
  if(!report) return;
  const { default: ExcelJS }=await import('exceljs');
  const workbook=new ExcelJS.Workbook(); workbook.creator='Dusko Restaurant'; workbook.created=new Date();
  const summary=workbook.addWorksheet('Tổng hợp');
  summary.addRows([
    ['BÁO CÁO DOANH THU'],['Lưu ý','Phần giả lập là dữ liệu tạo để kiểm thử, không phải doanh thu thực.'],
    ['Chi nhánh',report.branch.name],['Từ ngày',report.from],['Đến ngày',report.to],
    ['Số đơn thật',report.real.orderCount],['Doanh thu thật',report.real.netRevenue],
    ['Số đơn giả lập',report.synthetic.orderCount],['Giá trị giả lập (không phải doanh thu thật)',report.synthetic.netRevenue],
    ['Tổng đơn',report.orderCount],['Tổng trước giảm giá',report.grossRevenue],
    ['Tổng giảm giá',report.discountTotal],['Tổng cộng gồm giả lập',report.netRevenue],
    ['Mốc ngày','Ngày tạo đơn theo UTC+7; chỉ tính đơn đã thanh toán. Không phải báo cáo theo giờ thu tiền.'],
  ]);
  summary.getColumn(1).width=42; summary.getColumn(2).width=62; summary.getRow(1).font={bold:true,size:14};
  for(const rowNum of [7,9,11,12,13]) summary.getCell(`B${rowNum}`).numFmt='#,##0 [$₫-vi-VN]';
  const detail=workbook.addWorksheet('Chi tiết đơn');
  detail.columns=[
    {header:'STT',key:'no',width:8},{header:'Mã đơn',key:'code',width:24},{header:'Nguồn dữ liệu',key:'origin',width:19},{header:'Thời gian tạo đơn (UTC+7)',key:'createdAt',width:23},
    {header:'Phương thức',key:'payment',width:20},{header:'Trước giảm giá',key:'gross',width:20},
    {header:'Giảm giá',key:'discount',width:18},{header:'Doanh thu thuần',key:'net',width:20},{header:'Món trong đơn',key:'items',width:56},
  ];
  for(const [index,order] of report.orders.entries()) detail.addRow({no:index+1,code:order.orderCode,origin:order.dataOrigin==='SYNTHETIC'?'Giả lập':'Thật',createdAt:businessExcelDate(order.createdAt),payment:({CASH:'Tiền mặt',QR_BANKING:'Chuyển khoản',POS_CARD:'Thẻ'}[order.paymentMethod]||'—'),gross:order.totalAmount,discount:order.discountAmount,net:order.finalAmount,items:order.items.map(item=>`${item.product.name} × ${item.quantity}`).join(', ')});
  detail.getRow(1).font={bold:true}; detail.getRow(1).alignment={vertical:'middle',wrapText:true}; detail.views=[{state:'frozen',ySplit:1}]; detail.autoFilter={from:'A1',to:'I1'};
  detail.getColumn('createdAt').numFmt='dd/mm/yyyy hh:mm'; for(const col of ['gross','discount','net']) detail.getColumn(col).numFmt='#,##0 [$₫-vi-VN]';
  const buffer=await workbook.xlsx.writeBuffer(), blob=new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), url=URL.createObjectURL(blob), link=document.createElement('a');
  link.href=url; link.download=`bao-cao-doanh-thu-${state.branch}-${from}-${to}.xlsx`; link.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast(`Đã xuất ${report.real.orderCount} đơn thật và ${report.synthetic.orderCount} đơn giả lập.`,false,'Xuất báo cáo thành công');
}

function locations() { render(title('THIẾT LẬP','Chi nhánh, bàn và QR','Quản lý chi nhánh, bàn và mã QR gọi món tại bàn.',btn('Làm mới','reload','secondary')) + locationsHtml({branches:access(['ADMIN'])?state.data.branches:state.data.branches.filter(b=>b.id===state.branch),tables:state.data.tables,qr:state.data.qr||[],branchId:state.branch,admin:access(['ADMIN']),canManageQr:access(['ADMIN','MANAGER'])})); bindLocations(document.querySelector('#locations-manager')); }
function catalog() { const data={categories:state.data.categories,products:state.data.products,admin:access(['ADMIN']),chef:access(['ADMIN','MANAGER','CHEF'])}; render(title('THỰC ĐƠN','Món & nhóm món','Thêm, sửa món và nhóm món; bật/tắt bán và định lượng nguyên liệu.',btn('Làm mới','reload','secondary')) + catalogHtml(data)); bindCatalog(document.querySelector('#menu-admin'),{...data,viewState:catalogView()}); requestAnimationFrame(()=>window.scrollTo({top:catalogView().scrollY||0})); }

function formModal(heading, fields, submit, {description='',submitLabel='Lưu'}={}) {
  document.querySelector('.modal-wrap')?.remove();
  const wrap=openModal(`<div class="modal wide"><button class="modal-close" type="button" aria-label="Đóng">×</button><h2>${e(heading)}</h2>${description?`<p class="form-help">${e(description)}</p>`:''}<form class="manage-form">${fields.map(f=>`<label class="${f.type==='checkbox'?'check-field':''}"><span>${e(f.label)}</span>${f.type==='checkbox'?`<input name="${f.key}" type="checkbox" ${f.value?'checked':''}>`:f.options?`<select name="${f.key}">${f.options.map(o=>`<option value="${e(o.value)}" ${String(o.value)===String(f.value)?'selected':''}>${e(o.label)}</option>`).join('')}</select>`:`<input name="${f.key}" type="${f.type||'text'}" ${f.type==='file'?'accept="image/jpeg,image/png,image/webp"':`value="${e(f.value??'')}"`} ${f.required?'required':''} ${f.min!==undefined?`min="${f.min}"`:''} ${f.step?`step="${f.step}"`:''}>`}</label>`).join('')}<p class="form-error" role="alert" hidden></p><button type="submit" class="btn">${e(submitLabel)}</button></form></div>`, {label:e(heading)});
  wrap.querySelector('.modal-close').onclick=()=>closeModal(wrap);
  // Preserve the old rule: a save in flight must not be dismissed.
  wrap.addEventListener('cancel',event=>{if(wrap.querySelector('button[type=submit]')?.disabled)event.preventDefault();});
  wrap.querySelector('form').onsubmit=async ev=>{ev.preventDefault(); const form=ev.currentTarget, values=Object.fromEntries(new FormData(form)); form.querySelector('button[type="submit"]').disabled=true; try { const result=await submit(values); if(result!==null) { closeModal(wrap); toast('Đã lưu thay đổi.'); if(state.page==='locations') {state.branches=await api('/api/catalog/branches'); shell();} await loadPage(); } } catch(err) { const error=form.querySelector('.form-error');error.textContent=err.message;error.hidden=false;error.scrollIntoView({block:'nearest'}); } finally {form.querySelector('button[type="submit"]').disabled=false;} };
}
const f=(key,label,value='',more={})=>({key,label,value,...more});
const textValue=(value,label)=>{const s=String(value||'').trim(); if(!s) throw new Error(`${label} không được để trống.`); return s;};
const branchFields=b=>[...(b?[]:[f('code','Mã chi nhánh','',{required:true})]),f('name','Tên chi nhánh',b?.name,{required:true}),f('address','Địa chỉ',b?.address),f('phone','Điện thoại',b?.phone)];
const tableFields=t=>[f('tableName','Tên bàn',t?.tableName,{required:true}),f('seatingCapacity','Sức chứa',t?.seatingCapacity||2,{type:'number',min:1,required:true}),...(t?[f('status','Trạng thái',t.status,{options:[{value:'EMPTY',label:'Trống'},{value:'SERVING',label:'Đang phục vụ'},{value:'RESERVED',label:'Đã đặt'}]})]:[])];
const categoryFields=c=>[...(c?[]:[f('code','Mã nhóm','',{required:true})]),f('name','Tên nhóm',c?.name,{required:true})];
const stationOptions=[['WOK_STATION','Bếp xào'],['STEAM_STATION','Bếp hấp'],['FRY_STATION','Bếp chiên'],['BAR_STATION','Quầy đồ uống'],['COLD_DISH','Món nguội']].map(([value,label])=>({value,label}));
const productFields=p=>[...(p?[]:[f('code','Mã món','',{required:true})]),f('name','Tên món',p?.name,{required:true}),f('image','Chọn ảnh món (JPG, PNG, WebP; tối đa 5 MB)','',{type:'file',required:!p}),...(p?[]:[f('categoryId','Nhóm món',state.data.categories[0]?.id,{options:state.data.categories.map(c=>({value:c.id,label:c.name}))})]),f('sellingPrice','Giá bán',p?.sellingPrice??0,{type:'number',min:0,step:'any',required:true}),f('costPrice','Giá vốn tham khảo (tùy chọn)',p?.costPrice??'',{type:'number',min:0,step:'any'}),f('stationType','Trạm bếp',p?.stationType||stationOptions[0].value,{options:stationOptions}),f('prepTimeMinutes','Thời gian chế biến (phút)',p?.prepTimeMinutes||10,{type:'number',min:1,required:true}),f('requiresPreparation','Bếp chế biến món này (bỏ chọn với nước đóng chai, tráng miệng phục vụ ngay)',p?.requiresPreparation??true,{type:'checkbox'})];
const ingredientFields=i=>[...(i?[]:[f('code','Mã nguyên liệu','',{required:true})]),f('name','Tên nguyên liệu',i?.name,{required:true}),f('unit','Đơn vị tính',i?.unit||'kg',{required:true}),f('minStock','Nhắc bổ sung khi còn dưới',i?.minStock??0,{type:'number',min:0,step:'any',required:true}),f('safetyStock','Mức dự phòng',i?.safetyStock??0,{type:'number',min:0,step:'any',required:true}),f('shelfLifeDays','Hạn dùng bảo quản (ngày)',i?.shelfLifeDays??0,{type:'number',min:0,required:true})];

async function openRecipe(product) {
  const [recipe,ingredients]=await Promise.all([api(`/api/catalog/products/${product.id}/recipe`),api('/api/inventory/ingredients')]);
  const editable=access(['ADMIN']);
  const options='<option value="">Chọn nguyên liệu</option>'+ingredients.map(i=>`<option value="${i.id}">${e(i.name)} (${e(i.unit)})</option>`).join('');
  const recipeRow=r=>`<div class="recipe-row"><label>Nguyên liệu<select class="recipe-ingredient" ${editable?'':'disabled'}>${options}</select></label><label>Lượng cho 1 suất<input class="recipe-quantity" type="number" min="0.001" step="any" placeholder="Nhập định lượng" value="${e(r?.quantity??'')}" ${editable?'':'disabled'}></label><label>Hao hụt (%)<input class="recipe-waste" type="number" min="0" max="99.9" step="any" value="${e(r?Number((r.wasteRate*100).toFixed(6)):0)}" ${editable?'':'disabled'}></label>${editable?'<button type="button" class="btn text recipe-remove">Xóa</button>':''}<small class="recipe-preview"></small></div>`;
  const wrap=openModal(`<div class="modal wide"><button class="modal-close" type="button" aria-label="Đóng">×</button><h2>Định lượng · ${e(product.name)}</h2><p class="form-help">Định lượng cho <strong>1 suất</strong> · Đơn vị kho · Hao hụt (%)</p>${!ingredients.length?'<p>Chưa có nguyên liệu. Thêm nguyên liệu trong Kho trước khi cấu hình món.</p>':''}<div id="recipe-rows">${recipe.length?recipe.map(recipeRow).join(''):ingredients.length?recipeRow(null):''}</div><p class="form-error" role="alert" hidden></p>${editable&&ingredients.length?`${btn('Thêm nguyên liệu','recipe-add','secondary')} ${btn('Lưu định lượng','recipe-save')}`:''}</div>`, {label:`Định lượng ${product.name}`});
  wrap.querySelectorAll('.recipe-ingredient').forEach((select,index)=>select.value=String(recipe[index]?.ingredientId||''));
  const preview=()=>wrap.querySelectorAll('.recipe-row').forEach(row=>{const i=ingredients.find(i=>i.id===Number(row.querySelector('select').value));const q=Number(row.querySelector('.recipe-quantity').value),w=Number(row.querySelector('.recipe-waste').value);row.querySelector('.recipe-preview').textContent=i&&q>0&&w>=0&&w<100?`Kho cần ${(q/(1-w/100)).toLocaleString('vi-VN',{maximumFractionDigits:3})} ${i.unit} cho mỗi suất, đã tính hao hụt.`:'Chọn nguyên liệu và nhập định lượng thực tế.';});preview();wrap.oninput=preview;wrap.onchange=preview;
  wrap.onclick=async ev=>{
    if(ev.target===wrap||ev.target.closest('.modal-close')){closeModal(wrap);return;}
    if(ev.target.closest('.recipe-remove')){ev.target.closest('.recipe-row').remove();return;}
    if(ev.target.closest('[data-action="recipe-add"]')){wrap.querySelector('#recipe-rows').insertAdjacentHTML('beforeend',recipeRow(null));preview();return;}
    const save=ev.target.closest('[data-action="recipe-save"]');if(!save||save.disabled)return;save.disabled=true;
    try{const items=recipeEntries([...wrap.querySelectorAll('.recipe-row')].map(row=>({ingredientId:row.querySelector('select').value,quantity:row.querySelector('.recipe-quantity').value,wasteRate:Number(row.querySelector('.recipe-waste').value)/100})));await api(`/api/catalog/products/${product.id}/recipe`,{method:'PUT',body:{items}});closeModal(wrap);toast('Đã lưu định lượng. Thực đơn và kho đã được cập nhật.');await loadPage();}
    catch(err){const error=wrap.querySelector('.form-error');error.textContent=err.message;error.hidden=false;}finally{save.disabled=false;}
  };
}

// Details shown in the QR reissue / revoke confirmation.
function qrDetails(id){const table=[...(state.data.qr||[]),...(state.data.tables||[])].find(t=>String(t.id)===String(id));return table?[['Bàn',table.tableName],['Chi nhánh',state.branches?.find(b=>b.id===state.branch)?.name||'—']]:[];}
async function onClick(ev) {
  const target=ev.target.closest('[data-action]'); if(!target||target.disabled||state.loading) return;
  const action=target.dataset.action, id=target.dataset.id;
  if(action==='new-branch'||action==='edit-branch') { if(!access(['ADMIN'])) return; const branch=state.data.branches.find(b=>b.id===Number(id)); formModal(branch?'Sửa chi nhánh':'Thêm chi nhánh',branchFields(branch),async v=>{const body={name:textValue(v.name,'Tên chi nhánh'),address:v.address,phone:v.phone,...(branch?{}:{code:textValue(v.code,'Mã chi nhánh')})};return api(branch?`/api/catalog/branches/${branch.id}`:'/api/catalog/branches',{method:branch?'PATCH':'POST',body});});return; }
  if(action==='new-table'||action==='edit-table') { if(!access(['ADMIN','MANAGER'])) return; const item=state.data.tables.find(t=>t.id===Number(id)); formModal(item?'Sửa bàn':'Thêm bàn',tableFields(item),async v=>api(item?`/api/catalog/branches/${state.branch}/tables/${item.id}`:`/api/catalog/branches/${state.branch}/tables`,{method:item?'PATCH':'POST',body:{tableName:textValue(v.tableName,'Tên bàn'),seatingCapacity:numberField(v.seatingCapacity,'Sức chứa',1),...(item?{status:v.status}:{})}}));return; }
  if(action==='new-category'||action==='edit-category') { if(!access(['ADMIN'])) return; const item=state.data.categories.find(c=>c.id===Number(id)); formModal(item?'Sửa nhóm món':'Thêm nhóm món',categoryFields(item),async v=>api(item?`/api/catalog/categories/${item.id}`:'/api/catalog/categories',{method:item?'PATCH':'POST',body:{name:textValue(v.name,'Tên nhóm'),...(item?{}:{code:textValue(v.code,'Mã nhóm')})}}));return; }
  if(action==='delete-category') {
    if(!access(['ADMIN']))return;
    const item=state.data.categories.find(c=>c.id===Number(id));if(!item)return;
    const count=item._count?.products??state.data.products.filter(p=>p.categoryId===item.id).length;
    if(count){
      const choices=state.data.categories.filter(c=>c.id!==item.id);
      if(!choices.length){toast('Tạo thêm một nhóm món để chuyển các món hiện có trước khi xóa nhóm này.','warning','Chưa thể xóa nhóm món');return;}
      formModal(`Xóa nhóm “${item.name}”`,[f('targetCategoryId','Chuyển toàn bộ món sang nhóm','',{options:[{value:'',label:'Chọn nhóm nhận món'},...choices.map(c=>({value:c.id,label:c.name}))]})],async v=>api(`/api/catalog/categories/${item.id}`,{method:'DELETE',body:{targetCategoryId:numberField(v.targetCategoryId,'Nhóm nhận món',1)}}),{description:`Nhóm có ${count} món, gồm cả món đã ngừng bán. Các món sẽ được chuyển sang nhóm bạn chọn. Nhóm cũ sẽ ẩn khỏi danh mục; lịch sử đơn và hóa đơn vẫn được giữ.`,submitLabel:'Chuyển món và xóa nhóm'});
    }else if(await confirmDialog({title:`Xóa nhóm “${item.name}”?`,message:'Nhóm không có món. Nhóm sẽ ẩn khỏi danh mục; các tham chiếu lịch sử vẫn được giữ.',details:[['Nhóm món',item.name],...(item.code?[['Mã nhóm',item.code]]:[]),['Số món trong nhóm','0']],confirmLabel:'Xóa nhóm',danger:true})){
      const result=await perform(()=>api(`/api/catalog/categories/${item.id}`,{method:'DELETE',body:{}}),'Đã xóa nhóm món.');if(result)await loadPage();
    }
    return;
  }
  if(action==='new-product'||action==='edit-product') { if(!access(['ADMIN'])) return; const item=state.data.products.find(p=>p.id===Number(id)); if(!item&&!state.data.categories.length) return toast('Hãy tạo nhóm món trước.','warning'); formModal(item?'Sửa món':'Thêm món',productFields(item),async v=>{const file=v.image; if(file?.size && (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>5*1024*1024)) throw new Error('Chỉ chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.'); const saved=await api(item?`/api/catalog/products/${item.id}`:'/api/catalog/products',{method:item?'PATCH':'POST',body:{name:textValue(v.name,'Tên món'),sellingPrice:numberField(v.sellingPrice,'Giá bán',0,'any'),costPrice:v.costPrice===''?null:numberField(v.costPrice,'Giá vốn',0,'any'),stationType:v.stationType,prepTimeMinutes:numberField(v.prepTimeMinutes,'Thời gian chế biến',1),requiresPreparation:v.requiresPreparation==='on',...(item?{}:{code:textValue(v.code,'Mã món'),categoryId:numberField(v.categoryId,'Nhóm món',1)})}}); if(file?.size) await uploadProductImage(saved.id,file,state.token); return saved; });return; }
  if(action==='inventory-recipe') {await perform(async()=>{const products=await api('/api/catalog/products');const product=products.find(p=>p.id===Number(id));if(!product)throw Error('Món đã ngừng bán. Mở Thực đơn để quản lý.');await openRecipe(product);});return;}
  if(action==='recipe') { if(!access(['ADMIN','MANAGER','CHEF'])) return; const item=state.data.products.find(p=>p.id===Number(id)); if(item) await perform(()=>openRecipe(item));return; }
  if(action==='toggle-product') { if(!access(['ADMIN'])) return; const item=state.data.products.find(p=>p.id===Number(id)); if(!item||!await confirmDialog({title:item.isActive?'Ngừng bán món?':'Bán lại món?',message:item.isActive?'Món sẽ không còn xuất hiện trong thực đơn đặt món. Các đơn đã nhận không bị thay đổi.':'Món sẽ xuất hiện lại nếu còn đủ nguyên liệu và đã có định lượng.',details:[['Món',item.name],...(item.code?[['Mã món',item.code]]:[]),['Nhóm',item.category?.name||'—'],['Giá bán',money(item.sellingPrice)]],confirmLabel:item.isActive?'Ngừng bán':'Bán lại',danger:item.isActive})) return; const result=await perform(()=>api(`/api/catalog/products/${id}`,{method:'PATCH',body:{isActive:!item.isActive}}),item.isActive?'Đã ngừng bán món.':'Đã bán lại món.'); if(result) loadPage(); return; }
  if(action==='new-ingredient'||action==='edit-ingredient') { if(!access(['ADMIN'])) return; const item=state.data.ingredients.find(i=>i.id===Number(id)); formModal(item?'Thông tin nguyên liệu':'Thêm nguyên liệu',ingredientFields(item),async v=>api(item?`/api/inventory/ingredients/${item.id}/details`:'/api/inventory/ingredients',{method:item?'PATCH':'POST',body:{name:textValue(v.name,'Tên nguyên liệu'),unit:textValue(v.unit,'Đơn vị'),minStock:numberField(v.minStock,'Mức nhắc bổ sung',0,'any'),safetyStock:numberField(v.safetyStock,'Mức dự phòng',0,'any'),shelfLifeDays:numberField(v.shelfLifeDays,'Hạn dùng',0),...(item?{}:{code:textValue(v.code,'Mã nguyên liệu'),currentStock:0})}}),{description:''});return; }
  if(action==='reload') { invalidateReads(); document.querySelector('#data-refresh-notice')?.remove(); return state.page==='kitchen'?refreshKitchen():loadPage(); }
  if(action==='export-revenue') return exportRevenue();
  if(action==='open-inventory-import') { if(!access(['ADMIN']))return; openInventoryImport(); return; }
  if(action==='kitchen-fullscreen') { const root=document.querySelector('.main'); if(!document.fullscreenElement) await root?.requestFullscreen?.(); else await document.exitFullscreen?.(); return; }
  if(action==='qr-view') { const result=await perform(()=>api(`/api/catalog/branches/${state.branch}/tables/${id}/qr`)); if(result) showQrPreview(result); return; }
  if(action==='qr-create'||action==='qr-reissue') { if(!access(['ADMIN','MANAGER'])) return; if(action==='qr-reissue'&&!await confirmDialog({title:'Cấp mã QR mới?',message:'Mã QR đang in sẽ hết hiệu lực ngay sau khi cấp mã mới. Hãy in và thay mã tại bàn.',details:qrDetails(id),confirmLabel:'Cấp mã mới',danger:true})) return; const result=await perform(()=>api(`/api/catalog/branches/${state.branch}/tables/${id}/qr${action==='qr-reissue'?'/reissue':''}`,{method:'POST'}),action==='qr-reissue'?'Đã cấp lại QR.':'Đã tạo mã QR cố định.'); if(result){showQrPreview(result);loadPage();} return; }
  if(action==='qr-revoke') { if(!access(['ADMIN','MANAGER'])||!await confirmDialog({title:'Khóa mã QR?',message:'Khách sẽ không thể mở thực đơn từ mã QR hiện tại. Bạn có thể cấp mã mới sau đó.',details:qrDetails(id),confirmLabel:'Khóa QR',danger:true})) return; const result=await perform(()=>api(`/api/catalog/branches/${state.branch}/tables/${id}/qr`,{method:'DELETE'}),'Đã khóa QR.'); if(result) loadPage(); return; }
  if(action==='goto-backups' && canAdminister(state.user)) return goTo('backups');
  if(action==='goto-orders') return goTo('orders');
  if(action==='select-product') { const select=document.querySelector('#product-select'); if(select) select.value=id; document.querySelectorAll('.product-choice').forEach(card=>card.classList.toggle('selected',card.dataset.id===id)); return; }
  if(action==='add-item') { const id=Number(document.querySelector('#product-select').value), qty=Number(document.querySelector('#qty').value), p=state.data.products.find(x=>x.id===id && x.isActive); if(!p||p.canOrder===false||!Number.isInteger(qty)||qty<1) return toast('Chọn món và số lượng hợp lệ.','warning'); const note=document.querySelector('#item-note').value.trim(); state.tableId=document.querySelector('#table-id').value; state.cart.push({productId:id,name:p.name,price:p.sellingPrice,quantity:qty,note}); return updateTakeawayCart(); }
  if(action==='remove-item') { state.cart.splice(Number(target.dataset.index),1); return updateTakeawayCart(); }
  if(action==='create-order') { if(!state.cart.length) return; const tableId=Number(document.querySelector('#table-id').value)||undefined; const order={id:crypto.randomUUID(),userId:state.user.id,branchId:state.branch,...(tableId?{tableId}:{}),items:state.cart.map(({productId,price,quantity,note})=>({productId,price,quantity,note}))}; busy(true); try { if(navigator.onLine===false) throw new TypeError('Mất kết nối'); await api('/api/orders',{method:'POST',body:order}); state.cart=[]; state.tableId=''; toast('Đơn hàng đã được ghi nhận.',false,'Đã tạo đơn hàng'); updateTakeawayCart(); try{await refreshCounterOrders(order.branchId);}catch{toast('Chưa cập nhật được danh sách đơn; nhấn Làm mới để tải lại.','warning','Đã tạo đơn hàng');} } catch(err) { if(!(err instanceof ApiError) && err instanceof TypeError) { try { const queue=readQueue(localStorage); saveQueue(localStorage,[...queue,order]); state.cart=[]; state.tableId=''; toast('Đơn sẽ được đồng bộ khi có mạng.','info','Đã lưu đơn trên máy'); ordersPage(); } catch(storageError) { toast(storageError.message,true,'Không thể lưu đơn offline'); } } else toast(err.message,true); } finally { busy(false);updateTakeawayCart(); } return; }
  if(action==='sync-orders') { const queue=readQueue(localStorage), pending=pendingFor(queue,state.user.id,state.branch).slice(0,100); if(!pending.length) return; const result=await perform(()=>api('/api/orders/sync-offline',{method:'POST',body:{orders:pending.map(({userId,error,...order})=>order)}})); if(result) { saveQueue(localStorage,applySyncResults(queue,result.details||[])); toast(`Đồng bộ ${result.syncedCount||0} đơn, ${result.duplicateCount||0} đơn đã tồn tại, ${result.failedCount||0} đơn lỗi.`,result.failedCount?'warning':false,result.failedCount?'Đồng bộ chưa hoàn tất':'Đồng bộ đơn thành công'); loadPage(); } return; }
  if(action==='remove-pending') { const queued=readQueue(localStorage).find(o=>o.id===id&&o.userId===state.user.id); if(!await confirmDialog({title:'Xóa đơn chờ đồng bộ?',message:'Đơn này sẽ bị xóa khỏi hàng đợi trên trình duyệt hiện tại.',details:queued?[['Số món',String(queued.items.reduce((sum,item)=>sum+item.quantity,0))],['Tạm tính',money(queued.items.reduce((sum,item)=>sum+item.price*item.quantity,0))]]:[],confirmLabel:'Xóa đơn',danger:true})) return; saveQueue(localStorage,readQueue(localStorage).filter(o=>o.id!==id || o.userId!==state.user.id)); return ordersPage(); }
  if(action==='receipt') return perform(()=>openReceipt(api,target.dataset.session?'session':'order',target.dataset.session||id));
  if(action==='pay') { const method=document.getElementById(`pay-${id}`).value; if(method==='QR_BANKING'){const payment=await perform(()=>api(`/api/payments/vnpay/orders/${id}`,{method:'POST',body:{}}));if(payment){closeVnpayPayment?.();closeVnpayPayment=showVnpayPayment(payment,api,async()=>{invalidateReads();await loadPage();await openReceipt(api,'order',id);});}return;} const paying=state.data.orders?.find(o=>String(o.id)===String(id)); if(!await confirmDialog({title:'Xác nhận thanh toán?',message:'Chỉ xác nhận khi đã nhận đủ tiền từ khách.',details:paying?[['Mã đơn',paying.orderCode],['Số tiền',money(paying.finalAmount)],['Phương thức',{CASH:'Tiền mặt',POS_CARD:'Thẻ POS'}[method]||method]]:[],confirmLabel:'Đã nhận tiền'})) return; const result=await perform(()=>api(`/api/orders/${id}/pay`,{method:'POST',body:{paymentMethod:method}}),'Thanh toán thành công.'); if(result){await loadPage();await openReceipt(api,'order',id);} return; }
  if(action==='optimize') { const result=await perform(()=>api('/api/kds/batches/optimize',{method:'POST',body:{branchId:state.branch}}),'Đã gom mẻ chế biến.'); if(result) await refreshKitchen(); return; }
  if(action==='batch-cooking'||action==='batch-done') { const status=action==='batch-cooking'?'COOKING':'COMPLETED'; const kitchenBatch=(state.data.batches||[]).find(b=>String(b.id)===String(id)); const batchDetails=kitchenBatch?[['Mẻ',kitchenBatch.batchCode||'#'+kitchenBatch.id],['Món',kitchenBatch.product?.name||'—'],['Số lượng',String(kitchenBatch.totalQuantity??'—')]]:[]; if(action==='batch-cooking'&&ev.target.closest('[data-stale="true"]')&&!await confirmDialog({title:'Mẻ đang chờ lâu',message:'Mẻ đã chờ trên 60 phút. Bạn đã xác minh với nhân viên và muốn tiếp tục chế biến?',details:batchDetails,confirmLabel:'Tiếp tục chế biến',tone:'warning'})) return; if(action==='batch-done'&&!await confirmDialog({title:'Hoàn tất mẻ chế biến?',message:'Xác nhận toàn bộ món trong mẻ đã làm xong và sẵn sàng để nhân viên mang ra.',details:batchDetails,confirmLabel:'Đánh dấu hoàn tất'})) return; const result=await perform(()=>api(`/api/kds/batches/${id}/status`,{method:'PATCH',body:{status}}),status==='COOKING'?'Đã bắt đầu chế biến.':'Đã hoàn thành món.'); if(result) await refreshKitchen(); return; }
if(action==='goto-forecast'||action==='goto-catalog') { goTo(action==='goto-forecast'?'forecast':'catalog');return; }
if(action==='receive-stock'||action==='adjust-stock') {
  const ingredient=state.data.ingredients.find(i=>i.id===Number(id));if(!ingredient||!access(['ADMIN']))return;
  const planId=Number(target.dataset.plan)||undefined,plan=state.data.plan?.find(p=>p.id===planId),receiving=action==='receive-stock';
  const remaining=plan?Math.max(0,plan.suggestedOrderQty-(plan.receivedQuantity||0)):null,requestId=crypto.randomUUID();
  formModal(`${receiving?'Nhập hàng':'Cập nhật theo số đếm'} · ${ingredient.name}`,[f('quantity',receiving?`Số lượng vừa nhận (${ingredient.unit})`:`Tổng số đang có (${ingredient.unit})`,'',{type:'number',min:receiving?0.001:0,step:'0.001',required:true}),f('reason',receiving?'Ghi chú hoặc mã phiếu giao hàng':'Ghi chú kiểm đếm (ghi “khớp” nếu không lệch)','',{required:true})],async values=>{
    const quantity=numberField(values.quantity,'Số lượng',receiving?0.001:0,'any');
    if(remaining!==null&&quantity>remaining)throw Error(`Đề xuất còn ${remaining} ${ingredient.unit} chưa nhận.`);
    return api(`/api/inventory/ingredients/${id}${receiving?'/receive':''}`,{method:receiving?'POST':'PATCH',body:receiving?{quantity,reason:textValue(values.reason,'Ghi chú'),planId,requestId}:{currentStock:quantity,reason:textValue(values.reason,'Lý do')}});
  },{description:receiving?`Nhập phần hàng mới vừa giao; hệ thống sẽ cộng số này vào kho. Đang có ${ingredient.currentStock} ${ingredient.unit}, trong đó ${ingredient.committedStock} ${ingredient.unit} đã giữ cho đơn chưa thanh toán.${remaining!==null?` Đề xuất còn ${remaining} ${ingredient.unit} chưa nhận.`:''}`:`Đếm toàn bộ lượng đang có rồi nhập tổng. Hệ thống sẽ thay số cũ (${ingredient.currentStock} ${ingredient.unit}), không cộng số mới vào. Đơn chưa thanh toán đang cần ${ingredient.committedStock} ${ingredient.unit}, nên không thể ghi tổng thấp hơn lượng này.`,submitLabel:receiving?'Cộng hàng vào kho':'Lưu số đếm'});return;
}
  if(action==='ai-plan') {
    const selected=document.querySelector('#forecast-date').value,day=state.forecastResultDate,branch=state.branch;
    if(!day||selected!==day||state.forecastResultBranch!==branch)return toast('Ngày hoặc chi nhánh đã đổi. Hãy ước tính lại nhu cầu trước khi lập dự trù.','warning');
    if(!forecastCanPlan(state.data.forecast))return toast('Bản xem thử không dùng để lập dự trù. Chọn dữ liệu vận hành rồi ước tính lại.','warning');
    const forecastRunId=state.data.forecast?.[0]?.runId;
    if(!forecastRunId||state.data.forecast.some(row=>row.runId!==forecastRunId))return toast('Hãy chạy lại dự báo để lập dự trù từ đúng kết quả đang xem.','warning');
    const plan=await perform(()=>api('/api/inventory/plan',{method:'POST',body:{targetDate:day,branchId:branch,forecastRunId}}));
    if(plan&&state.branch===branch)showAiActionResult('Dự trù nguyên liệu cho '+day,'Kho chung · Nhu cầu chi nhánh đang chọn',ingredientPlanMarkup(plan),()=>{state.date=day;goTo('inventory');},'Mở kho để xem và duyệt');return;
  }
  if(action==='ai-prepare-combos') {
    const baskets=state.aiAnalysis?.baskets,branch=state.branch;if(!baskets||baskets.branchId!==branch)return toast('Hãy phân tích lại cho chi nhánh đang chọn.','warning');if(document.querySelector('#basket-from').value!==baskets.from||document.querySelector('#basket-to').value!==baskets.to)return toast('Khoảng ngày đã đổi. Hãy tìm lại nhóm món trước khi chuẩn bị combo.','warning');
    if(!await confirmDialog({title:'Chuẩn bị đề xuất combo?',message:'Lưu bộ dữ liệu hóa đơn từ '+baskets.from+' đến '+baskets.to+' để tạo đề xuất. Combo chỉ bán cho khách sau khi quản trị viên đặt giá và duyệt.',confirmLabel:'Chuẩn bị đề xuất'}))return;
    const result=await perform(()=>api('/api/fp-pipeline/refine?page=1',{method:'POST',body:{branchId:branch,from:baskets.from,to:baskets.to}}));
    if(result&&state.branch===branch){pipelineViews.clear();await goTo(access(['ADMIN'])?'combos':'pipeline');toast(access(['ADMIN'])?'Nhập giá ưu đãi rồi duyệt combo muốn bán.':'Chuyển quản trị viên duyệt giá trước khi bán.',false,'Đã lưu bộ dữ liệu combo');}return;
  }
  if(action==='plan') { state.date=document.querySelector('#plan-date').value; if(!state.date) return toast('Chọn ngày hợp lệ.','warning'); const result=await perform(()=>api('/api/inventory/plan',{method:'POST',body:{targetDate:state.date,branchId:state.branch}}),'Đã lập kế hoạch nguyên liệu.'); if(result) await loadPage(); return; }
  if(action==='approve') { const result=await perform(()=>api(`/api/inventory/plan/${id}/approve`,{method:'POST'}),'Đã duyệt kế hoạch.'); if(result) await loadPage(); return; }
  if(action==='analyze-baskets') {
    captureAiInputs();const ai=state.aiAnalysis, branch=state.branch;
    ai.basketError='';const result=await perform(async()=>{try{return await api('/api/forecast/baskets',{method:'POST',body:{branchId:branch,from:ai.from,to:ai.to}});}catch(error){ai.basketError=error.message;throw error;}});
    if(result)ai.baskets=result;if(state.page==='forecast'&&state.branch===branch&&state.aiAnalysis===ai)forecast();return;
  }
  if(action==='run-forecast') {captureAiInputs();const day=document.querySelector('#forecast-date').value,branch=state.branch,token=state.token,scope=document.querySelector('#forecast-scope').value;if(!day)return toast('Chọn ngày hợp lệ.','warning');state.date=day;const result=await perform(()=>api('/api/forecast/daily',{method:'POST',body:{targetDate:day,branchId:branch,dataScope:scope}}),scope==='DEMO'?'Đã tạo bản xem thử mô phỏng.':'Đã ước tính nhu cầu từ hóa đơn thật.');if(result&&state.branch===branch&&state.token===token&&state.page==='forecast'&&(state.forecastScope||'REAL')===scope){state.data.forecast=result;state.forecastResultDate=day;state.forecastResultBranch=branch;state.forecastResultScope=scope;forecast();}return;}
  if(action==='login') { const username=document.querySelector('#username').value.trim(), password=document.querySelector('#password').value; if(!username||!password) return toast('Nhập tài khoản và mật khẩu.','warning'); const result=await perform(()=>authenticatorLogin(api,username,password)); if(result){ state.token=result.token;state.user=result.user; try { const profile=await api('/api/auth/profile'); state.user={...state.user,...profile}; } catch {} state.branch=state.user.branchId || state.branches.find(b=>b.id===state.branch)?.id || state.branches[0]?.id || 1;localStorage.setItem('dusko_branch',state.branch);sessionStorage.setItem('dusko_token',result.token);sessionStorage.setItem('dusko_user',JSON.stringify(state.user)); document.querySelector('.modal-wrap')?.close(); shell(); loadPage();} return; }
  if(action==='mfa-settings')return reconfigureAuthenticator(api,()=>{signOut();toast('Hãy đăng nhập lại bằng mã mới.',false,'Đã đổi Authenticator');});
  if(action==='password') return passwordDialog(api,()=>{signOut();toast('Vui lòng đăng nhập lại bằng mật khẩu mới.',false,'Đã đổi mật khẩu');});
  if(action==='logout') signOut();
}
function signOut(message='') { clearBackupMonitor(); startSeq++; closeVnpayPayment?.(); stopLive?.(); stopLive=null; invalidateReads(); pipelineViews.clear(); state.token='';state.user=null;state.cart=[];state.data={};sessionStorage.removeItem('dusko_token');sessionStorage.removeItem('dusko_user');state.pageLoadSeq++;showEntry(typeof message==='string'?message:''); }
function loginPanel() { document.querySelector('.avatar')?.remove(); if(state.user) document.querySelector('.top-actions')?.insertAdjacentHTML('beforeend',`<details class="account-menu user-chip"><summary aria-label="Tài khoản"><span class="avatar" aria-hidden="true">${e(initials(state.user.fullName))}</span><span class="user-chip-text"><strong>${e(state.user.fullName)}</strong><small>${e(ROLE_LABELS[state.user.role]||state.user.role)}</small></span></summary><div><strong>${e(state.user.fullName)}</strong><small>${e(ROLE_LABELS[state.user.role]||state.user.role)}</small>${canAdminister(state.user)?btn('Authenticator','mfa-settings','text'):''}${btn('Đổi mật khẩu','password','text')}${btn('Đăng xuất','logout','text')}</div></details>`); }
function showEntry(message='') {
  serviceWorkspace?.destroy();serviceWorkspace=null;
  mountLogin(app,{message,submit:async(username,password)=>{
    const progress=text=>{const status=app.querySelector('.entry-error');if(status){status.dataset.kind='progress';status.textContent=text;}};
    let result=await authenticatorLogin(api,username,password,progress);
    const accept=async session=>{if(!session?.token||!session.user)throw Error('Máy chủ chưa trả về phiên đăng nhập hợp lệ. Vui lòng thử lại.');state.token=session.token;state.user=session.user;await api('/api/auth/profile');};
    try{await accept(result);}catch(error){
      state.token='';state.user=null;
      if(error.status!==401||!result.usedTrustedDevice)throw error;
      clearTrustedDevice(username);progress('Phiên thiết bị đã lưu không còn phù hợp. Đang yêu cầu xác thực Authenticator lại.');
      result=await authenticatorLogin(api,username,password,progress);
      try{await accept(result);}catch(retryError){state.token='';state.user=null;throw retryError;}
    }
    sessionStorage.setItem('dusko_token',result.token);sessionStorage.setItem('dusko_user',JSON.stringify(result.user));
    await start();
  }});
}
// One delegated listener keeps controls working after each page is rendered.
document.addEventListener('click', onClick);
document.addEventListener('change',async ev=>{ if(ev.target.id==='kitchen-status') { state.kitchenStatus=ev.target.value; updateKitchenLive(); } if(ev.target.id==='kitchen-station') { state.kitchenStation=ev.target.value; updateKitchenLive(); } if(ev.target.id==='plan-date') { state.date=ev.target.value; loadPage(); } });
window.addEventListener('online',()=>{ if(state.user && state.page==='orders' && pendingFor(readQueue(localStorage),state.user.id,state.branch).length) toast('Bạn có thể đồng bộ đơn đang chờ.','info','Đã có mạng'); });
setInterval(()=>{ document.querySelectorAll('[data-kitchen-time]').forEach(el=>{el.textContent=kitchenAgeText(Math.max(0,Date.now()-new Date(el.dataset.kitchenTime).getTime()));}); },1000);
let kitchenRefreshId = 0;
async function refreshKitchen(strict = false, initialBatches) {
  const branch = state.branch, token = state.token, pageLoad = state.pageLoadSeq;
  const refreshId = ++kitchenRefreshId;
  const current = () => state.page === 'kitchen' && branch === state.branch &&
    token === state.token && pageLoad === state.pageLoadSeq && refreshId === kitchenRefreshId;
  try {
    const batches = initialBatches ?? await api(`/api/kds/batches?branchId=${branch}`, { cache: 'no-store' });
    const [schedule,dispatch] = await Promise.all([readKitchenSchedule(api, branch),readDispatchStatus(api,branch)]);
    if (!current()) return;
    state.data.batches = batches;
    state.data.kitchenSchedule = schedule;state.data.kitchenDispatch=dispatch;
    state.kitchenLastUpdated = new Date();
    state.kitchenError=null;
    updateKitchenLive();
  } catch (error) {
    if (!current()) return;
    state.data.kitchenSchedule = null;
    state.kitchenError=error.message;
    updateKitchenLive();
    if (strict) throw error;
    toast(error.message, true, 'Không thể cập nhật màn hình bếp');
  }
}
setInterval(async()=>{ if(state.page!=='kitchen'||!state.token||state.loading||document.hidden) return; await refreshKitchen(); },15000);
async function start() {
  const seq=++startSeq, token=state.token;
  stopLive?.();stopLive=null;invalidateReads();
  if(!state.user||!token){showEntry();return;}
  app.innerHTML='<div class="loading" role="status">DUSKO · Đang tải không gian làm việc…</div>';
  let revision;
  try {
    if(readBackupMonitor()){state.page='backups';shell();serviceWorkspace=mountBackupAdmin({root:document.querySelector('#page'),request:api,onAuthError:signOut});await serviceWorkspace.ready;return;}
    let data;
    try { data=await api(`/api/bootstrap?page=${state.page}&branchId=${state.branch}&targetDate=${state.date}`,{cache:'no-store'}); }
    catch(error) {
      if(error.status!==404)throw error;
      const [branches,profile]=await Promise.all([api('/api/catalog/branches'),api('/api/auth/profile')]);
      const user={...state.user,...profile};
      data={branches,user,branchId:user.role==='ADMIN'?(branches.some(b=>b.id===state.branch)?state.branch:branches[0]?.id):user.branchId,resources:{}};
    }
    if(seq!==startSeq||token!==state.token)return;
    state.user=data.user;state.branches=data.branches;state.branch=data.branchId;
    state.page=data.page||state.page;revision=data.revision;
    sessionStorage.setItem('dusko_user',JSON.stringify(data.user));
    localStorage.setItem('dusko_branch',state.branch);
    for(const [path,value] of Object.entries(data.resources))startupReads.set(`${token}:${path}`,value);
    shell();history.replaceState({page:state.page,backupId:state.backupId},'',pageUrl());await loadPage();
    if(seq!==startSeq||token!==state.token)return;
    stopLive=watchChanges((path,options)=>api(path,options),async message=>{
      if(token!==state.token)throw Error('login');
      if(message?.revision!==undefined&&message.revision===revision)return;
      expireLiveReads();
      if(message?.type==='event')notifyLiveEvent(message);
      if(state.page==='kitchen'){if(state.loading)throw Error('busy');await refreshKitchen(true);}
      else if(state.page==='combos'){if(state.loading)throw Error('busy');await document.querySelector('#combo-approval')?.refreshLive?.();}
      else showDataNotice();
      revision=message?.revision;
    }, '/api/live', {onEvent:async message=>{
      if(token!==state.token)throw Error('login');
      if(message.action==='kds.schedule.updated' && state.page!=='kitchen')return;
      if(message?.revision!==undefined&&message.revision===revision)return;
      expireLiveReads();
      notifyLiveEvent(message);
      if(state.page==='kitchen'){if(state.loading)throw Error('busy');await refreshKitchen(true);}
      else if(state.page==='combos'){if(state.loading)throw Error('busy');await document.querySelector('#combo-approval')?.refreshLive?.();}
      else showDataNotice();
      revision=message?.revision;
    }});
  } catch(error) {
    if(seq!==startSeq||token!==state.token)return;
    if(error.status===401){signOut(error.message||'Phiên đăng nhập chưa được chấp nhận. Vui lòng đăng nhập lại.');return;}
    app.innerHTML=`<div class="loading" role="alert">${e(error.message)} <button id="startup-retry" class="btn">Thử lại</button><button id="startup-logout" class="btn">Đăng xuất</button></div>`;
    document.querySelector('#startup-retry').onclick=start;
    document.querySelector('#startup-logout').onclick=signOut;
  }
}
start();
}

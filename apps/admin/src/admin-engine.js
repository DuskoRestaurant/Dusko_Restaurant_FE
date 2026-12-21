import '@dusko/features/service/operational-notices.css';
import {forecastCanPlan} from './forecast-quality.js';
import {readDispatchStatus} from '@dusko/features/kitchen/kitchen-dispatch.js';
import '@dusko/ui/components/admin-components.js';
import './catalog-manager.css';
import {businessExcelDate} from '@dusko/core/business-time.js';
import {effectiveRoles,hasRole,canAdminister} from '@dusko/core/permissions.js';
// Receipt manager stylesheet (the React receipts page), imported here to keep the cascade order.
import '@dusko/features/receipt/ReceiptManager.jsx';
import '@dusko/ui/styles/tokens.css';
import {authenticatorLogin,reconfigureAuthenticator,clearTrustedDevice} from '@dusko/features/auth/mfa-login.js';
import { createElement } from 'react';
import {openReceipt} from '@dusko/features/receipt/receipt.jsx';
import { showVnpayPayment } from '@dusko/features/service/vnpay-payment.jsx';
import { approvalPinDialog, passwordDialog } from '@dusko/features/auth/accounts.js';
import '@dusko/features/auth/accounts.css';
// Stylesheets used by the React combo page, imported here to keep the cascade order.
import '@dusko/ui/components/confirm-dialog.js';
import { canAccessManagement as canAccessManagementFn } from '@dusko/core/management-access.js';
import { readBackupMonitor, clearBackupMonitor } from './backup-monitor.js';
import { watchChanges } from '@dusko/core/live-updates.js';
import { sharedToast } from '@dusko/ui/components/toast.js';
import './fp-pipeline.css';
// Sign-in page styles (the page itself is React, LoginPage.jsx); imported here to keep the cascade order.
import '@dusko/features/auth/app-entry.css';
import './style.css';
import './offline.css';
import './management.css';
import './management-workflows.css';
import { request, uploadProductImage, ApiError, money, number, dateTime, tomorrow } from '@dusko/core/api.js';
import { readQueue, saveQueue, pendingFor, applySyncResults } from './offline.js';
import { numberField } from './management.js';
// Stylesheets of the React service and kitchen pages, imported here to keep the cascade order.
import '@dusko/features/service/service-styles.js';
import { confirmDialog } from '@dusko/ui/components/confirm-dialog.js';
import { showQrPreview } from '@dusko/features/service/qr-preview.jsx';
import '@dusko/ui/styles/font.css';
import './forecast.css';
import '@dusko/features/kitchen/kitchen-view.js';
import { readKitchenSchedule } from '@dusko/features/kitchen/kitchen-scheduling.js';
import { createReadCache } from '@dusko/core/read-cache.js';
import '@dusko/ui/components/module-kit.js';
import '@dusko/ui/styles/foundation.css';
import './backup-status.css';
import '@dusko/ui/components/admin-components.css';
import '@dusko/ui/components/module-polish.css';
// After the stylesheets above, so the dialogs' imports keep the cascade order.
import { IngredientPlan, openAiActionDialog, openFormDialog, openInventoryImportDialog, openRecipeDialog } from './dialogs.jsx';

// Page engine of the management console: state, data reads, page renderers and actions.
// The React shell (AdminApp.jsx) draws the frame (sign-in, header, sidebar, notices) and gives the
// engine a `ui` to talk to it; ui.page(name) shows the React page of that name inside #page.
export function createAdminEngine(ui) {
let serviceWorkspace; // the backup page registers { showDetail } while it is shown
let backupInit={};
const catalogViews=new Map();
const catalogView=()=>{const key=state.user?.id+':'+state.branch;if(!catalogViews.has(key))catalogViews.set(key,{});return catalogViews.get(key);};
function readSessionUser() { try { return JSON.parse(sessionStorage.getItem('dusko_user') || 'null'); } catch { sessionStorage.removeItem('dusko_user'); return null; } }
const state = { page: new URLSearchParams(location.search).get('page') || 'overview', backupId: new URLSearchParams(location.search).get('backup') || null, detailId: new URLSearchParams(location.search).get('id') || null, pageLoadSeq: 0, branch: Number(localStorage.getItem('dusko_branch') || 1), token: sessionStorage.getItem('dusko_token') || '', user: readSessionUser(), branches: [], data: {}, cart: [], tableId: '', date: tomorrow(), status: '', loading: false, kitchenStatus:'ALL', kitchenStation:'ALL', kitchenLastUpdated:null, kitchenError:null, ordersTab:'tables' };
const nav = [ ['overview','Tổng quan','◫'], ['orders','Phục vụ & thu ngân','▤'], ['receipts','Hóa đơn','▤'], ['kitchen','Màn hình bếp','◈'], ['inventory','Kho hiện tại','▦'], ['forecast','Dự báo AI','✧'], ['combos','Combo','◇'], ['pipeline','Luồng FP-Growth','◇'], ['analytics','Phân tích món','◉'], ['locations','Chi nhánh & bàn','▥'], ['catalog','Thực đơn','◧'], ['users','Tài khoản','◉'], ['customers','Khách hàng','◎'], ['tiers','Hạng thành viên','◆'], ['promotions','Khuyến mãi','%'], ['settings','Cấu hình chi nhánh','⚙'], ['backups','Sao lưu dữ liệu','▦'] ];
const pages = { ADMIN: nav.map(x=>x[0]), MANAGER: ['overview','orders','receipts','kitchen','inventory','forecast','pipeline','analytics','locations','catalog','customers','combos','settings'] };
// Split lock (user decision 2026-10-25): management is ADMIN/MANAGER only.
// CASHIER/WAITER/CHEF work in staff-app; BE operational APIs stay open to
// them (staff-app needs them), so this is a frontend-app lock, not an API lock.
// Effective roles include UserRole extras from /api/auth/profile when present.
const canAccessManagement = () => canAccessManagementFn(state.user);
const allowedPages = () => [...new Set(effectiveRoles(state.user).flatMap(role=>pages[role]||[]))];
const defaultPage = () => allowedPages()[0] || 'overview';
// Header and toolbar buttons get an icon chosen from their action (refresh, add, export…).
const access = roles => !roles || !!state.user && hasRole(state.user,roles);

function showDataNotice(text = 'Cập nhật để xem thay đổi.', tone = 'info', heading = 'Có dữ liệu mới') {
  if (state.token && ui.isShell()) ui.dataNotice({ text, tone, heading });
}
// Pages whose data is re-read and redrawn in place on a change: no banner, no spinner, focus kept.
const QUIET_PAGES = ['overview', 'orders', 'inventory', 'locations', 'catalog', 'customers', 'tiers'];
const reads = createReadCache({
  // Only real changes count; pages that can refresh in place do so quietly, others offer the notice.
  onRefresh: (_key, { changed = true } = {}) => { if (!changed) return; if (QUIET_PAGES.includes(state.page)) refreshInPlace(); else showDataNotice(); },
  onError: error => { if (error.status === 401) signOut(); else if (error.status === 403) { invalidateReads(); loadPage(); } else showDataNotice('Nhấn cập nhật để thử lại.', 'danger', 'Chưa cập nhật được dữ liệu'); },
});
const pipelineViews = new Map();
// Reload of the open React page on a live update (the combo page registers it).
let liveRefresh = null;
const pipelineView = () => { const key=`${state.token}:${state.branch}`; if(!pipelineViews.has(key))pipelineViews.set(key,{}); return pipelineViews.get(key); };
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
// React keeps its own props on the element it rendered; a button's own disabled prop wins when work ends.
const reactProps=element=>{const key=Object.keys(element).find(name=>name.startsWith('__reactProps$'));return key?element[key]:null;};
function busy(value) {
  state.loading=value;
  if(value){
    const active=document.activeElement;
    busyControls=[...document.querySelectorAll('button[data-action]')].map(button=>({button,active:button===active}));
    busyControls.forEach(({button,active})=>{button.disabled=true;if(active)ui.busy(button);});
  }else{busyControls.forEach(({button,active})=>{button.disabled=Boolean(reactProps(button)?.disabled);if(active)ui.busy(null);});busyControls=[];}
}
async function perform(work, success) { try { busy(true); const result=await work(); if(success) toast(success); return result; } catch(err) { toast(err.message, true); return null; } finally { busy(false); } }

// Recent live notices for the header bell; the shell keeps the newest eight in memory.
function rememberNotice(title,message){ ui.notice({title,message,at:new Date()}); }
function shell() {
  if(!state.token||!state.user){showEntry();return;}
  serviceWorkspace=null;
  if(!canAccessManagement()){ ui.show('denied'); return; }
  if(!allowedPages().includes(state.page)) state.page=defaultPage();
  ui.show('shell');
}
// Client-side navigation: keep the shell mounted, update the active item,
// push the URL (back/forward work) and scroll only the content to the top.
// Detail views of other modules use &id= (customers, promotions…).
function pageUrl(page=state.page,backupId=state.backupId,detailId=state.detailId){const params=new URLSearchParams(location.search);params.set('page',page);if(page==='backups'&&backupId)params.set('backup',backupId);else params.delete('backup');if(page!=='backups'&&detailId)params.set('id',detailId);else params.delete('id');return '?'+params.toString()+location.hash;}
function syncShell(){
  if(!ui.isShell())return false;
  ui.update();
  ui.setNavigation(false);
  return true;
}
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
// Every page is a React component (pages/*.jsx) that reads the engine state; the shell renders it inside #page.
function showPage(name) { ui.page(name); }
async function loadPage() {
  if(state.page==='catalog'&&document.querySelector('#menu-admin'))catalogView().scrollY=window.scrollY;
  const loadSeq=++state.pageLoadSeq,perfStart=performance.now();
  serviceWorkspace=null;
  if(!state.token || !state.user) { showEntry(); return; }
  if(!canAccessManagement()) { shell(); return; }
  if(!allowedPages().includes(state.page)) { state.page=defaultPage(); shell(); }
  const requestedPage=state.page, requestedBranch=state.branch, requestedToken=state.token;
  const stillCurrent=()=>loadSeq===state.pageLoadSeq&&requestedPage===state.page&&requestedBranch===state.branch&&requestedToken===state.token;
  ui.dataNotice(null);state.pageError=null;showPage('loading');
  try {
    if(['overview','orders','inventory','locations','catalog'].includes(requestedPage)) {
      const path=`/api/workspace?module=${requestedPage}&branchId=${requestedBranch}${requestedPage==='inventory'?`&targetDate=${state.date}`:''}`;
      const [data,tables]=await Promise.all([workspaceRead(path,requestedPage,requestedBranch),requestedPage==='overview'?overviewTables(requestedBranch):null]);
      if(!stillCurrent())return;
      state.data=requestedPage==='overview'?{...data,tables}:data;
      if(requestedPage==='locations')state.branches=data.branches;
      ({overview,orders:ordersPage,inventory,locations,catalog})[requestedPage]();
    }
    if(requestedPage==='receipts') showPage('receipts');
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
    if(requestedPage==='backups') { const inFlight=backupSnapshot?.token===requestedToken&&backupSnapshot.pending&&!backupSnapshot.data?await backupSnapshot.pending:null; if(!stillCurrent())return; const fresh=inFlight||(backupSnapshot?.token===requestedToken&&backupSnapshot.data&&Date.now()-backupSnapshot.at<3000?backupSnapshot.data:null); const snapshot=fresh||(backupSnapshot?.token===requestedToken&&backupSnapshot.data&&Date.now()-backupSnapshot.at<60000?backupSnapshot.data:null); backupInit={initialFresh:Boolean(fresh),canCreate:state.user.role==='ADMIN',onAuthError:signOut,initialData:snapshot,detailId:state.backupId,onData:data=>{backupSnapshot={token:requestedToken,data,at:Date.now()};},onDetail:id=>{if(state.page!=='backups'||state.backupId===id)return;state.backupId=id;history.pushState({page:'backups',backupId:id},'',pageUrl());window.scrollTo({top:0});}}; showPage('backups'); }
    if(requestedPage==='users'){showPage('users');}
    if(['customers','tiers','promotions'].includes(requestedPage)){const data=await customerPageData(requestedPage,requestedBranch);if(!stillCurrent())return;state.data=data;showPage(requestedPage);}
    if(requestedPage==='combos')showPage('combos');
    if(requestedPage==='settings')showPage('settings');
    if(requestedPage==='pipeline')showPage('pipeline');
    if(requestedPage==='analytics') { const products=await api('/api/analytics/recipe-cost'); if(!stillCurrent())return; state.data.products=products; analytics(); }


    if(stillCurrent())markPageTiming(requestedPage,perfStart);
  } catch(err) { if(!stillCurrent())return; if(err.status===401) { signOut(); toast('Vui lòng đăng nhập lại để tiếp tục.','warning','Phiên đăng nhập đã hết hạn'); return; } state.pageError=err.message;showPage('error');}
}
// performance.measure entries "dusko:page:<page>"; set localStorage.dusko_perf=1 to log them.
// Khách hàng / Hạng thành viên / Khuyến mãi (pages/CustomerPages.jsx).
let promotionFilter={search:'',type:'',isActive:''};
const loadPromotionOptions=async(branch=state.branch)=>{const [tiers,products,categories]=await Promise.all([api(`/api/customer-tiers?branchId=${branch}`),api('/api/catalog/products'),api('/api/catalog/categories')]);return {tiers,products,categories};};
async function customerPageData(page,branch){
  if(page==='customers')return {customers:(await api(`/api/customers?branchId=${branch}`)).items||[]};
  if(page==='tiers'){const [tiers,customers]=await Promise.all([api(`/api/customer-tiers?branchId=${branch}`),state.detailId?api(`/api/customers?branchId=${branch}`).then(r=>r.items||[]):[]]);return {tiers,customers};}
  // 'new' and 'edit-<id>' open the promotion page, which loads its own data.
  if(state.detailId&&(state.detailId==='new'||state.detailId.startsWith('edit-')))return {};
  if(state.detailId){try{return {promotion:await api(`/api/promotions/${encodeURIComponent(state.detailId)}?branchId=${branch}`)};}catch(error){return {promotionError:error.message};}}
  const q=new URLSearchParams({branchId:branch});const {search,type,isActive}=promotionFilter;
  if(search)q.set('search',search);if(type)q.set('type',type);if(isActive!=='')q.set('isActive',isActive);
  const [promotions,options]=await Promise.all([api(`/api/promotions?${q}`),loadPromotionOptions(branch)]);
  return {promotions,...options};
}
function markPageTiming(page,start){try{const measure=performance.measure('dusko:page:'+page,{start,end:performance.now()});if(localStorage.getItem('dusko_perf'))console.info('[dusko] '+page+' ready in '+Math.round(measure.duration)+' ms');}catch{}}
async function workspaceRead(path,page,branch) {
  try { return await api(path); } catch(error) { if(error.status!==404)throw error; }
  const legacy={
    overview:{dashboard:`/api/analytics/dashboard?branchId=${branch}`,orders:`/api/orders?branchId=${branch}`,batches:`/api/kds/batches?branchId=${branch}`},
    orders:{orders:`/api/orders?branchId=${branch}`,products:'/api/catalog/products',tables:`/api/catalog/branches/${branch}/tables`},
    inventory:{ingredients:`/api/inventory/ingredients?branchId=${branch}`,plan:`/api/inventory/plan?targetDate=${state.date}&branchId=${branch}`,history:`/api/inventory/history?branchId=${branch}`},
    locations:{branches:'/api/catalog/branches',tables:`/api/catalog/branches/${branch}/tables`,qr:`/api/catalog/branches/${branch}/table-qr`},
    catalog:{categories:'/api/catalog/categories',products:access(['ADMIN'])?'/api/catalog/products/manage':'/api/catalog/products'},
  };
  return Object.fromEntries(await Promise.all(Object.entries(legacy[page]).map(async([key,url])=>[key,await api(url)])));
}
function overview() { showPage('overview'); }
// Table board for the overview tasks; the overview still opens when it cannot be read.
const overviewTables=(branch,options)=>api(`/api/catalog/branches/${branch}/tables`,options).catch(()=>null);
// Live changes on the overview and the service page refresh their data in place: no banner, no spinner.
let quietRefresh=null;
function refreshInPlace(){
  if(state.loading||quietRefresh)return quietRefresh;
  const page=state.page,branch=state.branch,token=state.token;
  const current=()=>page===state.page&&branch===state.branch&&token===state.token;
  quietRefresh=(async()=>{
    if(page==='overview'){
      const [data,tables]=await Promise.all([api(`/api/workspace?module=overview&branchId=${branch}`,{cache:'no-store'}),overviewTables(branch,{cache:'no-store'})]);
      if(current()){state.data={...data,tables};ui.update();}
    } else if(page==='orders') await refreshCounterOrders(branch);
    else if(['inventory','locations','catalog'].includes(page)){
      const data=await workspaceRead(`/api/workspace?module=${page}&branchId=${branch}${page==='inventory'?`&targetDate=${state.date}`:''}`,page,branch);
      if(current()){state.data=data;if(page==='locations')state.branches=data.branches;ui.update();}
    } else if(['customers','tiers'].includes(page)){
      const data=await customerPageData(page,branch);
      if(current()){state.data=data;ui.update();}
    }
  })().catch(()=>{ if(current())showDataNotice('Nhấn cập nhật để thử lại.','danger','Chưa cập nhật được dữ liệu'); }).finally(()=>{quietRefresh=null;});
  return quietRefresh;
}
// Promotion filters re-read the list in place, so the search box keeps focus and caret.
async function refreshPromotions(){
  const page=state.page,branch=state.branch;
  try{const data=await customerPageData('promotions',branch);if(state.page===page&&state.branch===branch){state.data=data;ui.update();}}
  catch(error){if(state.page===page)toast(error.message,'error','Chưa lọc được khuyến mãi');}
}
function ordersPage() { showPage('orders'); }
function updateTakeawayCart(){ if(state.page==='orders') ui.update(); }
async function refreshCounterOrders(branch){
  const orders=await api('/api/orders?branchId='+branch,{cache:'no-store'});
  if(state.page!=='orders'||state.branch!==branch)return;
  state.data.orders=orders;ui.update();
}
function addTakeawayItem({productId,quantity,note,tableId}){
  const p=state.data.products.find(x=>x.id===productId && x.isActive);
  if(!p||p.canOrder===false||!Number.isInteger(quantity)||quantity<1) return toast('Chọn món và số lượng hợp lệ.','warning');
  state.tableId=tableId; state.cart.push({productId,name:p.name,price:p.sellingPrice,quantity,note}); updateTakeawayCart();
}
function removeTakeawayItem(index){ state.cart.splice(index,1); updateTakeawayCart(); }
function kitchen() { showPage('kitchen'); }
// Props of the kitchen targets and capacity form (KitchenPolicy.jsx) on the kitchen page.
function policyProps(){
  return {
    request: api, branchId: state.branch,
    getBatches: () => state.data.batches || [],
    onSaved: () => {
      state.data.kitchenSchedule = null;
      updateKitchenLive();
      void refreshKitchen();
    },
  };
}
function updateKitchenLive() { if(state.page==='kitchen') ui.update(); }
function inventory() { showPage('inventory'); }
function openInventoryImport() {
  openInventoryImportDialog({ingredients:state.data.ingredients||[],request:api,toast,branchId:state.branch,onSaved:()=>loadPage()});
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
  showPage('forecast');
}
function analytics() { showPage('analytics'); }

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

function locations() { showPage('locations'); }
function catalog() { showPage('catalog'); requestAnimationFrame(()=>window.scrollTo({top:catalogView().scrollY||0})); }

// A create popup's button repeats its title ("Thêm bàn"); an edit popup saves changes.
const defaultSubmit=heading=>/^(Thêm|Tạo) /.test(heading)?heading:/^Sửa /.test(heading)?'Lưu thay đổi':'Lưu';
function formModal(heading, fields, submit, {description='',submitLabel=defaultSubmit(heading),tone='primary'}={}) {
  openFormDialog(heading, fields, submit, { description, submitLabel, tone, onSaved: async () => { toast('Đã lưu thay đổi.'); if(state.page==='locations') {state.branches=await api('/api/catalog/branches'); shell();} await loadPage(); } });
}
const f=(key,label,value='',more={})=>({key,label,value,...more});
const textValue=(value,label)=>{const s=String(value||'').trim(); if(!s) throw new Error(`${label} không được để trống.`); return s;};
const branchFields=b=>[...(b?[]:[f('code','Mã chi nhánh','',{required:true})]),f('name','Tên chi nhánh',b?.name,{required:true}),f('address','Địa chỉ',b?.address,{wide:true}),f('phone','Điện thoại',b?.phone)];
const tableFields=t=>[f('tableName','Tên bàn',t?.tableName,{required:true}),f('seatingCapacity','Sức chứa',t?.seatingCapacity||2,{type:'number',min:1,required:true}),...(t?[f('status','Trạng thái',t.status,{options:[{value:'EMPTY',label:'Trống'},{value:'SERVING',label:'Đang phục vụ'},{value:'RESERVED',label:'Đã đặt'}]})]:[])];
const categoryFields=c=>[...(c?[]:[f('code','Mã nhóm','',{required:true})]),f('name','Tên nhóm',c?.name,{required:true})];
const stationOptions=[['WOK_STATION','Bếp xào'],['STEAM_STATION','Bếp hấp'],['FRY_STATION','Bếp chiên'],['BAR_STATION','Quầy đồ uống'],['COLD_DISH','Món nguội']].map(([value,label])=>({value,label}));
const productFields=p=>[...(p?[]:[f('code','Mã món','',{required:true})]),f('name','Tên món',p?.name,{required:true}),f('image','Ảnh món','',{type:'file',required:!p}),...(p?[]:[f('categoryId','Nhóm món',state.data.categories[0]?.id,{options:state.data.categories.map(c=>({value:c.id,label:c.name}))})]),f('sellingPrice','Giá bán',p?.sellingPrice??0,{type:'number',min:0,step:'any',required:true}),f('costPrice','Giá vốn tham khảo',p?.costPrice??'',{type:'number',min:0,step:'any'}),f('stationType','Trạm bếp',p?.stationType||stationOptions[0].value,{options:stationOptions}),f('prepTimeMinutes','Thời gian chế biến (phút)',p?.prepTimeMinutes||10,{type:'number',min:1,required:true}),f('requiresPreparation','Cần bếp chế biến',p?.requiresPreparation??true,{type:'checkbox'})];
const ingredientFields=i=>[...(i?[]:[f('code','Mã nguyên liệu','',{required:true})]),f('name','Tên nguyên liệu',i?.name,{required:true}),f('unit','Đơn vị tính',i?.unit||'kg',{required:true}),f('minStock','Nhắc bổ sung khi còn dưới',i?.minStock??0,{type:'number',min:0,step:'any',required:true}),f('safetyStock','Mức dự phòng',i?.safetyStock??0,{type:'number',min:0,step:'any',required:true}),f('shelfLifeDays','Hạn dùng bảo quản (ngày)',i?.shelfLifeDays??0,{type:'number',min:0,required:true})];

async function openRecipe(product) {
  const [recipe,ingredients]=await Promise.all([api(`/api/catalog/products/${product.id}/recipe`),api(`/api/inventory/ingredients?branchId=${state.branch}`)]);
  openRecipeDialog({product,recipe,ingredients,editable:access(['ADMIN']),request:api,onSaved:async()=>{toast('Đã lưu định lượng. Thực đơn và kho đã được cập nhật.');await loadPage();}});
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
      formModal(`Xóa nhóm “${item.name}”`,[f('targetCategoryId','Chuyển toàn bộ món sang nhóm','',{options:[{value:'',label:'Chọn nhóm nhận món'},...choices.map(c=>({value:c.id,label:c.name}))]})],async v=>api(`/api/catalog/categories/${item.id}`,{method:'DELETE',body:{targetCategoryId:numberField(v.targetCategoryId,'Nhóm nhận món',1)}}),{description:`Nhóm có ${count} món, gồm cả món đã ngừng bán. Các món sẽ được chuyển sang nhóm bạn chọn. Nhóm cũ sẽ ẩn khỏi danh mục; lịch sử đơn và hóa đơn vẫn được giữ.`,submitLabel:'Chuyển món và xóa nhóm',tone:'danger'});
    }else if(await confirmDialog({title:`Xóa nhóm “${item.name}”?`,message:'Nhóm không có món. Nhóm sẽ ẩn khỏi danh mục; các tham chiếu lịch sử vẫn được giữ.',details:[['Nhóm món',item.name],...(item.code?[['Mã nhóm',item.code]]:[]),['Số món trong nhóm','0']],confirmLabel:'Xóa nhóm',danger:true})){
      const result=await perform(()=>api(`/api/catalog/categories/${item.id}`,{method:'DELETE',body:{}}),'Đã xóa nhóm món.');if(result)await loadPage();
    }
    return;
  }
  if(action==='new-product'||action==='edit-product') { if(!access(['ADMIN'])) return; const item=state.data.products.find(p=>p.id===Number(id)); if(!item&&!state.data.categories.length) return toast('Hãy tạo nhóm món trước.','warning'); formModal(item?'Sửa món':'Thêm món',productFields(item),async v=>{const file=v.image; if(file?.size && (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>5*1024*1024)) throw new Error('Chỉ chọn ảnh JPG, PNG hoặc WebP tối đa 5 MB.'); const saved=await api(item?`/api/catalog/products/${item.id}`:'/api/catalog/products',{method:item?'PATCH':'POST',body:{name:textValue(v.name,'Tên món'),sellingPrice:numberField(v.sellingPrice,'Giá bán',0,'any'),costPrice:v.costPrice===''?null:numberField(v.costPrice,'Giá vốn',0,'any'),stationType:v.stationType,prepTimeMinutes:numberField(v.prepTimeMinutes,'Thời gian chế biến',1),requiresPreparation:v.requiresPreparation==='on',...(item?{}:{code:textValue(v.code,'Mã món'),categoryId:numberField(v.categoryId,'Nhóm món',1)})}}); if(file?.size) await uploadProductImage(saved.id,file,state.token); return saved; });return; }
  if(action==='inventory-recipe') {await perform(async()=>{const products=await api('/api/catalog/products');const product=products.find(p=>p.id===Number(id));if(!product)throw Error('Món đã ngừng bán. Mở Thực đơn để quản lý.');await openRecipe(product);});return;}
  if(action==='recipe') { if(!access(['ADMIN','MANAGER','CHEF'])) return; const item=state.data.products.find(p=>p.id===Number(id)); if(item) await perform(()=>openRecipe(item));return; }
  if(action==='toggle-product') { if(!access(['ADMIN'])) return; const item=state.data.products.find(p=>p.id===Number(id)); if(!item||!await confirmDialog({title:item.isActive?'Ngừng bán món?':'Bán lại món?',message:item.isActive?'Món sẽ không còn xuất hiện trong thực đơn đặt món. Các đơn đã nhận không bị thay đổi.':'Món sẽ xuất hiện lại nếu còn đủ nguyên liệu và đã có định lượng.',details:[['Món',item.name],...(item.code?[['Mã món',item.code]]:[]),['Nhóm',item.category?.name||'—'],['Giá bán',money(item.sellingPrice)]],confirmLabel:item.isActive?'Ngừng bán':'Bán lại',danger:item.isActive})) return; const result=await perform(()=>api(`/api/catalog/products/${id}`,{method:'PATCH',body:{isActive:!item.isActive}}),item.isActive?'Đã ngừng bán món.':'Đã bán lại món.'); if(result) loadPage(); return; }
  if(action==='new-ingredient'||action==='edit-ingredient') { const admin=access(['ADMIN']); if(!admin&&!(action==='edit-ingredient'&&access(['MANAGER']))) return; const item=state.data.ingredients.find(i=>i.id===Number(id));
  // The catalogue (name, unit, shelf life) is shared by every branch; the thresholds belong to the branch shown.
  if(!admin){formModal(`Mức tồn tại chi nhánh · ${item.name}`,ingredientFields(item).filter(field=>['minStock','safetyStock'].includes(field.key)),async v=>api(`/api/inventory/ingredients/${item.id}/details`,{method:'PATCH',body:{branchId:state.branch,minStock:numberField(v.minStock,'Mức nhắc bổ sung',0,'any'),safetyStock:numberField(v.safetyStock,'Mức dự phòng',0,'any')}}),{description:'Áp dụng cho kho của chi nhánh này.'});return;}
  formModal(item?'Thông tin nguyên liệu':'Thêm nguyên liệu',ingredientFields(item),async v=>api(item?`/api/inventory/ingredients/${item.id}/details`:'/api/inventory/ingredients',{method:item?'PATCH':'POST',body:{branchId:state.branch,name:textValue(v.name,'Tên nguyên liệu'),unit:textValue(v.unit,'Đơn vị'),minStock:numberField(v.minStock,'Mức nhắc bổ sung',0,'any'),safetyStock:numberField(v.safetyStock,'Mức dự phòng',0,'any'),shelfLifeDays:numberField(v.shelfLifeDays,'Hạn dùng',0),...(item?{}:{code:textValue(v.code,'Mã nguyên liệu'),currentStock:0})}}),{description:'Tên, đơn vị và hạn dùng dùng chung cho mọi chi nhánh; mức nhắc và mức dự phòng áp dụng cho chi nhánh đang chọn.'});return; }
  if(action==='reload') { invalidateReads(); ui.dataNotice(null); return state.page==='kitchen'?refreshKitchen():loadPage(); }
  if(action==='export-revenue') return exportRevenue();
  if(action==='open-inventory-import') { if(!access(['ADMIN','MANAGER']))return; openInventoryImport(); return; }
  if(action==='kitchen-fullscreen') { const root=document.querySelector('.main'); if(!document.fullscreenElement) await root?.requestFullscreen?.(); else await document.exitFullscreen?.(); return; }
  if(action==='qr-view') { const result=await perform(()=>api(`/api/catalog/branches/${state.branch}/tables/${id}/qr`)); if(result) showQrPreview(result); return; }
  if(action==='qr-create'||action==='qr-reissue') { if(!access(['ADMIN','MANAGER'])) return; if(action==='qr-reissue'&&!await confirmDialog({title:'Cấp mã QR mới?',message:'Mã QR đang in sẽ hết hiệu lực ngay sau khi cấp mã mới. Hãy in và thay mã tại bàn.',details:qrDetails(id),confirmLabel:'Cấp mã mới',danger:true})) return; const result=await perform(()=>api(`/api/catalog/branches/${state.branch}/tables/${id}/qr${action==='qr-reissue'?'/reissue':''}`,{method:'POST'}),action==='qr-reissue'?'Đã cấp lại QR.':'Đã tạo mã QR cố định.'); if(result){showQrPreview(result);loadPage();} return; }
  // "Ngừng dùng" / "Dùng lại" for tables, branches and ingredients: the record stays for history.
  if(action==='table-toggle'||action==='branch-toggle'||action==='ingredient-toggle') {
    const kind={'table-toggle':['tables','tableName','bàn',`/api/catalog/branches/${state.branch}/tables/${id}`,['ADMIN','MANAGER'],'Bàn biến khỏi sơ đồ bàn của nhân viên và không mở phục vụ được. Lịch sử đơn vẫn được giữ.'],'branch-toggle':['branches','name','chi nhánh',`/api/catalog/branches/${id}`,['ADMIN'],'Chi nhánh biến khỏi danh sách chọn chi nhánh của nhân viên. Dữ liệu cũ vẫn được giữ.'],'ingredient-toggle':['ingredients','name','nguyên liệu',`/api/inventory/ingredients/${id}/details`,['ADMIN'],'Nguyên liệu không còn chọn được trong định lượng món. Lịch sử kho vẫn được giữ.']}[action];
    if(!access(kind[4]))return; const item=(state.data[kind[0]]||[]).find(x=>x.id===Number(id)); if(!item)return;
    const stop=item.isActive!==false, name=item[kind[1]];
    if(!await confirmDialog({title:`${stop?'Ngừng dùng':'Dùng lại'} ${kind[2]} “${name}”?`,message:stop?kind[5]:`${name} sẽ dùng lại được ngay.`,confirmLabel:stop?'Ngừng dùng':'Dùng lại',tone:stop?'warning':'primary'}))return;
    const result=await perform(()=>api(kind[3],{method:'PATCH',body:{isActive:!stop}}),stop?`Đã ngừng dùng ${kind[2]}.`:`Đã dùng lại ${kind[2]}.`);
    if(result){ if(action==='branch-toggle'){state.branches=await api('/api/catalog/branches');shell();} await loadPage(); } return;
  }
  if(action==='qr-revoke') { if(!access(['ADMIN','MANAGER'])||!await confirmDialog({title:'Khóa mã QR?',message:'Khách sẽ không thể mở thực đơn từ mã QR hiện tại. Bạn có thể cấp mã mới sau đó.',details:qrDetails(id),confirmLabel:'Khóa QR',danger:true})) return; const result=await perform(()=>api(`/api/catalog/branches/${state.branch}/tables/${id}/qr`,{method:'DELETE'}),'Đã khóa QR.'); if(result) loadPage(); return; }
  if(action==='goto-backups' && canAdminister(state.user)) return goTo('backups');
  if(action==='goto-orders') return goTo('orders');
  if(action==='goto'&&target.dataset.page) return goTo(target.dataset.page);
  if(action==='create-order') { if(!state.cart.length) return; const tableId=Number(document.querySelector('#table-id').value)||undefined; const order={id:crypto.randomUUID(),userId:state.user.id,branchId:state.branch,...(tableId?{tableId}:{}),items:state.cart.map(({productId,price,quantity,note})=>({productId,price,quantity,note}))}; busy(true); try { if(navigator.onLine===false) throw new TypeError('Mất kết nối'); await api('/api/orders',{method:'POST',body:order}); state.cart=[]; state.tableId=''; toast('Đơn hàng đã được ghi nhận.',false,'Đã tạo đơn hàng'); updateTakeawayCart(); try{await refreshCounterOrders(order.branchId);}catch{toast('Chưa cập nhật được danh sách đơn; nhấn Làm mới để tải lại.','warning','Đã tạo đơn hàng');} } catch(err) { if(!(err instanceof ApiError) && err instanceof TypeError) { try { const queue=readQueue(localStorage); saveQueue(localStorage,[...queue,order]); state.cart=[]; state.tableId=''; toast('Đơn sẽ được đồng bộ khi có mạng.','info','Đã lưu đơn trên máy'); ordersPage(); } catch(storageError) { toast(storageError.message,true,'Không thể lưu đơn offline'); } } else toast(err.message,true); } finally { busy(false);updateTakeawayCart(); } return; }
  if(action==='sync-orders') { const queue=readQueue(localStorage), pending=pendingFor(queue,state.user.id,state.branch).slice(0,100); if(!pending.length) return; const result=await perform(()=>api('/api/orders/sync-offline',{method:'POST',body:{orders:pending.map(({userId,error,...order})=>order)}})); if(result) { saveQueue(localStorage,applySyncResults(queue,result.details||[])); toast(`Đồng bộ ${result.syncedCount||0} đơn, ${result.duplicateCount||0} đơn đã tồn tại, ${result.failedCount||0} đơn lỗi.`,result.failedCount?'warning':false,result.failedCount?'Đồng bộ chưa hoàn tất':'Đồng bộ đơn thành công'); loadPage(); } return; }
  if(action==='remove-pending') { const queued=readQueue(localStorage).find(o=>o.id===id&&o.userId===state.user.id); if(!await confirmDialog({title:'Xóa đơn chờ đồng bộ?',message:'Đơn này sẽ bị xóa khỏi hàng đợi trên trình duyệt hiện tại.',details:queued?[['Số món',String(queued.items.reduce((sum,item)=>sum+item.quantity,0))],['Tạm tính',money(queued.items.reduce((sum,item)=>sum+item.price*item.quantity,0))]]:[],confirmLabel:'Xóa đơn',danger:true})) return; saveQueue(localStorage,readQueue(localStorage).filter(o=>o.id!==id || o.userId!==state.user.id)); return ordersPage(); }
  if(action==='receipt') return perform(()=>openReceipt(api,target.dataset.session?'session':'order',target.dataset.session||id));
  if(action==='pay') { const method=document.getElementById(`pay-${id}`).value; if(method==='QR_BANKING'){const payment=await perform(()=>api(`/api/payments/vnpay/orders/${id}`,{method:'POST',body:{}}));if(payment){closeVnpayPayment?.();closeVnpayPayment=showVnpayPayment(payment,api,async()=>{invalidateReads();await loadPage();await openReceipt(api,'order',id);});}return;} const paying=state.data.orders?.find(o=>String(o.id)===String(id)); if(!await confirmDialog({title:'Xác nhận thanh toán?',message:'Chỉ xác nhận khi đã nhận đủ tiền từ khách.',details:paying?[['Mã đơn',paying.orderCode],['Số tiền',money(paying.finalAmount)],['Phương thức',{CASH:'Tiền mặt',POS_CARD:'Thẻ POS'}[method]||method]]:[],confirmLabel:'Đã nhận tiền'})) return; const result=await perform(()=>api(`/api/orders/${id}/pay`,{method:'POST',body:{paymentMethod:method}}),'Thanh toán thành công.'); if(result){await loadPage();await openReceipt(api,'order',id);} return; }
  if(action==='optimize') { const result=await perform(()=>api('/api/kds/batches/optimize',{method:'POST',body:{branchId:state.branch}}),'Đã gom mẻ chế biến.'); if(result) await refreshKitchen(); return; }
  if(action==='batch-cooking'||action==='batch-done') { const status=action==='batch-cooking'?'COOKING':'COMPLETED'; const kitchenBatch=(state.data.batches||[]).find(b=>String(b.id)===String(id)); const batchDetails=kitchenBatch?[['Mẻ',kitchenBatch.batchCode||'#'+kitchenBatch.id],['Món',kitchenBatch.product?.name||'—'],['Số lượng',String(kitchenBatch.totalQuantity??'—')]]:[]; if(action==='batch-cooking'&&ev.target.closest('[data-stale="true"]')&&!await confirmDialog({title:'Mẻ đang chờ lâu',message:'Mẻ đã chờ trên 60 phút. Bạn đã xác minh với nhân viên và muốn tiếp tục chế biến?',details:batchDetails,confirmLabel:'Tiếp tục chế biến',tone:'warning'})) return; const result=await perform(()=>api(`/api/kds/batches/${id}/status`,{method:'PATCH',body:{status}}),status==='COOKING'?'Đã bắt đầu chế biến.':'Đã hoàn thành món.'); if(result) await refreshKitchen(); return; }
if(action==='goto-forecast'||action==='goto-catalog') { goTo(action==='goto-forecast'?'forecast':'catalog');return; }
if(action==='goto-locations') { state.locationsTab='branches'; return goTo('locations'); }
if(action==='branch-settings') { const targetId=Number(id)||state.branch; state.settingsBranchId=targetId; state.locationsTab='branches'; return goTo('settings',{detailId:String(targetId)}); }
if(action==='receive-stock'||action==='adjust-stock') {
  const ingredient=state.data.ingredients.find(i=>i.id===Number(id));if(!ingredient||!access(['ADMIN','MANAGER']))return;
  const planId=Number(target.dataset.plan)||undefined,plan=state.data.plan?.find(p=>p.id===planId),receiving=action==='receive-stock';
  const remaining=plan?Math.max(0,plan.suggestedOrderQty-(plan.receivedQuantity||0)):null,requestId=crypto.randomUUID();
  const suggested=receiving?(remaining!==null?remaining:(target.dataset.suggested||'')):'';
  formModal(`${receiving?'Nhập hàng':'Cập nhật theo số đếm'} · ${ingredient.name}`,[f('quantity',receiving?`Số lượng vừa nhận (${ingredient.unit})`:`Tổng số đang có (${ingredient.unit})`,suggested,{type:'number',min:receiving?0.001:0,step:'0.001',required:true}),f('reason',receiving?'Ghi chú hoặc mã phiếu giao hàng':'Ghi chú kiểm đếm (ghi “khớp” nếu không lệch)','',{required:true})],async values=>{
    const quantity=numberField(values.quantity,'Số lượng',receiving?0.001:0,'any');
    if(remaining!==null&&quantity>remaining)throw Error(`Đề xuất còn ${remaining} ${ingredient.unit} chưa nhận.`);
    return api(`/api/inventory/ingredients/${id}${receiving?'/receive':''}`,{method:receiving?'POST':'PATCH',body:receiving?{branchId:state.branch,quantity,reason:textValue(values.reason,'Ghi chú'),planId,requestId}:{branchId:state.branch,currentStock:quantity,reason:textValue(values.reason,'Lý do')}});
  },{description:receiving?`Nhập phần hàng mới vừa giao; hệ thống sẽ cộng số này vào kho. Đang có ${ingredient.currentStock} ${ingredient.unit}, trong đó ${ingredient.committedStock} ${ingredient.unit} đang giữ cho món đã xác nhận nhưng bếp chưa nấu.${remaining!==null?` Đề xuất còn ${remaining} ${ingredient.unit} chưa nhận.`:''}`:`Đếm toàn bộ lượng đang có rồi nhập tổng. Hệ thống sẽ thay số cũ (${ingredient.currentStock} ${ingredient.unit}), không cộng số mới vào. Món đã xác nhận nhưng bếp chưa nấu đang giữ ${ingredient.committedStock} ${ingredient.unit}, nên không thể ghi tổng thấp hơn lượng này.`,submitLabel:receiving?'Cộng hàng vào kho':'Lưu số đếm'});return;
}
  if(action==='ai-plan') {
    const selected=document.querySelector('#forecast-date').value,day=state.forecastResultDate,branch=state.branch;
    if(!day||selected!==day||state.forecastResultBranch!==branch)return toast('Ngày hoặc chi nhánh đã đổi. Hãy ước tính lại nhu cầu trước khi lập dự trù.','warning');
    if(!forecastCanPlan(state.data.forecast))return toast('Bản xem thử không dùng để lập dự trù. Chọn dữ liệu vận hành rồi ước tính lại.','warning');
    const forecastRunId=state.data.forecast?.[0]?.runId;
    if(!forecastRunId||state.data.forecast.some(row=>row.runId!==forecastRunId))return toast('Hãy chạy lại dự báo để lập dự trù từ đúng kết quả đang xem.','warning');
    const plan=await perform(()=>api('/api/inventory/plan',{method:'POST',body:{targetDate:day,branchId:branch,forecastRunId}}));
    if(plan&&state.branch===branch)openAiActionDialog({title:'Dự trù nguyên liệu cho '+day,intro:'Kho chung · Nhu cầu chi nhánh đang chọn',content:createElement(IngredientPlan,{rows:plan}),onNext:()=>{state.date=day;state.inventoryTab='plan';goTo('inventory');},nextLabel:'Mở kho để xem và duyệt'});return;
  }
  if(action==='ai-prepare-combos') {
    const baskets=state.aiAnalysis?.baskets,branch=state.branch;if(!baskets||baskets.branchId!==branch)return toast('Hãy phân tích lại cho chi nhánh đang chọn.','warning');if(document.querySelector('#basket-from').value!==baskets.from||document.querySelector('#basket-to').value!==baskets.to)return toast('Khoảng ngày đã đổi. Hãy tìm lại nhóm món trước khi chuẩn bị combo.','warning');
    if(!await confirmDialog({title:'Chuẩn bị đề xuất combo?',message:'Lưu bộ dữ liệu hóa đơn từ '+baskets.from+' đến '+baskets.to+' để tạo đề xuất. Combo chỉ bán cho khách sau khi quản lý đặt giá và duyệt.',confirmLabel:'Chuẩn bị đề xuất'}))return;
    const result=await perform(()=>api('/api/fp-pipeline/refine?page=1',{method:'POST',body:{branchId:branch,from:baskets.from,to:baskets.to}}));
    if(result&&state.branch===branch){pipelineViews.clear();state.comboTab='suggested';await goTo('combos');toast('Chọn giá ưu đãi rồi duyệt combo muốn bán.',false,'Đã lưu bộ dữ liệu combo');}return;
  }
  if(action==='plan') { state.date=document.querySelector('#plan-date').value; if(!state.date) return toast('Chọn ngày hợp lệ.','warning'); const result=await perform(()=>api('/api/inventory/plan',{method:'POST',body:{targetDate:state.date,branchId:state.branch}}),'Đã lập kế hoạch nguyên liệu.'); if(result) await loadPage(); return; }
  if(action==='approve') { const result=await perform(()=>api(`/api/inventory/plan/${id}/approve`,{method:'POST'}),'Đã duyệt kế hoạch.'); if(result) await loadPage(); return; }
  if(action==='analyze-baskets') {
    captureAiInputs();const ai=state.aiAnalysis, branch=state.branch;
    if(!ai.from||!ai.to||ai.from>ai.to)return toast('Chọn khoảng ngày hợp lệ.','warning');
    ai.basketError='';const result=await perform(async()=>{try{return await api('/api/forecast/baskets',{method:'POST',body:{branchId:branch,from:ai.from,to:ai.to}});}catch(error){ai.basketError=error.message;throw error;}});
    if(result)ai.baskets=result;if(state.page==='forecast'&&state.branch===branch&&state.aiAnalysis===ai)forecast();return;
  }
  if(action==='run-forecast') {captureAiInputs();const day=document.querySelector('#forecast-date').value,branch=state.branch,token=state.token,scope=document.querySelector('#forecast-scope').value;if(!day)return toast('Chọn ngày hợp lệ.','warning');state.date=day;const result=await perform(()=>api('/api/forecast/daily',{method:'POST',body:{targetDate:day,branchId:branch,dataScope:scope}}),scope==='DEMO'?'Đã tạo bản xem thử mô phỏng.':'Đã ước tính nhu cầu từ hóa đơn thật.');if(result&&state.branch===branch&&state.token===token&&state.page==='forecast'&&(state.forecastScope||'REAL')===scope){state.data.forecast=result;state.forecastResultDate=day;state.forecastResultBranch=branch;state.forecastResultScope=scope;forecast();}return;}
  if(action==='login') { const username=document.querySelector('#username').value.trim(), password=document.querySelector('#password').value; if(!username||!password) return toast('Nhập tài khoản và mật khẩu.','warning'); const result=await perform(()=>authenticatorLogin(api,username,password)); if(result){ state.token=result.token;state.user=result.user; try { const profile=await api('/api/auth/profile'); state.user={...state.user,...profile}; } catch {} state.branch=state.user.branchId || state.branches.find(b=>b.id===state.branch)?.id || state.branches[0]?.id || 1;localStorage.setItem('dusko_branch',state.branch);sessionStorage.setItem('dusko_token',result.token);sessionStorage.setItem('dusko_user',JSON.stringify(state.user)); document.querySelector('dialog.admin-dialog')?.close(); shell(); loadPage();} return; }
  if(action==='mfa-settings')return reconfigureAuthenticator(api,()=>{signOut();toast('Hãy đăng nhập lại bằng mã mới.',false,'Đã đổi Authenticator');});
  if(action==='approval-pin') return approvalPinDialog(api,()=>toast('Đã lưu mã PIN duyệt.'));
  if(action==='password') return passwordDialog(api,()=>{signOut();toast('Vui lòng đăng nhập lại bằng mật khẩu mới.',false,'Đã đổi mật khẩu');});
  if(action==='logout') signOut();
}
function signOut(message='') { clearBackupMonitor(); startSeq++; closeVnpayPayment?.(); stopLive?.(); stopLive=null; invalidateReads(); pipelineViews.clear(); state.token='';state.user=null;state.cart=[];state.data={};sessionStorage.removeItem('dusko_token');sessionStorage.removeItem('dusko_user');state.pageLoadSeq++;showEntry(typeof message==='string'?message:''); }
function showEntry(message='') {
  serviceWorkspace=null;
  ui.show('login',{message});
}
async function login(username,password,progress=()=>{}){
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
}
function changeBranch(value){ state.branch=Number(value); state.cart=[]; state.tableId=''; localStorage.setItem('dusko_branch',state.branch); ui.update(); loadPage(); }
// One delegated listener keeps controls working after each page is rendered.
document.addEventListener('click', onClick);
document.addEventListener('change',async ev=>{ if(ev.target.id==='kitchen-status') { state.kitchenStatus=ev.target.value; updateKitchenLive(); } if(ev.target.id==='kitchen-station') { state.kitchenStation=ev.target.value; updateKitchenLive(); } if(ev.target.id==='plan-date') { state.date=ev.target.value; loadPage(); } });
window.addEventListener('online',()=>{ if(state.user && state.page==='orders' && pendingFor(readQueue(localStorage),state.user.id,state.branch).length) toast('Bạn có thể đồng bộ đơn đang chờ.','info','Đã có mạng'); });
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
  ui.show('loading');
  let revision;
  try {
    if(readBackupMonitor()){state.page='backups';backupInit={onAuthError:signOut};shell();showPage('backups');return;}
    let data;
    try { data=await api(`/api/bootstrap?page=${state.page}&branchId=${state.branch}&targetDate=${state.date}`,{cache:'no-store'}); }
    catch(error) {
      if(error.status!==404)throw error;
      const [branches,profile]=await Promise.all([api('/api/catalog/branches'),api('/api/auth/profile')]);
      const user={...state.user,...profile};
      data={branches,user,branchId:user.role==='ADMIN'?(branches.some(b=>b.id===state.branch)?state.branch:branches[0]?.id):user.branchId,resources:{}};
    }
    if(seq!==startSeq||token!==state.token)return;
    const requestedPage=state.page;
    state.user=data.user;state.branches=data.branches;state.branch=data.branchId;
    // The server only knows its own workspace modules (overview, orders…); a page the client loads
    // itself (customers, tiers, promotions, receipts…) or its detail (&id=) must survive a reload or a shared link.
    state.page=data.page&&data.page!==requestedPage&&allowedPages().includes(requestedPage)?requestedPage:(data.page||requestedPage);revision=data.revision;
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
      else if(state.page==='combos'){if(state.loading)throw Error('busy');await liveRefresh?.();}
      else if(QUIET_PAGES.includes(state.page))await refreshInPlace();
      else showDataNotice();
      revision=message?.revision;
    }, '/api/live', {onEvent:async message=>{
      if(token!==state.token)throw Error('login');
      if(message.action==='kds.schedule.updated' && state.page!=='kitchen')return;
      if(message?.revision!==undefined&&message.revision===revision)return;
      expireLiveReads();
      notifyLiveEvent(message);
      if(state.page==='kitchen'){if(state.loading)throw Error('busy');await refreshKitchen(true);}
      else if(state.page==='combos'){if(state.loading)throw Error('busy');await liveRefresh?.();}
      else if(QUIET_PAGES.includes(state.page))await refreshInPlace();
      else showDataNotice();
      revision=message?.revision;
    }});
  } catch(error) {
    if(seq!==startSeq||token!==state.token)return;
    if(error.status===401){signOut(error.message||'Phiên đăng nhập chưa được chấp nhận. Vui lòng đăng nhập lại.');return;}
    ui.show('startup-error',{message:error.message});
  }
}
return { state, nav, allowedPages, canAdminister: () => canAdminister(state.user), access, goTo, prefetchPage, changeBranch, login, start, signOut: () => signOut(),
  setKitchenFilters: patch => { Object.assign(state, patch); updateKitchenLive(); },
  undoBatch: async id => { const result = await perform(() => api(`/api/kds/batches/${id}/undo`, { method: 'POST', body: { branchId: state.branch } }), 'Đã hoàn tác.'); if (result) await refreshKitchen(); },
  api, toast, policyProps, addTakeawayItem, removeTakeawayItem, catalogView, update: () => ui.update(), forecast, pipelineView, setLiveRefresh: fn => { liveRefresh = fn; },
  reload: () => loadPage(), backupSetup: () => backupInit, setBackupWorkspace: workspace => { serviceWorkspace = workspace; }, loadPromotionOptions: () => loadPromotionOptions(),
  promotionContext: () => ({ api, branchId: state.branch, formModal }),
  promotionFilter: () => promotionFilter, setPromotionFilter: filter => { promotionFilter = filter; return refreshPromotions(); } };
}

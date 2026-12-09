import {backupAuditCsv,scheduleDraft} from './backup-management.js';
import { backupStatusHtml, backupSize, backupStates, backupCode, backupTriggerLabel } from './backup-console.js';
import { escapeHtml as e, dateTime } from '@dusko/core/api.js';
import { sharedToast } from '@dusko/ui/components/toast.js';
import { confirmBodyHtml, showConfirmError } from '@dusko/ui/components/confirm-dialog.js';
import { bindRowMenus, placeRowMenu } from '@dusko/ui/components/row-menu.js';

const monitorKey='dusko_backup_restore_monitor';
export function readBackupMonitor(){try{const item=JSON.parse(sessionStorage.getItem(monitorKey)||'null');return item&&/^[a-f0-9-]{36}$/.test(item.id)&&/^[a-f0-9]{64}$/.test(item.token)?item:null;}catch{return null;}}
export function clearBackupMonitor(){sessionStorage.removeItem(monitorKey);}
export function mountBackupAdmin({root,request,canCreate=true,pollMs=4000,onAuthError=()=>{},initialData=null,initialFresh=false,detailId=null,onData=()=>{},onDetail=()=>{}}){
 let disposed=false,timer,loading=false,working=false,dialog,failed=false,data=null,monitor=readBackupMonitor();
 const view={query:'',type:'',from:'',to:'',page:1,pageSize:10,tab:'archives',detailId:detailId||null,auditQuery:'',auditOperation:'',auditState:'',auditPage:1,auditPageSize:10,auditDetailId:null,scheduleFrequency:null,scheduleWeekday:null,scheduleHour:null,scheduleMinute:null,scheduleEnabled:null};
 const resetScheduleDraft=()=>Object.assign(view,{scheduleFrequency:null,scheduleWeekday:null,scheduleHour:null,scheduleMinute:null});
 function renderInventory(){
  const focused=root.contains(document.activeElement)?document.activeElement:null;
  const filter=focused?.dataset?.backupFilter,action=focused?.dataset?.backup,archiveId=focused?.dataset?.archiveId,jobId=focused?.dataset?.jobId;
  const focusedPage=focused?.classList?.contains('bk-page-number')?focused.dataset.page:null;
  const selection=filter&&focused.type==='search'?[focused.selectionStart,focused.selectionEnd]:null;
  const scrolls=[...root.querySelectorAll('.table-scroll,.bk-audit-scroll')].map(el=>el.scrollLeft);
  const expanded=[...root.querySelectorAll('details[data-backup-detail][open]')].map(el=>el.dataset.backupDetail);
  const focusedDetail=focused?.closest('details[data-backup-detail]')?.dataset.backupDetail;
  // A detail route for an archive that no longer exists falls back to the list.
  if(view.detailId&&data&&!data.backups?.some(item=>item.id===view.detailId)&&!data.truncated){view.detailId=null;onDetail(null);}
  const detailBefore=root.querySelector('.bk-detail-page')?.dataset.archive;
  root.innerHTML=backupStatusHtml(data,view);
  root.querySelector('.bk-detail-page')?.setAttribute('data-archive',view.detailId||'');
  if(view.detailId&&detailBefore!==view.detailId&&!focused)root.querySelector('.bk-detail-page h1')?.focus({preventScroll:true});
  root.querySelectorAll('details[data-backup-detail]').forEach(el=>{el.open=expanded.includes(el.dataset.backupDetail);});
  root.querySelectorAll('.bk-row-menu[open]').forEach(el=>placeRowMenu(el));
  if(failed)root.querySelectorAll('[data-backup]').forEach(el=>{if(['create','restore','delete','download','schedule'].includes(el.dataset.backup))el.disabled=true;});
  const archivePager=root.querySelector('.bk-pagination[data-page]'),auditPager=root.querySelector('[data-audit-page]');
  if(archivePager)view.page=Number(archivePager.dataset.page)||1;
  if(auditPager)view.auditPage=Number(auditPager.dataset.auditPage)||1;
  root.querySelectorAll('.table-scroll,.bk-audit-scroll').forEach((el,i)=>{el.scrollLeft=scrolls[i]||0;});
  const target=filter?root.querySelector(`[data-backup-filter="${filter}"]`):focusedDetail?[...root.querySelectorAll('details[data-backup-detail]')].find(el=>el.dataset.backupDetail===focusedDetail)?.querySelector('summary'):[...root.querySelectorAll('[data-backup]')].find(el=>el.dataset.backup===action&&(!archiveId||el.dataset.archiveId===archiveId)&&(!jobId||el.dataset.jobId===jobId));
  const pageTarget=focusedPage?[...root.querySelectorAll('.bk-page-number')].find(el=>el.dataset.page===focusedPage):null;
  (pageTarget||target)?.focus({preventScroll:true});if(selection&&target)target.setSelectionRange(...selection);
 }
 const toast=sharedToast();
 const schedule=()=>{clearTimeout(timer);if(!disposed)timer=setTimeout(()=>void refresh(),pollMs);};
 const renderMonitor=job=>{
  const percent=Math.min(100,Math.max(0,Number(job.progress)||0)),complete=job.state==='COMPLETED',ended=['COMPLETED','FAILED','INTERRUPTED'].includes(job.state);
  root.innerHTML=`<div class="backup-console"><div class="page-head"><div><span class="eyebrow">KHÔI PHỤC DỮ LIỆU</span><h1>${complete?'Đã khôi phục dữ liệu':ended?'Khôi phục cần kiểm tra':'Đang khôi phục dữ liệu'}</h1></div></div><section class="bk-card bk-running" aria-live="polite"><div class="bk-running-head"><strong>${e(backupStates[job.state]||'Đang xử lý')}</strong><b>${percent}%</b></div><progress class="bk-meter" value="${percent}" max="100" aria-label="Tiến độ khôi phục">${percent}%</progress><p>${e(({VALIDATING:'Kiểm tra bản sao',SAFETY_BACKUP:'Tạo bản sao an toàn',RESTORE_SQL:'Khôi phục PostgreSQL',RESTORE_MONGO_APP:'Khôi phục MongoDB ứng dụng',RESTORE_MONGO_AI:'Khôi phục MongoDB AI',RESTORE_UPLOADS:'Khôi phục ảnh local',VERIFY_RESTORE:'Kiểm tra và thu hồi phiên đăng nhập',COMPLETED:'Hoàn tất'})[job.phase]||'Chuẩn bị')}</p><small>Tiến độ theo công đoạn · tác vụ chạy nền</small>${job.message?`<p class="${complete?'':'bk-error'}">${e(job.message)}</p>`:''}${complete?'<button class="btn primary" data-backup="relogin">Đăng nhập lại</button>':ended&&!job.maintenance?'<button class="btn secondary" data-backup="return">Quay lại kho sao lưu</button>':ended?'<p class="bk-error">Hệ thống giữ chế độ bảo trì. Cần vận hành đối soát dữ liệu trước khi mở lại.</p>':''}</section></div>`;
  return ended;
 };
 async function refresh(){
  if(disposed||loading||working||dialog?.open){schedule();return;}loading=true;let ended=false;
  try{
   if(monitor){const job=await request(`/api/admin/backups/restore-status/${encodeURIComponent(monitor.id)}`,{headers:{'X-Backup-Monitor':monitor.token},cache:'no-store'});if(disposed)return;ended=renderMonitor(job);}
   else{
    const fresh=await request('/api/admin/backups',{cache:'no-store'});if(disposed)return;data=fresh;
    if(!canCreate)data.capability={...data.capability,canCreate:false,canRestore:false,canManageArchives:false,reason:'Cần đăng nhập bằng tài khoản ADMIN có Authenticator.'};
    failed=false;onData(fresh);renderInventory();
   }
   failed=false;
  }catch(error){
   if(disposed)return;
   if(monitor&&[401,403,404].includes(error.status)){ended=true;root.innerHTML='<div class="backup-console"><section class="bk-card bk-restore-result"><h2>Phiên theo dõi đã hết hạn</h2><p>Đăng nhập lại để kiểm tra kết quả. Nếu hệ thống còn bảo trì, cần vận hành đối soát dữ liệu.</p><button class="btn primary" data-backup="relogin">Đăng nhập lại</button></section></div>';return;}
   if([401,403].includes(error.status)&&!monitor){onAuthError();return;}
   if(!root.querySelector('.backup-console'))root.innerHTML='<div class="error-panel ui-alert ui-alert--danger" role="alert"><strong class="ui-alert__title">Không tải được trạng thái sao lưu</strong><p class="ui-alert__message">Kiểm tra kết nối rồi thử lại.</p><div><button class="btn secondary" data-backup="refresh">Thử lại</button></div></div>';
   root.querySelectorAll('[data-backup]').forEach(el=>{if(!['refresh','relogin','return'].includes(el.dataset.backup))el.disabled=true;});
   if(!failed)toast.error('Chưa cập nhật được trạng thái',error.message);failed=true;
  }finally{loading=false;if(!ended)schedule();}
 }
 function openOperation(kind,id){
  if(disposed||working||dialog?.open||monitor)return;
  const archive=data?.backups?.find(item=>item.id===id),destructive=['restore','delete'].includes(kind);
  if(['restore','delete','download'].includes(kind)&&!archive)return;
  const selected=kind==='schedule'?scheduleDraft(data?.schedule||{},view):{frequency:'OFF',hour:2,minute:0,weekday:1};
  const off=kind==='schedule'&&selected.frequency==='OFF';
  const titles={create:'Tạo bản sao lưu?',restore:'Khôi phục bản sao lưu?',delete:'Xóa bản sao lưu?',download:'Tải bản sao lưu về máy?',schedule:off?'Tắt sao lưu tự động?':'Lưu cấu hình sao lưu?'};
  const labels={create:'Xác nhận sao lưu',restore:'Xác nhận khôi phục',delete:'Xóa bản sao lưu',download:'Tải file ZIP',schedule:'Lưu lịch trình'};
  const messages={create:'Hệ thống tạo một bản sao mới trong kho riêng của máy chủ.',restore:'Dữ liệu hiện tại của toàn hệ thống sẽ được thay bằng dữ liệu trong bản sao này.',delete:'Bản sao lưu này sẽ bị xóa vĩnh viễn khỏi máy chủ và không thể hoàn tác.',download:'File ZIP chứa dữ liệu của nhà hàng. Chỉ lưu ở nơi bạn kiểm soát.',schedule:off?'Máy chủ sẽ ngừng tự tạo bản sao cho đến khi bạn bật lại lịch.':'Lịch tự động mới được áp dụng ngay sau khi lưu.'};
  const infos={
   create:{title:'Bản sao gồm',items:['PostgreSQL, MongoDB ứng dụng và dữ liệu AI.','Ảnh local nếu có; không gồm ảnh cloud hoặc source code.','SQL và MongoDB được lấy tuần tự.']},
   restore:{title:'Sau khi khôi phục',items:['Dữ liệu hiện tại của tất cả chi nhánh bị thay thế.','Hệ thống tạo bản SAFETY trước và tạm dừng nghiệp vụ.','Tài khoản và Authenticator trở về thời điểm của bản sao; cần đăng nhập lại.','Ảnh cloud không được khôi phục.']},
   delete:{title:'Lưu ý',items:['Không thể hoàn tác sau khi xóa.','Kho vẫn phải giữ ít nhất một bản hoàn chỉnh khác.']},
   schedule:off?{title:'Khi tắt lịch',items:['Chỉ còn sao lưu thủ công bằng nút Sao lưu ngay.','Các bản đã có vẫn được giữ nguyên.']}:null,
  };
  const tone=['restore','delete'].includes(kind)?'danger':off?'warning':'primary';
  const details=archive?[['Mã bản sao',backupCode(archive.id)],['Thời gian',dateTime(archive.createdAt)],['Dung lượng',backupSize(archive.bytes)],['Loại',backupTriggerLabel(archive.trigger)]]:[];
  const settings=kind==='schedule'?`<div class="bk-modal-fields"><label class="field"><span>Tần suất</span><select name="frequency">${[['OFF','Tắt tự động'],['HOURLY','Hằng giờ'],['DAILY','Hằng ngày'],['WEEKLY','Hằng tuần']].map(([value,label])=>`<option value="${value}" ${selected.frequency===value?'selected':''}>${label}</option>`).join('')}</select></label><label class="field" data-day-field><span>Ngày trong tuần</span><select name="weekday">${['Chủ nhật','Thứ hai','Thứ ba','Thứ tư','Thứ năm','Thứ sáu','Thứ bảy'].map((label,i)=>`<option value="${i}" ${selected.weekday===i?'selected':''}>${label}</option>`).join('')}</select></label><label class="field" data-hour-field><span>Giờ (UTC+7)</span><input name="hour" type="number" min="0" max="23" value="${selected.hour??2}" required></label><label class="field" data-minute-field><span>Phút</span><input name="minute" type="number" min="0" max="59" value="${selected.minute??0}" required></label></div><p class="form-help">Theo giờ Việt Nam (UTC+7). Khi máy chủ ngừng hoạt động, lịch quá hạn được chạy một lần khi dịch vụ trở lại.</p>`:'';
  dialog=document.createElement('dialog');const currentDialog=dialog;dialog.className=`app-confirm app-confirm--${tone} backup-confirm`;dialog.setAttribute('aria-labelledby','backup-confirm-title');
  const fields=`${settings}${kind==='restore'?'<label class="field bk-ack"><span><input name="credentialsConfirmed" type="checkbox" required> Tôi có tài khoản ADMIN và Authenticator còn hiệu lực trong bản sao này.</span></label>':''}${destructive?'<label class="field"><span>Nhập CONFIRM để xác nhận</span><input name="confirmation" autocomplete="off" pattern="CONFIRM" required placeholder="CONFIRM"></label>':''}<label class="field"><span>Mã Authenticator mới</span><input name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required placeholder="6 chữ số"></label><p class="form-help">Không dùng lại mã vừa đăng nhập hoặc xác nhận thao tác trước.</p>`;
  dialog.innerHTML=confirmBodyHtml({tone,title:titles[kind],message:messages[kind],info:infos[kind]||null,details,fieldsHtml:fields,confirmLabel:labels[kind],errorClass:'backup-create-error',id:'backup-confirm'});
  clearTimeout(timer);
  const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]');
  const validate=()=>{if(kind==='schedule'){const f=form.elements.frequency.value;form.querySelector('[data-day-field]').hidden=f!=='WEEKLY';form.querySelector('[data-hour-field]').hidden=f==='HOURLY'||f==='OFF';form.querySelector('[data-minute-field]').hidden=f==='OFF';}submit.disabled=working||!/^\d{6}$/.test(form.elements.code.value)||(destructive&&form.elements.confirmation.value!=='CONFIRM')||!form.checkValidity();};
  form.addEventListener('input',validate);form.addEventListener('change',validate);validate();
  form.querySelector('[data-confirm=cancel]').onclick=()=>{if(!working)currentDialog.close();};
  dialog.addEventListener('cancel',event=>{if(working)event.preventDefault();});
  dialog.addEventListener('click',event=>{if(event.target===currentDialog&&!working)currentDialog.close();});
  dialog.addEventListener('close',()=>{currentDialog.remove();if(dialog===currentDialog)dialog=null;if(!disposed)root.querySelector('[data-backup=create]')?.focus();schedule();},{once:true});
  form.onsubmit=async event=>{
   event.preventDefault();if(working||!form.reportValidity()||destructive&&form.elements.confirmation.value!=='CONFIRM')return;
   const code=form.elements.code.value.trim(),body={code,...(destructive?{confirmation:form.elements.confirmation.value}:{})};
   if(kind==='schedule')body.schedule={frequency:form.elements.frequency.value,hour:Number(form.elements.hour.value),minute:Number(form.elements.minute.value),weekday:Number(form.elements.weekday.value)};
   working=true;submit.disabled=true;submit.textContent=kind==='download'?'Đang tải ZIP…':'Đang gửi…';showConfirmError(form,'');form.elements.code.disabled=true;
   try{
    const path=kind==='create'?'/api/admin/backups':kind==='schedule'?'/api/admin/backups/schedule':`/api/admin/backups/${encodeURIComponent(id)}${kind==='delete'?'':'/'+kind}`;
    if(kind==='restore')body.credentialsConfirmed=form.elements.credentialsConfirmed.checked;
    const result=await request(path,{method:kind==='delete'?'DELETE':'POST',body,...(kind==='download'?{responseType:'blob'}:{})});
    if(disposed)return;
    form.elements.code.value='';
    if(kind==='restore'){monitor={id:result.id,token:result.monitorToken};sessionStorage.setItem(monitorKey,JSON.stringify(monitor));}
    if(kind==='create'){
     // Show the accepted job immediately, even before the next inventory response.
     data={...data,activeJob:result,capability:{...data.capability,canCreate:false,canRestore:false,canManageArchives:false,reason:'Tác vụ sao lưu đang chạy. Các thao tác khác sẽ mở lại khi hoàn tất.'}};
     renderInventory();
    }
    if(kind==='download'){const url=URL.createObjectURL(result),link=document.createElement('a');link.href=url;link.download=`${id}.zip`;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
    if(kind==='schedule')resetScheduleDraft();
    working=false;currentDialog.close();
    if(['create','restore'].includes(kind))toast.info('Đã tiếp nhận yêu cầu',kind==='restore'?'Tác vụ khôi phục đang chạy nền.':'Tác vụ sao lưu đang chạy nền.');
    else toast.success(kind==='delete'?'Đã xóa bản sao lưu':kind==='schedule'?'Đã lưu cấu hình sao lưu':'Đã tải bản sao lưu',kind==='delete'?'Bản sao lưu đã được gỡ khỏi máy chủ.':kind==='schedule'?'Lịch tự động mới đã được áp dụng.':'Tệp sao lưu đã được tải về máy.');
    await refresh();
   }catch(error){if(disposed)return;toast.error(kind==='schedule'?'Không lưu được cấu hình':'Không thể hoàn tất thao tác',error.message);showConfirmError(form,error.message,'Không thể hoàn tất thao tác');form.elements.code.value='';}
   finally{working=false;if(dialog===currentDialog){form.elements.code.disabled=false;submit.textContent=labels[kind];validate();form.elements.code.focus();}}
  };
  document.body.append(dialog);dialog.showModal();(destructive?form.elements.confirmation:form.elements.code).focus();
 }
 const click=event=>{
  root.querySelectorAll('.bk-row-menu[open]').forEach(el=>{if(!el.contains(event.target))el.open=false;});
  const button=event.target.closest('[data-backup]');if(!button||button.disabled)return;
  const kind=button.dataset.backup;
  button.closest('.bk-row-menu')?.removeAttribute('open');
  if(kind==='refresh')void refresh();
  else if(['tab-archives','tab-activity','tab-settings'].includes(kind)){view.tab=kind.slice(4);renderInventory();}
  else if(kind==='open-settings'){view.tab='settings';renderInventory();root.querySelector('[data-backup="tab-settings"]')?.focus({preventScroll:true});}
  else if(kind==='audit-details'){view.auditDetailId=button.dataset.jobId;renderInventory();root.querySelector('.bk-audit-detail h3')?.focus({preventScroll:true});root.querySelector('.bk-audit-detail')?.scrollIntoView({block:'nearest'});}
  else if(kind==='close-audit-detail'){view.auditDetailId=null;renderInventory();}
  else if(kind==='clear-audit'){Object.assign(view,{auditQuery:'',auditOperation:'',auditState:'',auditPage:1});renderInventory();}
  else if(kind==='schedule-reset'){resetScheduleDraft();renderInventory();}
  else if(kind==='audit-goto'){const page=Number(button.dataset.page);if(Number.isInteger(page)&&page>=1){view.auditPage=page;renderInventory();root.querySelector('.bk-page-number[aria-current]')?.focus({preventScroll:true});}}
  else if(kind==='audit-previous'||kind==='audit-next'){view.auditPage+=kind==='audit-next'?1:-1;renderInventory();root.querySelector(`[data-backup="${kind}"]`)?.focus({preventScroll:true});}
  else if(kind==='export-audit'){const url=URL.createObjectURL(new Blob([backupAuditCsv(data.jobs||[],view)],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download=`backup-activity-${new Date().toISOString().slice(0,10)}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  else if(kind==='details'){view.detailId=button.dataset.archiveId;onDetail(view.detailId);renderInventory();root.querySelector('.bk-detail-page h1')?.focus({preventScroll:true});}
  else if(kind==='close-details'){view.detailId=null;onDetail(null);renderInventory();root.querySelector('.bk-tabs [aria-current]')?.focus({preventScroll:true});}
  else if(kind==='clear-filters'){Object.assign(view,{query:'',type:'',from:'',to:'',page:1});renderInventory();}
  else if(kind==='previous-page'||kind==='next-page'){view.page+=kind==='next-page'?1:-1;renderInventory();root.querySelector(`[data-backup="${kind}"]`)?.focus({preventScroll:true});}
  else if(kind==='goto-page'){const page=Number(button.dataset.page);if(Number.isInteger(page)&&page>=1){view.page=page;renderInventory();root.querySelector('.bk-page-number[aria-current]')?.focus({preventScroll:true});}}
  else if(kind==='relogin'){clearBackupMonitor();onAuthError();}
  else if(kind==='return'){clearBackupMonitor();monitor=null;void refresh();}
  else if(['create','restore','delete','download','schedule'].includes(kind))openOperation(kind,button.dataset.archiveId);
 };
 const filterChange=event=>{
  const field=event.target.dataset.backupFilter;if(!field||!data)return;
  // Search reacts as the user types; native date/select controls commit on change.
  if(!Object.hasOwn(view,field))return;
  if(field==='scheduleEnabled'){if(event.type!=='change')return;const current=scheduleDraft(data.schedule||{},view).frequency;view.scheduleFrequency=event.target.checked?(current==='OFF'?(data.schedule?.frequency&&data.schedule.frequency!=='OFF'?data.schedule.frequency:'DAILY'):current):'OFF';renderInventory();return;}
  if(field.startsWith('schedule')){view[field]=event.target.value;if(event.type==='change')renderInventory();return;}
  if(['query','auditQuery'].includes(field)!==(event.type==='input'))return;
  view[field]=event.target.value;if(field.startsWith('audit'))view.auditPage=1;else view.page=1;renderInventory();
 };
 const toggle=event=>{if(event.target.matches('.bk-row-menu')&&event.target.open)root.querySelectorAll('.bk-row-menu[open]').forEach(el=>{if(el!==event.target)el.open=false;});};
 const keydown=event=>{if(event.key==='Escape')root.querySelectorAll('.bk-row-menu[open]').forEach(el=>{el.open=false;el.querySelector('summary')?.focus();});};
 const menus=bindRowMenus(root,{menuSelector:'.bk-row-menu'});
 root.addEventListener('click',click);root.addEventListener('input',filterChange);root.addEventListener('change',filterChange);root.addEventListener('toggle',toggle,true);root.addEventListener('keydown',keydown);if(initialData){data=initialData;renderInventory();}
 // Data that was fetched a moment ago (sidebar prefetch) is not fetched again; polling continues.
 const ready=initialData&&initialFresh?Promise.resolve(schedule()):refresh();
 return{ready,showDetail(id){view.detailId=id||null;if(data)renderInventory();root.querySelector(id?'.bk-detail-page h1':'.bk-tabs [aria-current]')?.focus({preventScroll:true});},destroy(){disposed=true;menus.destroy();clearTimeout(timer);root.removeEventListener('click',click);root.removeEventListener('input',filterChange);root.removeEventListener('change',filterChange);root.removeEventListener('toggle',toggle,true);root.removeEventListener('keydown',keydown);if(dialog){dialog.close();dialog.remove();dialog=null;}}};
}

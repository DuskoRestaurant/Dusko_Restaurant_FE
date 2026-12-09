import {alertMarkup} from '@dusko/ui/components/feedback.js';
import {tableMarkup,tableFrame,statusBadge,normalizePageSize,pageSizeSelect} from '@dusko/ui/components/admin-components.js';
import {backupAuditHtml,backupOverviewHtml,backupSettingsHtml} from './backup-management.js';
import { escapeHtml as e, dateTime } from '@dusko/core/api.js';

export const backupSize = value => {
  const bytes=Number(value);if(!Number.isFinite(bytes))return '—';
  const unit=bytes>=1024**3?'GB':bytes>=1024**2?'MB':bytes>=1024?'KB':'B';
  return `${new Intl.NumberFormat('vi-VN',{maximumFractionDigits:1}).format(bytes/({GB:1024**3,MB:1024**2,KB:1024,B:1}[unit]))} ${unit}`;
};
export function backupAgeLabel(createdAt,checkedAt) {
  const elapsed=Date.parse(checkedAt)-Date.parse(createdAt);
  if(!Number.isFinite(elapsed)||elapsed<0)return '';
  const minutes=Math.floor(elapsed/60000);
  if(minutes<1)return 'Vừa xong';
  if(minutes<60)return `${minutes} phút trước`;
  const hours=Math.floor(minutes/60);
  return hours<24?`${hours} giờ trước`:`${Math.floor(hours/24)} ngày trước`;
}
export const backupStates={QUEUED:'Đang chờ',RUNNING:'Đang chạy',COMPLETED:'Thành công',FAILED:'Thất bại',INTERRUPTED:'Gián đoạn'};
const operations={BACKUP:'Sao lưu',RESTORE:'Khôi phục',DELETE:'Xóa bản sao',DOWNLOAD:'Tải về',SCHEDULE:'Cấu hình lịch'};
const phases={PREPARING:'Chuẩn bị',POSTGRES:'Sao lưu PostgreSQL',MONGO_APP:'Sao lưu dữ liệu ứng dụng',MONGO_AI:'Sao lưu dữ liệu AI',UPLOADS:'Sao lưu ảnh local',CHECKSUMS:'Đối chiếu SHA-256',VALIDATING:'Kiểm tra bản sao',SAFETY_BACKUP:'Tạo bản sao an toàn trước khôi phục',RESTORE_SQL:'Khôi phục PostgreSQL',RESTORE_MONGO_APP:'Khôi phục dữ liệu ứng dụng',RESTORE_MONGO_AI:'Khôi phục dữ liệu AI',RESTORE_UPLOADS:'Khôi phục ảnh local',VERIFY_RESTORE:'Kiểm tra và thu hồi phiên đăng nhập',PACKAGING:'Đóng gói ZIP',DELETING:'Xóa bản sao',COMPLETED:'Hoàn tất'};
const svg=(path,cls='')=>`<svg class="${cls}" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
const icons={eye:svg('M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6'),back:svg('M19 12H5 M11 6l-6 6 6 6'),check:svg('M5 12.5l4.5 4.5L19 7.5'),file:svg('M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z M14 3v5h5'),shield:svg('M12 3l8 3v5c0 5-4 8-8 10-4-2-8-5-8-10V6l8-3 M8 12l3 3 5-6'),clock:svg('M12 8v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0'),disk:svg('M4 7l2-4h12l2 4v13H4V7 M4 14h16 M8 17h1 M15 17h1'),backup:svg('M12 16V4 M8 8l4-4 4 4 M4 14v6h16v-6'),restore:svg('M4 10a8 8 0 1 1 1 8 M4 4v6h6'),download:svg('M12 3v12 M8 11l4 4 4-4 M4 16v5h16v-5'),trash:svg('M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7'),schedule:svg('M5 5h14v16H5V5 M8 3v4 M16 3v4 M5 10h14 M9 14h1 M14 14h1')};
const action=(label,kind,id='',disabled=false,reason='')=>`<button class="bk-action bk-action--${kind==='restore'||kind==='delete'?'danger':'neutral'}" data-backup="${kind}" data-archive-id="${e(id)}" ${disabled?'disabled':''} title="${e(reason||label)}">${icons[kind==='delete'?'trash':kind]||''}<span>${label}</span></button>`;
const badge=(label,tone='neutral')=>statusBadge(label,{tone,className:'bk-badge'});

export function backupArchiveView(backups,view={}) {
  const query=String(view.query||'').trim().toLocaleLowerCase('vi');
  const items=backups.filter(item=>{
    const stamp=Date.parse(item.createdAt),day=Number.isFinite(stamp)?new Date(stamp+7*3600000).toISOString().slice(0,10):'';
    return (!query||`${item.id||''} ${item.requestedByName||''} ${dateTime(item.createdAt)}`.toLocaleLowerCase('vi').includes(query))
      &&(!view.type||item.trigger===view.type)&&(!view.from||day>=view.from)&&(!view.to||day<=view.to);
  });
  const pageSize=normalizePageSize(view.pageSize);
  const pages=Math.max(1,Math.ceil(items.length/pageSize)),page=Math.max(1,Math.min(pages,Number(view.page)||1));
  return {items:items.slice((page-1)*pageSize,page*pageSize),total:items.length,page,pages,pageSize};
}

const triggerLabel=value=>({AUTO:'Tự động',SAFETY:'Trước khôi phục',MANUAL:'Thủ công'})[value]||'Thủ công';
export const backupTriggerLabel=triggerLabel;
// Short, readable code: the 8-hex block of a UUID id, else the last 8 characters.
export const backupCode=id=>'BK-'+String(id?.match(/([a-f0-9]{8})-[a-f0-9-]{27}$/i)?.[1]||String(id||'').slice(-8)||'—').toUpperCase();
const scopeText=item=>`PostgreSQL schema public, MongoDB ứng dụng và AI${item.imageProvider==='local'?', uploads local':'. Không gồm ảnh cloud'}. Không gồm source code, .env hoặc khóa vận hành.`;
export function backupStatusHtml(data,view={}) {
 const backups=data.backups||[],latest=backups[0],jobs=data.jobs||[],active=data.activeJob,cap=data.capability||{},storage=data.storage,schedule=data.schedule||{frequency:'OFF'};
 const tab=['archives','activity','settings'].includes(view.tab)?view.tab:'archives',locked=!!active||!cap.canManageArchives;
 const lastJob=jobs.find(job=>['BACKUP','RESTORE'].includes(job.operation||'BACKUP'));
 const error=!!data.maintenance||!!active?.stalled||['FAILED','INTERRUPTED'].includes(lastJob?.state);
 const age=latest?Math.max(0,Math.floor((Date.parse(data.checkedAt)-Date.parse(latest.createdAt))/3600000)):null;
 const relative=latest?backupAgeLabel(latest.createdAt,data.checkedAt):'';
 const percent=Number.isFinite(storage?.usagePercent)?Math.max(0,Math.min(100,storage.usagePercent)):null;
 const lowDisk=Number.isFinite(storage?.freeBytes)&&storage.freeBytes>=0&&storage.freeBytes<512*1024**2;
 const diskTone=lowDisk?'danger':'normal';
 const frequency={OFF:'Chưa bật',HOURLY:'Hằng giờ',DAILY:'Hằng ngày',WEEKLY:'Hằng tuần'}[schedule.frequency]||'Chưa bật';
 const progress=Math.max(0,Math.min(100,Number(active?.progress)||0)),archiveView=backupArchiveView(backups,view),selected=view.detailId?backups.find(item=>item.id===view.detailId):null;
 const sum=backups.reduce((total,item)=>total+(Number(item.bytes)||0),0),connected=(data.destinations||[{id:'local',name:'Máy chủ',connected:data.availability==='AVAILABLE'}]).filter(item=>item.connected);
 const warnings=[];
 if(data.maintenance||active?.stalled)warnings.push({text:'Cần vận hành đối soát dữ liệu trước khi mở lại nghiệp vụ.',action:'tab-activity',label:'Xem hoạt động'});
 else if(error)warnings.push({text:'Tác vụ sao lưu hoặc khôi phục gần nhất thất bại/gián đoạn.',action:'tab-activity',label:'Kiểm tra lỗi'});
 if(!latest)warnings.push({text:'Chưa ghi nhận bản sao hoàn tất trong kho đang theo dõi.'});
 else if(age>24)warnings.push({text:'Bản sao gần nhất đã hơn 24 giờ. Cân nhắc tạo bản mới theo nhu cầu vận hành.'});

 if(schedule.lastError)warnings.push({text:schedule.lastError,action:'tab-settings',label:'Kiểm tra lịch'});
 if(lowDisk)warnings.push({text:'Dung lượng trống dưới ngưỡng tối thiểu 512 MiB. Cần giải phóng dung lượng trước khi sao lưu.',action:'tab-settings',label:'Xem dung lượng'});
 const issues=[...(!connected.some(item=>item.id!=='local')?['Chưa ghi nhận bản sao ngoài máy chủ; mất volume có thể làm mất cả các bản local.']:[]),...(!data.restoreVerified?['Chưa có kết quả kiểm chứng khôi phục cho các bản trong kho này.']:[]),'Danh sách dựa trên manifest; chưa đối chiếu lại toàn bộ checksum khi tải trang.'];
 const header=`<div class="page-head bk-heading"><div><h1>Sao lưu dữ liệu</h1></div><div class="bk-heading-actions"><button class="btn secondary bk-secondary" data-backup="open-settings">${icons.schedule}Cấu hình</button><button class="btn primary bk-primary" data-backup="create" ${cap.canCreate?'':'disabled'}>${icons.backup}Sao lưu ngay</button></div></div>`;
 const running=active?`<section class="bk-running" aria-live="polite"><div class="bk-running-head"><div>${badge(backupStates[active.state]||'Đang xử lý',active.stalled?'danger':'info')}<strong>${e(operations[active.operation||'BACKUP'])} · ${e(phases[active.phase]||'Chuẩn bị')}</strong></div><b>${progress}%</b></div><progress class="bk-meter" max="100" value="${progress}" aria-label="Tiến độ tác vụ">${progress}%</progress><small>Tiến độ theo công đoạn · tác vụ tiếp tục chạy khi đóng trang</small>${active.message?`<p class="bk-error">${e(active.message)}</p>`:''}</section>`:'';
 const overview=backupOverviewHtml({data,backups,latest,relative,percent,diskTone,frequency,schedule,sum,issues,icons,size:backupSize});
 const warningHtml=item=>`<span>${e(item.text)}</span>${item.action?`<button class="btn text" data-backup="${item.action}" ${item.action==='schedule'&&locked?'disabled':''}>${e(item.label)}</button>`:''}`;
 const attention=warnings.length?`<section class="bk-attention ui-alert ui-alert--warning" aria-label="Lưu ý vận hành"><strong class="ui-alert__title">Cần chú ý · ${warnings.length} lưu ý vận hành</strong><ul class="ui-alert__message">${warnings.length<=2?warnings.map(item=>`<li>${warningHtml(item)}</li>`).join(''):`<li>${warningHtml(warnings[0])}</li><li><details data-backup-detail="more-warnings"><summary>${warnings.length-1} lưu ý vận hành khác</summary><ul>${warnings.slice(1).map(item=>`<li>${warningHtml(item)}</li>`).join('')}</ul></details></li>`}</ul></section>`:'';
 const tabs=`<nav class="bk-tabs" aria-label="Mục quản trị sao lưu">${[['archives','Bản sao lưu'],['activity','Nhật ký hoạt động'],['settings','Cấu hình']].map(([id,label])=>`<button data-backup="tab-${id}" ${tab===id?'aria-current="page"':''}>${label}</button>`).join('')}</nav>`;
 const filters=`<div class="bk-date-filters"><div class="bk-filters" role="search" aria-label="Lọc theo thời gian"><label><span class="bk-sr-only">Từ ngày</span><input type="date" data-backup-filter="from" value="${e(view.from||'')}" title="Từ ngày"></label><span class="bk-date-sep" aria-hidden="true">–</span><label><span class="bk-sr-only">Đến ngày</span><input type="date" data-backup-filter="to" value="${e(view.to||'')}" title="Đến ngày"></label><button class="btn text bk-clear-filters" data-backup="clear-filters">Xóa bộ lọc</button></div></div>`;
 const toolbar=`<div class="bk-list-toolbar"><label class="bk-list-search ui-search"><span class="bk-sr-only">Tìm bản sao lưu</span><span class="ui-search__icon" aria-hidden="true">⌕</span><input type="search" data-backup-filter="query" value="${e(view.query||'')}" placeholder="Tìm mã bản sao, người tạo…"></label><label class="bk-list-type"><span class="bk-sr-only">Loại sao lưu</span><select data-backup-filter="type">${[['','Tất cả loại sao lưu'],['MANUAL','Thủ công'],['AUTO','Tự động'],['SAFETY','Trước khôi phục']].map(([value,label])=>`<option value="${value}" ${view.type===value?'selected':''}>${label}</option>`).join('')}</select></label>${filters}<button class="btn secondary bk-refresh" data-backup="refresh">Làm mới</button></div>`;
 const table=archiveView.items.length?`<div class="table-scroll ui-table-scroll">${tableMarkup({headers:["M\u00e3 b\u1ea3n sao", "Th\u1eddi gian", "Lo\u1ea1i", "Dung l\u01b0\u1ee3ng", "Tr\u1ea1ng th\u00e1i", "Thao t\u00e1c"],rowsHtml:archiveView.items.map(item=>`<tr><td data-label="Mã bản sao"><button class="bk-record-link" data-backup="details" data-archive-id="${e(item.id)}" title="${e(item.id)}">${e(backupCode(item.id))}</button></td><td data-label="Thời gian"><strong title="${e(item.requestedByName||'')}" >${e(dateTime(item.createdAt))}</strong></td><td data-label="Loại">${badge(triggerLabel(item.trigger),item.trigger==='AUTO'?'info':'neutral')}</td><td data-label="Dung lượng">${e(backupSize(item.bytes))}</td><td data-label="Trạng thái">${badge('Hoàn tất','success')}</td><td data-label="Thao tác"><details class="bk-row-menu" data-backup-detail="archive-${e(item.id)}"><summary aria-label="Thao tác bản sao ${e(dateTime(item.createdAt))}" title="Thao tác"><span aria-hidden="true">⋮</span></summary><div class="bk-menu-items" data-row-menu-panel role="menu"><button class="bk-action bk-action--neutral" data-backup="details" data-archive-id="${e(item.id)}">${icons.eye}<span>Xem chi tiết</span></button>${action('Tải về','download',item.id,locked)}<div class="bk-menu-danger">${action('Khôi phục','restore',item.id,locked||!cap.canRestore||!item.canRestore,item.restoreReason||cap.restoreReason||'Ghi đè dữ liệu toàn hệ thống')}${action('Xóa','delete',item.id,locked||(data.totalBackups??backups.length)<=1,'Giữ lại ít nhất một bản hoàn chỉnh')}</div></div></details></td></tr>`).join(''),className:'bk-archive-table'})}</div>`:`<div class="bk-empty"><h3>${backups.length?'Không có bản sao phù hợp':'Chưa có bản sao lưu'}</h3><p>${backups.length?'Thử đổi ngày, loại hoặc từ khóa tìm kiếm.':'Tạo bản đầu tiên bằng nút Sao lưu ngay.'}</p></div>`;
 const pageNumbers=[...new Set([1,archiveView.page-1,archiveView.page,archiveView.page+1,archiveView.pages].filter(n=>n>=1&&n<=archiveView.pages))].sort((a,b)=>a-b);
 const pagination=`<div class="bk-pagination" data-page="${archiveView.page}"><div class="bk-pagination-meta"><label>Số dòng mỗi trang ${pageSizeSelect({value:archiveView.pageSize,attributes:'data-backup-filter="pageSize"'})}</label><span class="bk-total">Tổng: ${archiveView.total} dòng</span></div><nav aria-label="Phân trang bản sao lưu"><span class="bk-page-label bk-sr-only">Trang ${archiveView.page} / ${archiveView.pages}</span><button class="btn secondary" data-backup="goto-page" data-page="1" ${archiveView.page<=1?'disabled':''} aria-label="Trang đầu">«</button><button class="btn secondary" data-backup="previous-page" ${archiveView.page<=1?'disabled':''} aria-label="Trang trước">‹</button>${pageNumbers.map((n,i)=>`${i&&n>pageNumbers[i-1]+1?'<span class="bk-page-gap">…</span>':''}<button class="btn secondary bk-page-number" data-backup="goto-page" data-page="${n}" ${n===archiveView.page?'aria-current="page"':''} aria-label="Trang ${n}">${n}</button>`).join('')}<button class="btn secondary" data-backup="next-page" ${archiveView.page>=archiveView.pages?'disabled':''} aria-label="Trang sau">›</button><button class="btn secondary" data-backup="goto-page" data-page="${archiveView.pages}" ${archiveView.page>=archiveView.pages?'disabled':''} aria-label="Trang cuối">»</button></nav></div>`;
 const detail='';
 const archives=`<section class="bk-archives" aria-label="Danh sách bản sao lưu">${toolbar}${data.truncated?'<p class="bk-footnote">Bộ lọc chỉ áp dụng cho các bản đã tải; kho còn bản chưa được liệt kê.</p>':''}${tableFrame({className:'bk-table-frame',contentHtml:table,footerHtml:pagination})}${detail}${data.invalidCount?`<p class="bk-footnote">${e(data.invalidCount)} thư mục chưa hoàn tất hoặc thiếu manifest hợp lệ.</p>`:''}</section>`;
 const activity=backupAuditHtml(jobs,view);
 const settings=backupSettingsHtml({data,locked,frequency,schedule,connected,storage,issues,size:backupSize,icons,view});
 if(selected)return backupDetailHtml(selected,{data,cap,locked,backups});
 return `<div class="backup-console">${header}${overview}${attention}${!cap.canCreate?alertMarkup({tone:'info',title:'Chưa thể tạo bản sao lưu',message:cap.reason||'Chức năng tạo backup chưa được bật trên máy chủ.',className:'bk-capability',tag:'div'}):''}${running}${tabs}${tab==='archives'?archives:tab==='activity'?activity:settings}</div>`;
}


// Dedicated detail page for one archive (route ?page=backups&backup=<id>).
export function backupDetailHtml(item,{data={},cap={},locked=false,backups=[]}={}){
 const restoreDisabled=locked||!cap.canRestore||!item.canRestore,deleteDisabled=locked||(data.totalBackups??backups.length)<=1;
 const row=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
 const included=['PostgreSQL · schema public','MongoDB ứng dụng','MongoDB dữ liệu AI',...(item.imageProvider==='local'?['Ảnh uploads local']:[])];
 const excluded=[...(item.imageProvider==='local'?[]:['ảnh cloud']),'source code, .env và khóa vận hành'];
 const card=(title,icon,tint,body,extra='')=>`<section class="bk-detail-card ${extra}"><header class="bk-settings-card__head"><span class="bk-settings-badge bk-settings-badge--${tint}" aria-hidden="true">${icon}</span><div><h3>${title}</h3></div></header>${body}</section>`;
 const summary=card('Thông tin chung',icons.file,'teal',`<dl class="bk-detail-list">${row('Mã bản sao',`<strong>${e(backupCode(item.id))}</strong><small title="${e(item.id)}">${e(item.id)}</small>`)}${row('Thời gian tạo',e(dateTime(item.createdAt)))}${row('Loại',badge(triggerLabel(item.trigger),item.trigger==='AUTO'?'info':'neutral'))}${row('Dung lượng',e(backupSize(item.bytes)))}${row('Trạng thái',badge('Hoàn tất','success'))}${row('Người tạo',e(item.requestedByName||(item.requestedBy?'Tài khoản #'+item.requestedBy:'Chưa ghi nhận')))}</dl>`);
 const contents=card('Thành phần sao lưu',icons.backup,'blue',`<p class="bk-detail-note">Phạm vi: Toàn hệ thống · tất cả chi nhánh.</p><ul class="bk-detail-checks">${included.map(text=>`<li class="is-included">${icons.check}<span>${e(text)}</span></li>`).join('')}${excluded.map(text=>`<li class="is-excluded"><span aria-hidden="true">–</span><span>Không gồm ${e(text)}</span></li>`).join('')}</ul>`);
 const integrity=card('Kiểm tra toàn vẹn',icons.shield,'violet',`<dl class="bk-detail-list">${row('Tệp trong manifest',Number.isFinite(item.artifactCount)?`${e(item.artifactCount)} tệp · mỗi tệp có SHA-256`:'Có SHA-256 cho từng tệp')}${row('Đồng nhất giữa CSDL',item.consistentAcrossDatabases?'Có snapshot đồng thời':'Không · SQL và MongoDB lấy tuần tự')}${row('Khả năng khôi phục',item.canRestore?'Tương thích môi trường hiện tại':e(item.restoreReason||'Chưa xác định'))}${row('Kiểm tra khôi phục','Chưa có kết quả kiểm tra khôi phục')}</dl><p class="bk-detail-note">Khi khôi phục, hệ thống đối chiếu lại toàn bộ checksum trước khi ghi dữ liệu.</p>`);
 const actions=`<section class="bk-detail-actions" aria-label="Thao tác với bản sao"><div><h3>Thao tác</h3><p>Khôi phục ghi đè dữ liệu hiện tại của toàn hệ thống, tự tạo bản SAFETY và tạm dừng nghiệp vụ. Mỗi thao tác cần mã Authenticator mới.</p></div><div class="bk-detail-buttons"><button class="btn secondary bk-detail-btn" data-backup="download" data-archive-id="${e(item.id)}" ${locked?'disabled':''}>${icons.download}Tải xuống</button><button class="btn secondary bk-detail-btn bk-detail-btn--danger" data-backup="delete" data-archive-id="${e(item.id)}" ${deleteDisabled?'disabled':''} title="${deleteDisabled?'Giữ lại ít nhất một bản hoàn chỉnh':'Xóa bản sao'}">${icons.trash}Xóa</button><button class="btn primary bk-detail-btn bk-detail-btn--restore" data-backup="restore" data-archive-id="${e(item.id)}" ${restoreDisabled?'disabled':''} title="${e(item.restoreReason||cap.restoreReason||'Ghi đè dữ liệu hiện tại')}">${icons.restore}Khôi phục</button></div></section>`;
 return `<div class="backup-console bk-detail-page"><div class="bk-detail-head"><button class="bk-back" data-backup="close-details">${icons.back}Quay lại</button><div class="page-head bk-heading"><div><h1 tabindex="-1">Bản sao lưu ${e(backupCode(item.id))}</h1><p class="bk-detail-sub">${e(dateTime(item.createdAt))} · ${e(triggerLabel(item.trigger))} · ${e(backupSize(item.bytes))}</p></div></div></div><div class="bk-detail-grid">${summary}${contents}${integrity}</div>${actions}</div>`;
}

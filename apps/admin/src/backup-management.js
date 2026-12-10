// Backup activity log (filter, CSV) and the schedule draft. The markup is pages/backup-view.jsx.
import {dateTime} from '@dusko/core/api.js';
import {normalizePageSize} from '@dusko/ui/components/admin-components.js';

export const auditOperations={BACKUP:'Tạo bản sao lưu',RESTORE:'Khôi phục dữ liệu',DELETE:'Xóa bản sao lưu',DOWNLOAD:'Tải bản sao lưu',SCHEDULE:'Thay đổi lịch sao lưu'};
export const auditStates={QUEUED:'Đang chờ',RUNNING:'Đang chạy',COMPLETED:'Thành công',FAILED:'Thất bại',INTERRUPTED:'Gián đoạn'};
const actor=job=>job.requestedByName||(job.requestedBy?`Tài khoản #${job.requestedBy}`:'Chưa ghi nhận');
const operation=job=>auditOperations[job.operation||'BACKUP']||'Sự kiện khác';
export function backupAuditView(jobs,view={}){
 const query=String(view.auditQuery||'').trim().toLocaleLowerCase('vi');
 const records=jobs.filter(job=>(!view.auditOperation||(job.operation||'BACKUP')===view.auditOperation)&&(!view.auditState||job.state===view.auditState)&&(!query||[job.id,job.backupId,actor(job),operation(job),auditStates[job.state],dateTime(job.requestedAt)].join(' ').toLocaleLowerCase('vi').includes(query))).sort((a,b)=>(Date.parse(b.requestedAt)||0)-(Date.parse(a.requestedAt)||0));
 const pageSize=normalizePageSize(view.auditPageSize),pages=Math.max(1,Math.ceil(records.length/pageSize)),page=Math.min(pages,Math.max(1,Math.floor(Number(view.auditPage)||1)));
 return {records,items:records.slice((page-1)*pageSize,page*pageSize),page,pages,pageSize,total:records.length};
}
// Export only public, allowlisted metadata. Neutralize spreadsheet formulas.
export function backupAuditCsv(jobs,view={}){
 const cell=value=>`"${String(value??'').replace(/^[\s\uFEFF]*[=+@-]/,match=>"'"+match).replaceAll('"','""')}"`;
 const rows=[['Mã sự kiện','Thời gian','Hành động','Mã bản sao','Người thực hiện','Kết quả'],...backupAuditView(jobs,view).records.map(job=>[job.id,dateTime(job.requestedAt),operation(job),job.backupId,actor(job),auditStates[job.state]||'Chưa xác định'])];
 return '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n');
}
export const scheduleFrequencies={HOURLY:'Hằng giờ',DAILY:'Hằng ngày',WEEKLY:'Hằng tuần'};
const draftKeys={frequency:'scheduleFrequency',weekday:'scheduleWeekday',hour:'scheduleHour',minute:'scheduleMinute'};
// The settings form edits a local draft; the server copy stays the source of
// truth until the MFA-confirmed schedule dialog saves it.
export function scheduleDraft(schedule={},view={}){
 const base={frequency:schedule.frequency||'OFF',weekday:schedule.weekday??1,hour:schedule.hour??2,minute:schedule.minute??0};
 const draft={...base};
 for(const [key,field] of Object.entries(draftKeys))if(view[field]!==null&&view[field]!==undefined)draft[key]=['weekday','hour','minute'].includes(key)&&view[field]!==''?Number(view[field]):view[field];
 const dirty=Object.keys(base).some(key=>String(draft[key])!==String(base[key]));
 const integer=(value,max)=>value!==''&&Number.isInteger(Number(value))&&Number(value)>=0&&Number(value)<=max;
 const problems=draft.frequency==='OFF'?[]:[...(draft.frequency!=='HOURLY'&&!integer(draft.hour,23)?['Giờ chạy phải là số nguyên từ 0 đến 23.']:[]),...(!integer(draft.minute,59)?['Phút phải là số nguyên từ 0 đến 59.']:[])];
 return {...draft,dirty,problems};
}

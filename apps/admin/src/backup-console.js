// Backup console helpers: sizes, ages, labels and the archive list filter. The markup is pages/backup-view.jsx.
import { normalizePageSize } from '@dusko/ui/components/admin-components.js';
import { dateTime } from '@dusko/core/api.js';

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

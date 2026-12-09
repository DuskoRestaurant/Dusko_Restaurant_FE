import test from 'node:test';
import assert from 'node:assert/strict';
import {backupStatusHtml} from '../apps/admin/src/backup-status.js';
import {backupArchiveView,backupAgeLabel} from '../apps/admin/src/backup-console.js';
const base={availability:'AVAILABLE',checkedAt:'2026-10-31T00:00:00Z',backups:[],jobs:[]};
test('backup age shows explicit minutes/hours/days instead of ambiguous zero-hour wording',()=>{
 const createdAt='2026-11-01T05:20:00Z',start=Date.parse(createdAt);
 for(const [seconds,label] of [[0,'Vừa xong'],[59,'Vừa xong'],[60,'1 phút trước'],[3599,'59 phút trước'],[3600,'1 giờ trước'],[86399,'23 giờ trước'],[86400,'1 ngày trước']]){
  const checkedAt=new Date(start+seconds*1000).toISOString();
  assert.equal(backupAgeLabel(createdAt,checkedAt),label);
  const html=backupStatusHtml({...base,checkedAt,backups:[{id:'recent',createdAt}]});
  assert.ok(html.includes(`>${label}</strong>`));assert.ok(!html.includes('giờ này'));
 }
 assert.equal(backupAgeLabel('invalid',createdAt),'');
 assert.equal(backupAgeLabel(createdAt,'invalid'),'');
 assert.equal(backupAgeLabel(createdAt,new Date(start-1).toISOString()),'');
});
test('missing inventory never invents protection or capacity and keeps create disabled',()=>{
 for(const availability of ['NOT_FOUND','UNAVAILABLE','AVAILABLE']){
  const html=backupStatusHtml({...base,availability});
  assert.ok(html.includes('Chưa ghi nhận bản sao'));assert.ok(html.includes('chưa đọc được dung lượng'));
  assert.ok(html.includes('data-backup="create" disabled'));assert.ok(!html.includes('Hệ thống an toàn'));
 }
});
test('archive summary separates server usage from backup footprint and escapes metadata',()=>{
 const data={...base,capability:{canCreate:true,canRestore:true,canManageArchives:true},totalBackups:2,storage:{totalBytes:50*1024**3,usedBytes:15*1024**3,freeBytes:35*1024**3,backupBytes:1024**3,usagePercent:30},backups:[{id:'archive',createdAt:'2026-10-30T20:00:00Z',bytes:1048576,trigger:'AUTO',requestedByName:'<script>',imageProvider:'s3',canRestore:true}]};
 const html=backupStatusHtml(data);
 for(const text of ['Dung lượng máy chủ','Còn 35 GB','30%','Tự động','&lt;script&gt;','data-backup="restore"','data-backup="download"','data-backup="delete"'])assert.ok(html.includes(text),text);
 assert.equal((html.match(/data-backup="create"/g)||[]).length,1);
 assert.ok(!html.includes('bk-workspace'));assert.ok(!html.includes('class="bk-activity"'));
 const settings=backupStatusHtml(data,{tab:'settings'});
 for(const text of ['15 GB / 50 GB','Riêng kho backup: 1 GB','Chưa cấu hình','ADMIN chính','tất cả chi nhánh','Không gồm source code'])assert.ok(settings.includes(text),text);
 const detail=backupStatusHtml(data,{detailId:'archive'});assert.ok(detail.includes('Không gồm ảnh cloud'));assert.ok(detail.includes('SAFETY'));
});
test('active progress and failures are shown without a blanket safety claim',()=>{
 const data={...base,backups:[{createdAt:'2026-10-29T00:00:00Z',bytes:1}],activeJob:{state:'RUNNING',operation:'RESTORE',phase:'RESTORE_SQL',progress:28},capability:{canCreate:false},jobs:[{operation:'DELETE',state:'FAILED',requestedAt:base.checkedAt,requestedByName:'<private>',message:'<error>'}]};
 const html=backupStatusHtml(data);assert.ok(html.includes('28%'));assert.ok(html.includes('Khôi phục PostgreSQL'));assert.ok(html.includes('Đang chạy'));assert.ok(!html.includes('Hệ thống an toàn'));
 data.jobs[0].id='failure';
 const activity=backupStatusHtml(data,{tab:'activity',auditDetailId:'failure'});assert.ok(activity.includes('&lt;private&gt;'));assert.ok(activity.includes('&lt;error&gt;'));assert.ok(!activity.includes('class="bk-archives"'));
});
test('archive filters combine text/type and inclusive Vietnam dates before pagination',()=>{
 const records=Array.from({length:24},(_,i)=>({id:`id-${i}`,requestedByName:'Nguyễn Quản Trị',trigger:i%2?'AUTO':'MANUAL',createdAt:'2026-10-31T16:59:59Z'}));
 records.push({id:'next-day',requestedByName:'Other',trigger:'AUTO',createdAt:'2026-10-31T17:00:00Z'});
 assert.equal(backupArchiveView(records,{query:'nguyễn',type:'AUTO',from:'2026-11-01',to:'2026-11-01'}).total,0);
 const result=backupArchiveView(records,{query:'quản',type:'AUTO',from:'2026-10-31',to:'2026-10-31',page:2,pageSize:10});
 assert.equal(result.total,12);assert.equal(result.pages,2);assert.equal(result.items[0].id,'id-21');
 assert.equal(backupArchiveView(records,{pageSize:5}).pageSize,10,'ten rows is the minimum page size');
 assert.equal(backupArchiveView(records,{from:'2026-11-01',to:'2026-11-01'}).items[0].id,'next-day');
 assert.equal(backupArchiveView(records,{query:'missing',page:999}).page,1);assert.equal(backupArchiveView(records,{page:999}).page,3);
});
test('server usage alone never creates a configured capacity alert; the actual 512 MiB floor does',()=>{
 for(const usagePercent of [0,74,75,79,89,90,100]){
  const html=backupStatusHtml({...base,storage:{usagePercent,freeBytes:1024**3}});
  assert.ok(html.includes('bk-storage--normal'));assert.ok(html.includes(`${usagePercent}%`));assert.ok(!html.includes('dưới ngưỡng tối thiểu'));
 }
 for(const [freeBytes,low] of [[512*1024**2-1,true],[512*1024**2,false],[512*1024**2+1,false]]){
  const html=backupStatusHtml({...base,storage:{usagePercent:79,freeBytes}});assert.equal(html.includes('dưới ngưỡng tối thiểu 512 MiB'),low);
 }
 assert.ok(!backupStatusHtml({...base,storage:{usagePercent:null}}).includes('0%'));
});
test('locks, filtered emptiness, truncation and protection limits remain truthful',()=>{
 const data={...base,truncated:true,capability:{canManageArchives:true,canRestore:true},totalBackups:30,backups:[{id:'a',createdAt:base.checkedAt,canRestore:true}],activeJob:{state:'RUNNING',progress:12}};
 const html=backupStatusHtml(data);assert.ok(html.includes('data-backup="delete" data-archive-id="a" disabled'));assert.ok(html.includes('Bộ lọc chỉ áp dụng cho các bản đã tải'));
 assert.ok(backupStatusHtml(data,{query:'not-found'}).includes('Không có bản sao phù hợp'));
 assert.ok(html.includes('Thiết lập lịch'));const settings=backupStatusHtml(data,{tab:'settings'});assert.ok(settings.includes('Chưa có kết quả kiểm chứng khôi phục'));assert.ok(settings.includes('Chưa ghi nhận bản sao ngoài máy chủ'));assert.ok(!html.includes('Phạm vi bảo vệ'));assert.ok(!html.includes('UTC+7'));
});

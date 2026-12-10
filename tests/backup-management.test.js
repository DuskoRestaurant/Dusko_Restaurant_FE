import test from 'node:test';
import assert from 'node:assert/strict';
import {backupAuditView,backupAuditCsv} from '../apps/admin/src/backup-management.js';

const jobs=Array.from({length:10},(_,i)=>({id:`job-${i}`,backupId:`archive-${i}`,operation:i%2?'SCHEDULE':'BACKUP',requestedByName:i%2?'Quản trị':'Vận hành',requestedAt:`2026-10-${20+i}T12:00:00Z`,state:i%3?'COMPLETED':'FAILED'}));
// Rendering tests of the backup console moved to apps/admin/src/pages/backup-view.test.jsx (same assertions).
test('audit filters combine operation, actor and result before pagination and sort newest first',()=>{
 const result=backupAuditView(jobs,{auditQuery:'vận',auditOperation:'BACKUP',auditState:'COMPLETED'});
 assert.deepEqual(result.items.map(job=>job.id),['job-8','job-4','job-2']);
 assert.equal(backupAuditView(jobs,{auditPage:2}).page,1,'ten jobs fit the default ten-row page');
 assert.equal(backupAuditView(jobs,{auditPageSize:5}).pageSize,10,'ten rows is the minimum page size');
 const many=Array.from({length:25},(_,i)=>({id:`many-${i}`,operation:'BACKUP',requestedAt:new Date(Date.UTC(2026,9,1)+i*3600000).toISOString(),state:'COMPLETED'}));
 assert.equal(backupAuditView(many,{auditPage:2}).items[0].id,'many-14');
 assert.equal(backupAuditView(many,{auditPage:2,auditPageSize:20}).items.length,5);
 assert.equal(backupAuditView(jobs,{auditQuery:'missing',auditPage:999}).page,1);
 assert.equal(backupAuditView(many,{auditPage:999}).page,3);
 assert.equal(backupAuditView(jobs,{auditOperation:'RESTORE'}).total,0);
});
test('CSV exports the entire filtered set, escapes quotes and neutralizes formulas; private metadata is excluded',()=>{
 const data=[...jobs,{id:'job-extra',backupId:'archive-extra',operation:'BACKUP',requestedByName:' \t=HYPERLINK("bad")',requestedAt:'2026-10-31',state:'COMPLETED',monitorToken:'SECRET_TOKEN',code:'SECRET_MFA',metadata:{password:'SECRET_PASSWORD'},message:'SECRET_MESSAGE'}];
 const csv=backupAuditCsv(data,{auditOperation:'BACKUP',auditPage:2});
 assert.ok(csv.startsWith('\uFEFF'));assert.equal(csv.split('\r\n').length,7);
 assert.ok(csv.includes("' \t=HYPERLINK("));assert.ok(csv.includes('""bad""'));
 assert.ok(!csv.includes('SECRET_'));assert.ok(!csv.includes('Thay đổi lịch'));
 assert.equal(backupAuditCsv(jobs,{auditQuery:'missing'}).split('\r\n').length,1);
});

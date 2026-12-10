import test from 'node:test';
import assert from 'node:assert/strict';
import {backupArchiveView,backupAgeLabel} from '../apps/admin/src/backup-console.js';
const base={availability:'AVAILABLE',checkedAt:'2026-10-31T00:00:00Z',backups:[],jobs:[]};
// Rendering tests of the backup console moved to apps/admin/src/pages/backup-view.test.jsx (same assertions).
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

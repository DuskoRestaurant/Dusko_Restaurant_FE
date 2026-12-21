import test from 'node:test';
import assert from 'node:assert/strict';
import {staffShellsFor} from '../apps/staff/src/role-picker.js';
import {canTakePayment,canManage,effectiveRoles} from '@dusko/core/permissions.js';
import {jsonRequest} from '@dusko/core/json-request.js';
test('each employee gets only the areas of their role, and no management access',()=>{
 // Decision 2026-12-21: only cashiers and managers take money, only the kitchen and managers move batches.
 const expected={WAITER:['service'],CASHIER:['cashier','service'],CHEF:['kitchen'],MANAGER:['kitchen','cashier','service'],ADMIN:['kitchen','cashier','service']};
 for(const [role,shells] of Object.entries(expected)){
  assert.deepEqual(staffShellsFor({role}),shells,role);
  assert.equal(canTakePayment({role}),['CASHIER','MANAGER','ADMIN'].includes(role),role);
 }
 assert.deepEqual(staffShellsFor({role:'UNKNOWN'}),[]);
 assert.equal(canTakePayment({role:'UNKNOWN'}),false);
 for(const role of ['WAITER','CASHIER','CHEF'])assert.equal(canManage({role}),false);
 assert.deepEqual(staffShellsFor({role:'UNKNOWN',roles:['CHEF']}),['kitchen']);
 assert.equal(canManage({role:'CASHIER',roles:['MANAGER']}),true);
 assert.deepEqual(effectiveRoles({role:'WAITER',roles:['WAITER','CHEF']}),['WAITER','CHEF']);
});
test('request serializes a kitchen update once and preserves API errors',async()=>{
 const body={status:'COOKING',branchId:1};let options;
 const result=await jsonRequest('', '/api/kds/batches/1/status',{method:'PATCH',body,token:'test',fetcher:async(_,o)=>{options=o;return {ok:true,json:async()=>({data:{id:1}})};}});
 assert.deepEqual(JSON.parse(options.body),body);assert.equal(options.headers.Authorization,'Bearer test');assert.equal(result.id,1);
 await assert.rejects(()=>jsonRequest('','/',{body:JSON.stringify(body)}),/must be an object/);
 await assert.rejects(()=>jsonRequest('','/',{fetcher:async()=>({status:409,ok:false,json:async()=>({error:'Phiên đã đổi',code:'SESSION_CHANGED'})})}),error=>error.status===409&&error.code==='SESSION_CHANGED');
});

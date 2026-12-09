import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
const fsRoot='/@fs/'+path.resolve('.').replace(/\\/g,'/').replace(/^\//,'');
import {assertSurfaceContrast} from './theme-contrast.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const output=path.resolve('../output/operational-trust');await mkdir(output,{recursive:true});
const server=await createServer({root:'apps/admin',configFile:'apps/admin/vite.config.js',server:{host:'127.0.0.1',port:0}});await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true});
const errors=[],mutations=[];
let enough=false;
let orderAttempts=0;
const product={id:1,name:'Cơm gà',sellingPrice:50000};
const serviceProduct={...product,isActive:true,categoryId:1,category:{name:'Món chính'},requiresPreparation:true,canOrder:true,maxOrderQuantity:20};
const table={id:1,tableName:'Bàn 01',status:'SERVING',seatingCapacity:4};
const session={id:'fixture-session',orders:[{id:'accepted-order',orderCode:'HD-001',status:'PENDING',createdAt:new Date(Date.now()-120000).toISOString(),totalAmount:50000,finalAmount:50000,items:[{id:1,quantity:1,kdsStatus:'WAITING',price:50000,product:serviceProduct}]}]};
const source={from:'2026-11-01',to:'2026-11-30',orderCount:2,realOrders:2,syntheticOrders:0,totalQuantity:40,observedDays:2,baselineQuantity:20,daily:[],historicalHours:[]};
const evaluation={eligible:false,model:{samples:10,mae:9.5},baseline:{mae:6.3}};
try {
 const context=await browser.newContext({serviceWorkers:'block'});
 const user={id:1,role:'ADMIN',fullName:'Quản lý kiểm thử',branchId:1};
 await context.addInitScript(user=>{sessionStorage.setItem('dusko_token','fixture');sessionStorage.setItem('dusko_user',JSON.stringify(user));},user);
 await context.route('**/api/**',async route=>{
  const req=route.request(),url=new URL(req.url());let data;
  if(req.method()==='POST')mutations.push({path:url.pathname,body:req.postDataJSON()});
  if(url.pathname==='/api/bootstrap')data={user,branches:[{id:1,name:'Chi nhánh kiểm thử'}],branchId:1,page:'forecast',resources:{forecast:[]}};
  else if(url.pathname==='/api/catalog/products')data=[serviceProduct];
  else if(url.pathname==='/api/catalog/branches/1/tables')data=[table];
  else if(url.pathname==='/api/staff/tables/1/session')data={table,session,serviceRequests:[]};
  else if(url.pathname==='/api/staff/tables/1/orders'){
   orderAttempts++;
   if(orderAttempts===1){await route.fulfill({status:409,json:{error:'Dữ liệu vừa thay đổi, thử lại bằng cùng mã.',code:'CONCURRENT_UPDATE',retryable:true}});return;}
   data={order:{id:req.postDataJSON().id},kitchenPending:true};
  }
  else if(url.pathname==='/api/forecast/daily'){
   const demo=req.postDataJSON().dataScope==='DEMO';
   data=[{productId:1,product,predictedQuantity:20,modelType:'BASELINE_MA',dataScope:demo?'DEMO':'REAL',sourceScope:demo?undefined:'REAL',preview:demo,runId:demo?undefined:'fixture-saved',explanation:{source:demo?{...source,realOrders:0,syntheticOrders:2}:source}}];
  }else if(url.pathname==='/api/forecast/training-readiness')data={ready:enough,requiredDays:78,consecutiveDays:enough?80:12,observedThrough:'2026-12-01'};
  else if(url.pathname==='/api/forecast/train')data={activated:false,message:'Chưa tốt hơn trung bình lịch sử. Mô hình chưa được dùng cho dự trù.',evaluation};
  else if(url.pathname==='/api/kds/batches')data=[];
  else if(url.pathname==='/api/kds/dispatch-status')data={pendingOrders:2,delayed:true};
  else {await route.fulfill({status:503,json:{error:'Không có dữ liệu trong fixture này'}});return;}
  await route.fulfill({json:{success:true,data}});
 });
 const page=await context.newPage();page.on('pageerror',error=>errors.push(error.message));
 await page.goto(server.resolvedUrls.local[0]);await page.locator('#forecast-scope').waitFor();
 assert.equal(await page.locator('#forecast-scope').inputValue(),'REAL');
 await page.locator('[data-action=run-forecast]').click();
 await page.getByText('Chỉ dùng hóa đơn thật đã thanh toán',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-action=ai-plan]').count(),1);
 await page.getByText(/món có ít hơn 7 ngày ghi nhận bán/).waitFor();
 await page.locator('#forecast-scope').selectOption('DEMO');
 assert.equal(await page.locator('[data-action=ai-plan]').count(),0);
 await page.locator('[data-action=run-forecast]').click();
 await page.getByText('Bản xem thử · Dữ liệu mô phỏng',{exact:true}).waitFor();
 assert.equal(await page.locator('[data-action=ai-plan]').count(),0);
 for(const width of [320,390,1440]){
  await page.setViewportSize({width,height:1000});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'preview overflow '+width);
  await page.screenshot({path:path.join(output,'forecast-demo-'+width+'.png'),fullPage:true});
 }
 await page.locator('#forecast-scope').selectOption('REAL');
 await page.locator('.ai-training summary').click();
 await page.locator('[data-training-product]').selectOption('1');
 await page.locator('[data-training-check]').click();
 await page.getByText(/12 \/ 78 ngày bán thật/).waitFor();
 assert.equal(await page.locator('[data-training-start]').count(),0);
 enough=true;await page.locator('[data-training-check]').click();
 await page.locator('[data-training-start]').click();
 await page.getByText('Chưa kích hoạt mô hình mới',{exact:true}).waitFor();
 await page.getByText(/Sai số thấp hơn là tốt hơn/).waitFor();
 assert.ok(!mutations.some(r=>r.path==='/api/inventory/plan'));
 await page.screenshot({path:path.join(output,'training-rejected.png'),fullPage:true});
 await page.evaluate(async fsRoot=>{
  const {mountKitchen}=await import(fsRoot+'/packages/features/kitchen/kitchen-workspace.js');
  const root=document.querySelector('#page');
  window.qualityKitchen=mountKitchen({root,branchId:1,pollMs:60000,request:async route=>{
   const response=await fetch(route);const body=await response.json();if(!response.ok)throw Error(body.error);return body.data;
  }});
 },fsRoot);
 await page.getByText('2 lượt gọi món đang chuyển tới bếp · Chậm hơn bình thường',{exact:true}).waitFor();
 for(const colorScheme of ['light','dark'])for(const width of [390,1440]){
  await page.emulateMedia({colorScheme});await page.setViewportSize({width,height:1000});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'kitchen overflow '+colorScheme+' '+width);
  await assertSurfaceContrast(page,['.operational-notice strong','.operational-notice p']);
  await page.screenshot({path:path.join(output,'kitchen-dispatch-'+colorScheme+'-'+width+'.png'),fullPage:true});
 }
 await page.evaluate(()=>window.qualityKitchen.destroy());
 await page.evaluate(async fsRoot=>{
  const {createServiceWorkspace}=await import(fsRoot+'/packages/features/service/service-workspace.js');
  const {request}=await import(fsRoot+'/packages/core/api.js');
  window.qualityService=createServiceWorkspace({root:document.querySelector('#page'),request,branchId:1,role:'WAITER',userId:1});
 },fsRoot);
 await page.locator('[data-sw=table][data-id="1"]').click();
 await page.getByText('1 lượt gọi món đang chuyển tới bếp · Chậm hơn bình thường',{exact:true}).waitFor();
 await page.locator('[data-sw=tab][data-tab=menu]').click();
 await page.locator('[data-sw=add][data-product="1"]').click();
 await page.locator('[data-sw=send]').click();
 await page.locator('[data-sw=retry]').waitFor();
 await page.screenshot({path:path.join(output,'staff-kept-draft-390.png'),fullPage:true});
 await page.locator('[data-sw=retry]').click();
 await page.waitForFunction(()=>!document.querySelector('[data-sw=retry]'));
 const attempts=mutations.filter(row=>row.path==='/api/staff/tables/1/orders');
 assert.equal(attempts.length,2);assert.equal(attempts[0].body.id,attempts[1].body.id);
 await page.evaluate(()=>window.qualityService.destroy());
 assert.deepEqual(errors,[]);
 const report={passed:true,environment:'real frontend modules with isolated API fixtures; no field-user study',
  checks:['REAL default','source switch invalidates purchase action','DEMO cannot purchase','sparse history warning',
    'insufficient data blocks training','rejected model explained','pending dispatch visible even with empty kitchen',
    'staff sees pending dispatch','retryable conflict preserves draft and UUID'],
  viewports:[320,390,1440],themes:['light','dark'],pageErrors:errors,mutations};
 await writeFile(path.join(output,'browser-results.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({passed:true,output,checks:report.checks.length}));
 await context.close();
} finally {await browser.close();await server.close();}

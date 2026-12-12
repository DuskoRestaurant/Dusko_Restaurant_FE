// The real overview and backup entries, with API fixtures only.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
const server=await createServer({root:'apps/admin',configFile:'apps/admin/vite.config.js',server:{host:'127.0.0.1',port:0}});await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true});
const user={id:1,role:'ADMIN',fullName:'Component fixture'},rows=Array.from({length:5},(_,i)=>({id:i+1,orderCode:`HD-CN01-2026-${i}`,createdAt:'2026-10-31T12:00:00Z',finalAmount:164050,status:['PENDING','PAID','CANCELLED'][i%3]}));
const resources={dashboard:{todayRevenue:328100,totalOrdersCount:2,lowStockCount:0,lowStockItems:[]},orders:rows,batches:[]};
const backup={availability:'AVAILABLE',checkedAt:'2026-10-31T14:00:00Z',backups:rows.map((row,i)=>({id:`archive-${i}`,createdAt:row.createdAt,bytes:1024,requestedByName:user.fullName,trigger:'MANUAL',canRestore:true})),jobs:[],schedule:{frequency:'OFF'},capability:{canCreate:true,canRestore:true,canManageArchives:true},storage:{freeBytes:1024**3,totalBytes:5*1024**3,usedBytes:4*1024**3,usagePercent:80,backupBytes:5120}};
try{
 const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(user=>{sessionStorage.setItem('dusko_token','fixture');sessionStorage.setItem('dusko_user',JSON.stringify(user));},user);
 await page.route('**/api/**',route=>{const url=new URL(route.request().url());const value=url.pathname==='/api/bootstrap'?{user,page:url.searchParams.get('page')||'overview',branchId:1,branches:[{id:1,name:'Dusko'}],resources,revision:1}:url.pathname==='/api/workspace'?resources:url.pathname==='/api/admin/backups'?backup:null;return value?route.fulfill({json:{success:true,data:value}}):route.fulfill({status:503,json:{success:false,error:'Fixture: realtime unavailable'}});});
 const measure=()=>page.evaluate(()=>{
  const css=selector=>{const el=document.querySelector(selector),s=getComputedStyle(el);return Object.fromEntries(['backgroundColor','color','borderColor','borderRadius','borderWidth','boxShadow','padding','fontSize','fontWeight','lineHeight','letterSpacing','minHeight'].map(key=>[key,s[key]]));};
  const metric=document.querySelector('.ui-metric')?'.ui-metric':'.metric',table=document.querySelector('.ui-table')?'.ui-table':'table';
  // Overview cards use the badge layout (icon badge + label in .ui-metric-head).
  const badge=!!document.querySelector(metric+' .ui-metric-label');
  return {card:css(metric),label:css(badge?metric+' .ui-metric-label':metric+'>span'),value:css(metric+'>strong'),description:css(metric+'>small'),icon:css(badge?metric+' .ui-metric-icon':metric+'>i'),header:document.querySelector(table+' th')?css(table+' th'):null,cell:document.querySelector(table+' td')?css(table+' td'):null,frame:document.querySelector('.ui-table-frame,.table-scroll')?css('.ui-table-frame,.table-scroll'):null};
 });
 const results=[];
 for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:1050});await page.goto(server.resolvedUrls.local[0]+'?page=overview');await page.locator('.ui-metric,.metric').first().waitFor();await page.evaluate(()=>document.fonts.ready);
  const overview=await measure();results.push({width,...overview});
  if(!process.argv.includes('--capture')){
   const baseline=JSON.parse(await readFile('docs/ui/admin-components-baseline.json','utf8')).find(item=>item.width===width);
   // Overview has no table since round 7; the shared table is measured on the backup page below.
   for(const key of ['card','label','value','description','icon'])assert.deepEqual(overview[key],baseline[key],`overview ${key} preserves reference at ${width}`);
   await page.screenshot({path:`docs/ui/shared-overview-${width}.png`,fullPage:true});
   await page.goto(server.resolvedUrls.local[0]+'?page=backups');await page.locator('.ui-metric').first().waitFor();
   // The backup page previews the badge card: white card, 32px tinted icon badge, 14px label, 28px value.
   const badge=await page.evaluate(()=>{const card=document.querySelector('.ui-metric--badge'),icon=card.querySelector('.ui-metric-icon'),label=card.querySelector('.ui-metric-label'),value=card.querySelector('strong');return {background:getComputedStyle(card).backgroundColor,radius:getComputedStyle(card).borderRadius,icon:[icon.getBoundingClientRect().width,icon.getBoundingClientRect().height],label:[getComputedStyle(label).fontSize,getComputedStyle(label).fontWeight],value:getComputedStyle(value).fontSize};});
   assert.deepEqual(badge,{background:'rgb(255, 255, 255)',radius:'12px',icon:[32,32],label:['14px','600'],value:'28px'},`backup badge cards at ${width}`);
   const actual={header:await page.evaluate(()=>getComputedStyle(document.querySelector('.ui-table th')).fontSize),cell:await page.evaluate(()=>getComputedStyle(document.querySelector('.ui-table td')).fontSize)};
   assert.equal(actual.header,baseline.header.fontSize,`shared table header font at ${width}`);assert.equal(actual.cell,baseline.cell.fontSize,`shared table cell font at ${width}`);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
 }
 if(process.argv.includes('--capture'))await writeFile('docs/ui/admin-components-baseline.json',JSON.stringify(results,null,2)+'\n');
 assert.deepEqual(errors,[]);console.log(process.argv.includes('--capture')?JSON.stringify(results):'PASS: shared card/table styles match operational overview, responsive and unchanged reference design');
}finally{await browser.close();await server.close();}

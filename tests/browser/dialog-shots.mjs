// Screenshots of every create / edit / confirm popup (fixtures only, no real API) at 1440, 1024 and 390.
// node tests/browser/dialog-shots.mjs <label> [name,name]  →  ../output/ui-dialogs/<label>/  (NODE_PATH with Playwright, Edge)
// Admin popups open from the console with the admin fixture; service, cashier and account popups
// open from tests/browser/fixtures/dialog-gallery.jsx inside the staff app's Vite server.
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createServer} from 'vite';
import {now,user,data} from './fixtures/admin-fixture.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const [label='before',only]=process.argv.slice(2);
const out=path.resolve('../output/ui-dialogs',label);await mkdir(out,{recursive:true});
const sizes=[[1440,900],[1024,768],[390,844]];
const admin=[
 ['branch-new','locations','[data-action="new-branch"]'],['table-new','locations','[data-action="new-table"]'],['table-edit','locations','[data-action="edit-table"]'],
 ['product-new','catalog','[data-action="new-product"]'],['recipe','catalog','[data-action="recipe"]'],
 ['ingredient-new','inventory','[data-action="new-ingredient"]'],['inventory-import','inventory','[data-action="open-inventory-import"]'],
 ['promotion-new','promotions','[data-action="new-promotion"]'],['kitchen-settings','kitchen','[data-action="kitchen-settings"]'],
];
const want=name=>!only||only.split(',').includes(name);
const browser=await chromium.launch({channel:'msedge',headless:true});
const report={};
const shot=async(pg,name,width)=>{
 await pg.waitForTimeout(400);
 const box=await pg.evaluate(()=>{const d=[...document.querySelectorAll('dialog[open]')].pop();if(!d)return null;const r=(d.querySelector('.modal,.ui-dialog__panel')||d).getBoundingClientRect();return{w:Math.round(r.width),h:Math.round(r.height),overflowX:d.scrollWidth>d.clientWidth+1};});
 await pg.screenshot({path:path.join(out,`${name}-${width}.png`),animations:'disabled',caret:'hide'});
 report[`${name}-${width}`]=box||'no dialog';console.error(name,width,JSON.stringify(box));
};
try{
 const adminServer=await createServer({root:'apps/admin',configFile:'apps/admin/vite.config.js',logLevel:'error',server:{host:'127.0.0.1',port:0}});await adminServer.listen();
 const adminUrl=adminServer.resolvedUrls.local[0];
 for(const [name,page,selector] of admin.filter(([n])=>want(n)))for(const [width,height] of sizes){
  const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce',deviceScaleFactor:1});
  await ctx.clock.setFixedTime(now);
  await ctx.addInitScript(u=>{sessionStorage.setItem('dusko_token','fixture');sessionStorage.setItem('dusko_user',JSON.stringify(u));},user);
  await ctx.route('**/api/**',r=>{const u=new URL(r.request().url());if(/\/recipe$/.test(u.pathname))return r.fulfill({json:{success:true,data:[{ingredientId:1,quantity:0.12,wasteRate:0.1},{ingredientId:2,quantity:0.2,wasteRate:0}]}});if(u.pathname==='/api/inventory/ingredients')return r.fulfill({json:{success:true,data:data('inventory',new URL('http://x/api/workspace?module=inventory')).ingredients}});const d=data(page,u);return d===undefined?r.fulfill({status:503,json:{success:false,error:'Fixture'}}):r.fulfill({json:{success:true,data:d}});});
  const pg=await ctx.newPage();
  try{await pg.goto(adminUrl+'?page='+page);await pg.locator(selector).first().waitFor({timeout:8000});await pg.locator(selector).first().click();await pg.locator('dialog[open]').first().waitFor({timeout:5000});await shot(pg,name,width);}
  catch(error){report[`${name}-${width}`]='failed: '+error.message.split('\n')[0];}
  await ctx.close();
 }
 await adminServer.close();
 const staffServer=await createServer({root:'apps/staff',configFile:'apps/staff/vite.config.js',logLevel:'error',server:{host:'127.0.0.1',port:0}});await staffServer.listen();
 const staffUrl=staffServer.resolvedUrls.local[0], gallery='/@fs/'+path.resolve('tests/browser/fixtures/dialog-gallery.jsx').replace(/\\/g,'/');
 const probe=await browser.newPage();await probe.goto(staffUrl);await probe.evaluate(src=>import(src),gallery);const names=await probe.evaluate(()=>window.__dialogNames);await probe.close();
 for(const name of names.filter(want))for(const [width,height] of sizes){
  const ctx=await browser.newContext({viewport:{width,height},serviceWorkers:'block',reducedMotion:'reduce',deviceScaleFactor:1});
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await ctx.route('**/api/**',r=>r.fulfill({status:503,json:{success:false,error:'Fixture'}}));
  try{await pg.goto(staffUrl);await pg.evaluate(src=>import(src),gallery);await pg.evaluate(n=>Promise.race([window.__showDialog(n),new Promise(r=>setTimeout(r,4000))]),name);await pg.locator('dialog[open]').last().waitFor({timeout:5000});await shot(pg,name,width);}
  catch(error){report[`${name}-${width}`]='failed: '+error.message.split('\n')[0];}
  if(errs.length)report[`${name}-${width}-errors`]=errs;
  await ctx.close();
 }
 await staffServer.close();
}finally{await browser.close();}
console.log(JSON.stringify(report,null,1));

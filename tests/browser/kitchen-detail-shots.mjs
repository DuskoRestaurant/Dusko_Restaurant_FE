// node tests/browser/kitchen-detail-shots.mjs <label>  →  ../output/ui-round2/<label>/
// Kitchen board, the batch popup and the dish page "Cách nấu" step on the admin fixture (NODE_PATH with Playwright, Edge).
import {createRequire} from 'node:module';const {chromium}=createRequire(import.meta.url)('playwright');import {createServer} from 'vite';import {mkdir} from 'node:fs/promises';import path from 'node:path';
import {now,user,data} from './fixtures/admin-fixture.mjs';
const out=path.resolve('../output/ui-round2',process.argv[2]||'kitchen-detail');await mkdir(out,{recursive:true});
const server=await createServer({root:'apps/admin',configFile:'apps/admin/vite.config.js',logLevel:'error',server:{host:'127.0.0.1',port:0}});await server.listen();
const url=server.resolvedUrls.local[0];const browser=await chromium.launch({channel:'msedge',headless:true});const report={};
async function open(page,width){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});await ctx.clock.setFixedTime(now);
 await ctx.addInitScript(u=>{sessionStorage.setItem('dusko_token','fixture');sessionStorage.setItem('dusko_user',JSON.stringify(u));},user);
 await ctx.route('**/api/**',r=>{const u=new URL(r.request().url());const d=data(page.split('&')[0],u);return d===undefined?r.fulfill({status:503,json:{success:false,error:'Fixture'}}):r.fulfill({json:{success:true,data:d}});});
 const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(url+'?page='+page);await pg.waitForTimeout(1500);return {ctx,pg,errs};}
const shot=(pg,name)=>pg.screenshot({path:path.join(out,name+'.png'),fullPage:true,animations:'disabled',caret:'hide'});
try{
 for(const width of [1440,1024,390]){
  const {ctx,pg,errs}=await open('kitchen',width);await shot(pg,`board-${width}`);
  const heights=await pg.$$eval('.kb-card',cards=>cards.map(c=>Math.round(c.getBoundingClientRect().height)));
  const borders=await pg.$eval('.kb-card',c=>{const s=getComputedStyle(c);return [s.borderLeftWidth,s.borderTopWidth,s.borderRightWidth,s.borderBottomWidth,s.boxShadow];});
  await pg.locator('[data-batch="11"] .kb-card__open').click();await pg.locator('dialog.kb-detail').waitFor();await pg.waitForTimeout(300);await shot(pg,`detail-${width}`);
  report[`kitchen-${width}`]={heights,borders,errs,overflow:await pg.evaluate(()=>document.documentElement.scrollWidth>innerWidth)};await ctx.close();}
 for(const width of [1440,390]){
  const {ctx,pg,errs}=await open('catalog&id=1',width);
  await pg.locator('[data-step=cooking]').click();await pg.waitForTimeout(300);
  await pg.locator('[data-cooking-row] input').first().fill('Ướp bò với tỏi, tiêu, dầu hào');await pg.locator('[data-cooking-row] input').nth(1).fill('10');
  await pg.locator('.dish-step__chip').first().click();await pg.locator('[data-cooking-add]').click();
  await pg.locator('[data-cooking-row]').nth(1).locator('input').first().fill('Xào bò lửa lớn');await pg.locator('[data-cooking-row]').nth(1).locator('input').last().fill('Không đảo quá tay');
  await shot(pg,`dish-cooking-${width}`);report[`dish-${width}`]={errs,overflow:await pg.evaluate(()=>document.documentElement.scrollWidth>innerWidth)};await ctx.close();}
}finally{await browser.close();await server.close();}
console.log(JSON.stringify(report,null,1));

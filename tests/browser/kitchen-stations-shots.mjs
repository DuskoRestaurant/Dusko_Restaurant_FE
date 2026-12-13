// node tests/browser/kitchen-stations-shots.mjs <label>  →  ../output/ui-round2/<label>/
// Kitchen settings with the station list, and a card whose station is full (admin fixture, Edge).
import {createRequire} from 'node:module';const {chromium}=createRequire(import.meta.url)('playwright');import {createServer} from 'vite';import {mkdir} from 'node:fs/promises';import path from 'node:path';
import {now,user,data} from './fixtures/admin-fixture.mjs';
const out=path.resolve('../output/ui-round2',process.argv[2]||'kitchen-stations');await mkdir(out,{recursive:true});
const server=await createServer({root:'apps/admin',configFile:'apps/admin/vite.config.js',logLevel:'error',server:{host:'127.0.0.1',port:0}});await server.listen();
const url=server.resolvedUrls.local[0];const browser=await chromium.launch({channel:'msedge',headless:true});const report={};
try{
 for(const width of [1440,390]){
  const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});await ctx.clock.setFixedTime(now);
  await ctx.addInitScript(u=>{sessionStorage.setItem('dusko_token','fixture');sessionStorage.setItem('dusko_user',JSON.stringify(u));},user);
  await ctx.route('**/api/**',r=>{const u=new URL(r.request().url());const d=data('kitchen',u);return d===undefined?r.fulfill({status:503,json:{success:false,error:'Fixture'}}):r.fulfill({json:{success:true,data:d}});});
  const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));await pg.goto(url+'?page=kitchen');await pg.waitForTimeout(1500);
  const cards=await pg.$$eval('[data-column=SCHEDULED] .kb-card',cs=>cs.map(c=>({station:c.querySelector('.kb-station')?.textContent,full:c.querySelector('.kb-station')?.classList.contains('is-full'),button:c.querySelector('.kb-card__action')?.textContent,disabled:c.querySelector('.kb-card__action')?.disabled,h:Math.round(c.getBoundingClientRect().height)})));
  await pg.locator('[data-column=SCHEDULED] .kb-card').first().screenshot({path:path.join(out,`card-full-${width}.png`)});
  await pg.screenshot({path:path.join(out,`board-${width}.png`),fullPage:true,animations:'disabled'});
  await pg.locator('[data-action=kitchen-settings]').click();await pg.locator('[data-ks-stations] li').first().waitFor();await pg.waitForTimeout(300);
  await pg.locator('dialog.kitchen-settings-dialog').screenshot({path:path.join(out,`settings-${width}.png`)});
  report[width]={cards,errs,chips:await pg.$$eval('.kb-stations button',b=>b.map(x=>x.textContent)),overflow:await pg.evaluate(()=>document.documentElement.scrollWidth>innerWidth)};
  await ctx.close();}
}finally{await browser.close();await server.close();}
console.log(JSON.stringify(report,null,1));

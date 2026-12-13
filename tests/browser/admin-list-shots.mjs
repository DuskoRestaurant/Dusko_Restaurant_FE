// Screenshots of the admin list pages (fixtures only, no real API) at 1440 and 390 for UI review rounds.
// node tests/browser/admin-list-shots.mjs <label> [page,page]  →  ../output/ui-round2/<label>/  (NODE_PATH with Playwright, Edge)
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
const [label='before',only]=process.argv.slice(2);
const out=path.resolve('../output/ui-round2',label);await mkdir(out,{recursive:true});
import {now,user,data} from './fixtures/admin-fixture.mjs';
const server=await createServer({root:'apps/admin',configFile:'apps/admin/vite.config.js',logLevel:'error',server:{host:'127.0.0.1',port:0}});await server.listen();
const url=server.resolvedUrls.local[0];
const browser=await chromium.launch({channel:'msedge',headless:true});
const pages=(only||'catalog,inventory,customers,tiers,promotions,accounts,analytics,receipts,locations').split(',');
const report={};
try{for(const page of pages)for(const width of (process.env.WIDTHS||'1440,390').split(',').map(Number)){
 const ctx=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',deviceScaleFactor:1});
 await ctx.clock.setFixedTime(now);
 await ctx.addInitScript(u=>{sessionStorage.setItem('dusko_token','fixture');sessionStorage.setItem('dusko_user',JSON.stringify(u));},user);
 const missing=[];
 await ctx.route('**/api/**',r=>{const u=new URL(r.request().url());const d=data(page.split('&')[0],u);if(d===undefined){missing.push(u.pathname);return r.fulfill({status:503,json:{success:false,error:'Fixture: unavailable'}});}return r.fulfill({json:{success:true,data:d}});});
 const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto(url+'?page='+page);await pg.waitForTimeout(1800);await pg.evaluate(()=>document.fonts.ready);
 await pg.screenshot({path:path.join(out,`${page}-${width}.png`),fullPage:true,animations:'disabled',caret:'hide'});
 const docW=await pg.evaluate(()=>document.documentElement.scrollWidth);
 report[`${page}-${width}`]={missing:[...new Set(missing)],errs,overflow:docW>width?docW:0};
 await ctx.close();}}
finally{await browser.close();await server.close();}
console.log(JSON.stringify(report,null,1));

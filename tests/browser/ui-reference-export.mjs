import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {assertUiScale} from './ui-scale-contract.mjs';
const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 const page=await browser.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(pathToFileURL(path.resolve('../output/ui-scale/Bo_kich_thuoc_Dusko.html')).href);
 await page.locator('#spacing .reference-swatch').last().waitFor();
 await page.evaluate(()=>document.fonts.ready);
 for(const width of [1440,390,320]){
  await page.setViewportSize({width,height:1100});
  await assertUiScale(page,'standalone reference');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 await page.setViewportSize({width:1440,height:1100});
 await page.screenshot({path:'../output/ui-scale/Bo_kich_thuoc_Dusko.png',fullPage:true});
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({passed:true,viewports:3,selfContained:true}));
}finally{await browser.close();}

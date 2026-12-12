// Drives the real customer page (tools/customer-cart-preview.html, in-memory API) through the main guest flows.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
const {chromium}=createRequire(import.meta.url)('playwright');
const server=await createServer({configFile:false,plugins:[react()],publicDir:'apps/customer/public',server:{host:'127.0.0.1',port:0}});await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true});
const base=server.resolvedUrls.local[0]+'tools/customer-cart-preview.html';
const results={};
try{
 for(const width of [1440,390]){
  const page=await browser.newPage({viewport:{width,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);
  await page.waitForSelector('.guest-category-title');
  // Category pills follow the reading position; clicking one marks it current.
  assert.equal(await page.locator('[data-category][aria-current="true"]').count(),1);
  await page.locator('[data-category]').nth(3).click();
  await page.waitForFunction(()=>document.querySelectorAll('[data-category]')[3].getAttribute('aria-current')==='true');
  // Search and tag filters.
  await page.fill('.guest-menu-search input','Lẩu Thái hải sản 2');await page.press('.guest-menu-search input','Enter');
  assert.equal(await page.locator('.guest-dish').count(),1);
  await page.fill('.guest-menu-search input','');
  await page.click('[data-tag="VEGETARIAN"]');
  assert.equal(await page.locator('.guest-menu-group').count(),1);
  await page.click('[data-tag=""]');
  // Dish dialog: quantity 2 with a note.
  await page.evaluate(()=>scrollTo(0,0));
  await page.click('[data-menu-add="1"]');
  await page.waitForSelector('.guest-dish-dialog[open]');
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'hidden');
  await page.click('[data-detail-plus]');
  assert.equal(await page.textContent('#guest-detail-quantity'),'2');
  await page.fill('#guest-detail-note','Ít cay');
  await page.click('.guest-detail-footer button[type=submit]');
  await page.waitForSelector('.guest-dish-dialog:not([open])',{state:'attached'});
  await page.waitForFunction(()=>document.querySelector('[data-quantity="1"]')?.textContent==='2');
  assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
  assert.match(await page.textContent('.customer-cart-feedback'),/Đã thêm Gỏi cuốn vào giỏ/);
  // Combo from the menu becomes a bundle line in the cart.
  await page.click('[data-menu-combo="1-101"]');
  await page.waitForFunction(()=>document.querySelector('[data-combo-counter="1-101"]')?.textContent==='Đã chọn 1 gói');
  if(width<=1050){
   assert.equal(await page.locator('.customer-layout #customer-cart').count(),1);
   await page.click('.customer-cart-dock');
   await page.waitForSelector('#customer-cart-dialog[open] #customer-cart');
   assert.equal(await page.locator('.customer-layout #customer-cart').count(),0);
  }
  await page.waitForSelector('#customer-cart [data-combo-plus="1-101"]');
  assert.equal(await page.inputValue('#customer-cart [data-note="1"] >> nth=0'),'Ít cay');
  assert.match(await page.textContent('#customer-cart .total'),/213\.000/);
  // Clear needs confirmation; keep, then send the basket.
  await page.click('[data-clear-cart]');await page.click('[data-cancel-clear]');
  await page.waitForSelector('#submit:not([disabled])');
  await page.click('#submit');
  await page.waitForFunction(()=>document.querySelector('#customer-cart')?.textContent.includes('Giỏ món trống.'));
  if(width<=1050){await page.keyboard.press('Escape');await page.waitForSelector('#customer-cart-dialog:not([open])',{state:'attached'});assert.equal(await page.locator('.customer-layout #customer-cart').count(),1);}
  // Service request locks its own button.
  await page.click('[data-service="ASSISTANCE"]');
  await page.waitForSelector('[data-service="ASSISTANCE"][disabled]:not([aria-busy])');
  assert.equal(await page.locator('[data-service="BILL"][disabled]').count(),0);
  // History view: hash route, back restores the menu.
  await page.click('[data-open-history]');
  await page.waitForSelector('#customer-history-view:not([hidden])');
  assert.equal(new URL(page.url()).hash,'#history');
  assert.equal(await page.locator('#customer-history-view .guest-order-list > *').count()>=2,true);
  assert.ok(await page.evaluate(()=>document.querySelector('#app').classList.contains('guest-show-history')));
  await page.click('[data-close-history]');
  await page.waitForSelector('#customer-menu-view:not([hidden])');
  // Assistant panel opens and answers.
  await page.click('.help-toggle');
  await page.fill('#restaurant-question','Món chay?');
  await page.click('#restaurant-chat [type=submit]');
  await page.waitForFunction(()=>document.querySelectorAll('.help-messages p').length===3);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'horizontal overflow');
  assert.deepEqual(errors,[]);
  results[width]='ok';
  await page.close();
 }
 console.log(JSON.stringify({customerReactFlow:results}));
}finally{await browser.close();await server.close();}

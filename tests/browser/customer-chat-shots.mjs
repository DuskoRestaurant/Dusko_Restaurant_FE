// Screenshots of the guest assistant chat (closed and open) at phone and desktop widths, in-memory API.
// node tests/browser/customer-chat-shots.mjs  →  ../output/ui-chat/  (NODE_PATH with Playwright, Edge)
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import react from '@vitejs/plugin-react';
const {chromium}=createRequire(import.meta.url)('playwright');
const server=await createServer({configFile:false,root:process.cwd(),plugins:[react()],publicDir:'apps/customer/public',logLevel:'error',server:{host:'127.0.0.1',port:0}});await server.listen();
const browser=await chromium.launch({channel:'msedge',headless:true});
const out={};
try{for(const [w,h] of [[390,844],[360,740],[1440,900]]){
 const page=await browser.newPage({viewport:{width:w,height:h}});
 await page.goto(server.resolvedUrls.local[0]+'tools/customer-cart-preview.html');await page.waitForSelector('.guest-category-title');
 await page.screenshot({path:`../output/ui-chat/closed-${w}.png`});
 await page.click('.help-toggle');await page.waitForTimeout(400);
 await page.screenshot({path:`../output/ui-chat/open-${w}.png`});
 out[w]=await page.evaluate(()=>{const s=document.querySelector('#restaurant-chat').getBoundingClientRect(),t=document.querySelector('.help-toggle').getBoundingClientRect(),d=document.querySelector('.customer-action-dock')?.getBoundingClientRect();return{vw:innerWidth,chat:[s.left,s.right,s.top,s.bottom,s.width].map(Math.round),toggle:[t.left,t.right,t.top].map(Math.round),dock:d&&[d.left,d.right].map(Math.round),docW:document.documentElement.scrollWidth};});
 await page.close();}}finally{await browser.close();await server.close();}
console.log(JSON.stringify(out));

// Visual regression for the React migration: screenshots of the 3 apps with API fixtures only.
// Capture:  node tests/browser/visual-baseline.mjs capture <label>   (DUSKO_VISUAL_BUILT=1 for the built apps)
// Compare:  node tests/browser/visual-baseline.mjs compare <labelA> <labelB>
// Output goes to ../output/visual/<label>/ (outside the repo). Requires Playwright + Edge.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createServer,preview} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
const [mode='capture',labelA='baseline',labelB]=process.argv.slice(2);
const outRoot=path.resolve(process.env.DUSKO_VISUAL_OUTPUT||'../output/visual');
const fixedNow=new Date('2026-12-09T05:00:00Z').getTime();
const widths=[1440,1024,390];

// App roots move during the migration; pick whichever layout this checkout has.
const roots=existsSync('apps/admin/index.html')
 ?{admin:['apps/admin','apps/admin/vite.config.js'],staff:['apps/staff','apps/staff/vite.config.js'],customer:['apps/customer','apps/customer/vite.config.js']}
 :{admin:['.','vite.config.js'],staff:['staff-app','staff-app/vite.config.js'],customer:['customer-web','customer-web/vite.config.js']};

const user={id:1,role:'ADMIN',roles:['ADMIN'],fullName:'Quản trị kiểm thử',branchId:1};
const branches=Array.from({length:3},(_,i)=>({id:i+1,code:'CN'+(i+1),name:['Dusko Quận 1','Dusko Gò Vấp','Dusko Thủ Đức'][i],address:'120 Nguyễn Văn Bảo, TP. Hồ Chí Minh',phone:'0901234567'}));
const tables=Array.from({length:12},(_,i)=>({id:i+1,tableName:'Bàn '+String(i+1).padStart(2,'0'),seatingCapacity:4,status:['EMPTY','SERVING','RESERVED'][i%3],unconfirmedOrderCount:i===1?2:0,pendingOrderCount:i===1?1:0}));
const qr=tables.map(t=>({...t,qrToken:{isActive:true,lastUsedAt:new Date(fixedNow-1800000).toISOString()}}));
const categories=['Món chính','Đồ uống','Món khai vị'].map((name,i)=>({id:i+1,code:'NH'+i,name}));
const products=Array.from({length:18},(_,i)=>({id:i+1,code:'MON-'+String(i+1).padStart(3,'0'),name:(i%3===1?'Trà đào cam sả ':i%3===0?'Cơm chiên hải sản ':'Gỏi ngó sen tôm thịt ')+String(i+1).padStart(2,'0'),categoryId:i%3+1,category:{name:categories[i%3].name},sellingPrice:i%3===1?39000:129000,costPrice:25000,stationType:i%3===1?'BAR_STATION':'WOK_STATION',prepTimeMinutes:10,isActive:true,requiresPreparation:i%3!==1,canOrder:true,maxOrderQuantity:40,_count:{recipes:2}}));
const batch=(id,status,minutes)=>({id,batchCode:'BEP-'+id,status,scheduledTime:new Date(fixedNow-minutes*60000).toISOString(),stationType:'WOK_STATION',totalQuantity:2,product:{...products[id%18],name:'Mẻ '+id+' · '+products[id%18].name},orderItems:[{id:id*10,quantity:2,note:id%3===0?'Không hành, ít cay':'',order:{orderCode:'HD-CN01-'+id,table:{tableName:'Bàn '+String(id).padStart(2,'0')}}}]});
const batches=[...Array.from({length:6},(_,i)=>batch(i+1,'SCHEDULED',i+2)),batch(7,'COOKING',20)];
const receipt=i=>({id:'r'+i,snapshot:{code:'HD-20261209-CN01-'+String(i).padStart(3,'0'),restaurantName:'DUSKO RESTAURANT',address:branches[0].address,tableName:'Bàn 02',issuedAt:new Date(fixedNow-3600000).toISOString(),openedAt:new Date(fixedNow-7200000).toISOString(),paidAt:new Date(fixedNow-3600000).toISOString(),staffName:'Thu ngân ca sáng',paymentMethods:['CASH'],subtotal:645000,discount:0,total:645000,items:[{name:'Cơm chiên hải sản',quantity:5,price:129000,total:645000}]}});
const orders=Array.from({length:5},(_,i)=>({id:i+1,orderCode:`HD-CN01-2026-${i}`,createdAt:new Date(fixedNow-i*600000).toISOString(),finalAmount:164050,status:['PENDING','PAID','CANCELLED'][i%3]}));
const resources={dashboard:{todayRevenue:328100,totalOrdersCount:2,lowStockCount:0,lowStockItems:[]},orders,batches};
const token='a'.repeat(64);
const manifest=JSON.parse(await readFile('docs/menu-images/manifest.json','utf8'));
const guestProducts=manifest.slice(0,16).map((r,i)=>({...r,id:i+1,imageUrl:new URL(r.imageUrl).pathname,sellingPrice:49000+i*1000,canOrder:true,maxOrderQuantity:40,category:{name:i<10?'Món ăn':'Thức uống'},requiresPreparation:true}));
const table={branch:{name:'Dusko Quận 1'},table:{name:'Bàn 05'},sessionOpen:true,sessionId:'s1',products:guestProducts,serviceRequests:[],presence:1};
const cart={items:[{productId:1,quantity:2,note:'',product:guestProducts[0]},{productId:12,quantity:1,note:'Ít đá',product:guestProducts[11]}],combos:[],itemCount:3,subtotal:2*49000+60000};

function apiData(app,page,url,method){
 const p=url.pathname;
 if(p==='/api/auth/login')return{token:'fixture',user:app==='staff'?{...user,role:'WAITER',roles:['WAITER']}:user};
 if(p==='/api/auth/profile')return app==='staff'?{...user,role:'WAITER',roles:['WAITER']}:user;
 if(p==='/api/bootstrap')return{user,branches,branchId:1,page:url.searchParams.get('page')||page,resources,revision:1};
 if(p==='/api/workspace')return page==='locations'?{branches,tables,qr}:page==='catalog'?{categories,products}:resources;
 if(p==='/api/catalog/branches')return branches;
 if(/\/api\/catalog\/branches\/\d+\/tables$/.test(p))return tables;
 if(p==='/api/catalog/products')return products;
 if(p==='/api/catalog/categories')return categories;
 if(p==='/api/kds/batches')return batches;
 if(p.endsWith('/operating-policy'))return{mode:'OFF',targetCompletionMinutes:20,targetDishGapMinutes:5,priority:'BALANCED',stationSlots:{WOK_STATION:2,STEAM_STATION:2,FRY_STATION:2,BAR_STATION:2,COLD_DISH:2},solverConfigured:true};
 if(p==='/api/receipts/history')return{items:Array.from({length:8},(_,i)=>receipt(i+1)),total:8,page:1,pageSize:20};
 if(p===`/api/public/tables/${token}`)return table;
 if(p===`/api/public/tables/${token}/cart`)return cart;
 if(p===`/api/public/tables/${token}/orders`)return[];
 if(p===`/api/public/tables/${token}/combos`)return{combos:[]};
 if(p===`/api/public/tables/${token}/customer`)return null;
 return undefined;
}

// DUSKO_VISUAL_BUILT=1 screenshots the production build (run build:all first) instead of the dev server.
const built=process.env.DUSKO_VISUAL_BUILT==='1';
async function serve(root,configFile){
 if(built){const server=await preview({root,configFile,logLevel:'error',preview:{host:'127.0.0.1',port:0}});return{resolvedUrls:server.resolvedUrls,close:()=>server.close()};}
 const server=await createServer({root,configFile,logLevel:'error',server:{host:'127.0.0.1',port:0}});await server.listen();return server;
}

async function shoot(browser,app,url,name,{page:pageName='overview',session=false,ready,before}={}){
 const errors=[];
 for(const width of widths){
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.clock.setFixedTime(fixedNow);
  if(session)await context.addInitScript(user=>{sessionStorage.setItem('dusko_token','fixture');sessionStorage.setItem('dusko_user',JSON.stringify(user));},user);
  await context.route('**/api/**',route=>{const req=route.request();const data=apiData(app,pageName,new URL(req.url()),req.method());return data===undefined?route.fulfill({status:503,json:{success:false,error:'Fixture: unavailable'}}):route.fulfill({json:{success:true,data}});});
  const page=await context.newPage();page.on('pageerror',error=>errors.push(`${name}@${width}: ${error.message}`));
  await page.goto(url);
  if(before)await before(page);
  await page.locator(ready).first().waitFor({timeout:15000});
  await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(400);
  await page.screenshot({path:path.join(outRoot,labelA,`${name}-${width}.png`),fullPage:true,animations:'disabled',caret:'hide'});
  await context.close();
 }
 return errors;
}

if(mode==='capture'){
 await mkdir(path.join(outRoot,labelA),{recursive:true});
 const servers=[];const browser=await chromium.launch({channel:'msedge',headless:true});const errors=[];
 try{
  const admin=await serve(...roots.admin),staff=await serve(...roots.staff),customer=await serve(...roots.customer);servers.push(admin,staff,customer);
  const a=admin.resolvedUrls.local[0],s=staff.resolvedUrls.local[0],c=customer.resolvedUrls.local[0];
  errors.push(...await shoot(browser,'admin',a,'admin-login',{ready:'form'}));
  for(const [page,ready] of [['overview','.ui-metric,.metric'],['receipts','.rm-row'],['catalog','#menu-admin'],['locations','[data-location-table]'],['kitchen','.kitchen-ticket']])
   errors.push(...await shoot(browser,'admin',a+'?page='+page,'admin-'+page,{page,session:true,ready}));
  errors.push(...await shoot(browser,'staff',s,'staff-login',{ready:'.entry-submit'}));
  errors.push(...await shoot(browser,'staff',s,'staff-picker',{ready:'.role-picker',before:async page=>{await page.locator('[name=username]').fill('WAITER');await page.locator('[name=password]').fill('fixture-password');await page.locator('.entry-submit').click();}}));
  errors.push(...await shoot(browser,'customer',c,'customer-entry',{ready:'.guest-entry'}));
  errors.push(...await shoot(browser,'customer',c+'t/'+token,'customer-menu',{ready:'.guest-category-title,.customer-menu [data-category]'}));
 }finally{await browser.close();for(const server of servers)await server.close();}
 console.log(JSON.stringify({output:path.join(outRoot,labelA),pageErrors:errors}));
 assert.deepEqual(errors,[]);
}else{
 assert.ok(labelB,'compare needs two labels');
 const files=(await readdir(path.join(outRoot,labelA))).filter(f=>f.endsWith('.png'));
 const browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage();const report=[];
 try{
  for(const file of files){
   const [x,y]=await Promise.all([labelA,labelB].map(label=>readFile(path.join(outRoot,label,file)).then(b=>b.toString('base64')).catch(()=>null)));
   if(!y){report.push({file,missing:true});continue;}
   report.push({file,...await page.evaluate(async([x,y])=>{
    const load=src=>new Promise((ok,fail)=>{const img=new Image();img.onload=()=>ok(img);img.onerror=fail;img.src='data:image/png;base64,'+src;});
    const [a,b]=await Promise.all([load(x),load(y)]);
    if(a.width!==b.width||a.height!==b.height)return{size:[a.width,a.height,b.width,b.height],diff:null};
    const px=img=>{const c=new OffscreenCanvas(img.width,img.height),g=c.getContext('2d');g.drawImage(img,0,0);return g.getImageData(0,0,img.width,img.height).data;};
    const [da,db]=[px(a),px(b)];let diff=0;for(let i=0;i<da.length;i+=4)if(Math.abs(da[i]-db[i])+Math.abs(da[i+1]-db[i+1])+Math.abs(da[i+2]-db[i+2])>24)diff++;
    return{size:[a.width,a.height],diff,ratio:+(diff/(a.width*a.height)).toFixed(5)};
   },[x,y])});
  }
 }finally{await browser.close();}
 await writeFile(path.join(outRoot,`compare-${labelA}-vs-${labelB}.json`),JSON.stringify(report,null,1));
 for(const r of report)console.log(r.file.padEnd(32),r.missing?'MISSING':r.diff===null?'SIZE '+r.size.join('x'):`${r.diff} px (${r.ratio})`);
}

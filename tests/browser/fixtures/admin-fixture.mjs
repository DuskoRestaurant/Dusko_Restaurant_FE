// Fixture data for the admin console screenshot scripts (no real API).
export const now=new Date('2026-12-09T05:00:00Z').getTime();
export const user={id:1,role:'ADMIN',roles:['ADMIN'],fullName:'Quản trị kiểm thử',branchId:1,username:'admin'};
const branches=Array.from({length:3},(_,i)=>({id:i+1,code:'CN'+(i+1),name:['Dusko Quận 1','Dusko Gò Vấp','Dusko Thủ Đức'][i],address:'120 Nguyễn Văn Bảo, TP. Hồ Chí Minh',phone:'0901234567'}));
const tables=Array.from({length:12},(_,i)=>({id:i+1,tableName:'Bàn '+String(i+1).padStart(2,'0'),seatingCapacity:4,status:['EMPTY','SERVING','RESERVED'][i%3],...(i%3===1?{partySize:[2,3,4,2][(i-1)/3],sessionOpenedAt:new Date(now-(25+i*9)*60000).toISOString(),billRequested:i===1,serviceRequestCount:i===1||i===4?1:0,unconfirmedOrderCount:i===7?2:0,readyQuantity:i===10?3:0,sessionTotal:[385000,1240000,96000,512000][(i-1)/3]}:{})}));
const qr=tables.map(t=>({...t,qrToken:{isActive:true,lastUsedAt:new Date(now-1800000).toISOString()}}));
const categories=['Món chính','Đồ uống','Món khai vị'].map((name,i)=>({id:i+1,code:'NH'+i,name}));
const names=['Cơm chiên hải sản','Trà đào cam sả','Gỏi ngó sen tôm thịt','Bò lúc lắc khoai tây','Nước ép dưa hấu','Chả giò rế','Lẩu thái chua cay','Cà phê sữa đá','Súp cua trứng bắc thảo'];
const products=Array.from({length:18},(_,i)=>({id:i+1,code:'MON-'+String(i+1).padStart(3,'0'),name:names[i%9]+(i>8?' (lớn)':''),categoryId:i%3+1,category:{name:categories[i%3].name},sellingPrice:[129000,39000,89000][i%3],costPrice:i%4===0?null:[52000,9000,41000][i%3],stationType:i%3===1?'BAR_STATION':'WOK_STATION',prepTimeMinutes:10,isActive:i%7!==3,requiresPreparation:i%3!==1,canOrder:true,maxOrderQuantity:40,_count:{recipes:i%5}}));
const ingredients=['Tôm sú','Gạo thơm','Thịt bò thăn','Đào ngâm','Sả cây','Ngó sen','Trứng gà','Dầu ăn'].map((name,i)=>({id:i+1,name,unit:i===6?'quả':i===7?'lít':'kg',currentStock:[3.2,40,1.1,6,2,0.4,120,15][i],minStock:[5,10,3,2,1,1,30,5][i],committedStock:i<3?0.8:0,availableStock:[2.4,40,0.3,6,2,0.4,120,15][i],shortage:i===2?0.5:0,recipes:[{product:{id:1,name:'Cơm chiên hải sản'},quantity:0.12}]}));
const history=[{createdAt:new Date(now-3600000).toISOString(),entityId:1,action:'RECEIVE_STOCK',details:JSON.stringify({quantity:5,reference:'PN-0912'})},{createdAt:new Date(now-7200000).toISOString(),entityId:3,action:'ADJUST_STOCK',details:JSON.stringify({before:2,after:1.1,reason:'Đếm cuối ca'})}];
const customers=Array.from({length:14},(_,i)=>({id:i+1,fullName:['Nguyễn Thị Lan','Trần Minh Khoa','Lê Hoàng Anh','Phạm Thu Hà','Võ Quốc Bảo','Đặng Mai Linh','Bùi Gia Huy'][i%7],phone:'09'+String(12345678+i*1371).slice(0,8),status:i%6===5?'BLOCKED':'ACTIVE',tier:{name:['Đồng','Bạc','Vàng'][i%3]},totalVisits:3+i,totalOrders:2+i,totalSpent:450000+i*215000,lastVisitAt:new Date(now-i*86400000).toISOString()}));
const tiers=['Đồng','Bạc','Vàng','Kim cương'].map((name,i)=>({id:i+1,name,sortOrder:i,minSpent:i*3000000,minOrders:i*5,minVisits:i*4,discountPercent:i*3,isActive:true,_count:{customers:20-i*4}}));
const promotions=Array.from({length:6},(_,i)=>({id:i+1,code:'KM'+(i+1),name:['Giảm 10% hóa đơn tối','Tặng trà đào cho hạng Vàng','Giảm 30.000đ món lẩu','Cuối tuần vui vẻ','Khai trương Thủ Đức','Giảm 5% đồ uống'][i],type:['PERCENTAGE','GIFT','ITEM_FIXED','PERCENTAGE','FIXED','CATEGORY_PERCENTAGE'][i],value:[10,0,30000,15,50000,5][i],isActive:i!==3,startsAt:new Date(now-5*86400000).toISOString(),endsAt:new Date(now+20*86400000).toISOString(),usageCount:i*7,minOrderAmount:200000}));
const users=Array.from({length:9},(_,i)=>({id:i+1,username:['admin','quanly.q1','thungan.q1','phucvu.an','phucvu.binh','bep.cuong','bep.dung','thungan.gv','quanly.gv'][i],fullName:['Quản trị hệ thống','Ngô Thanh Tùng','Hồ Ngọc Vy','Lý Văn An','Mai Thanh Bình','Phan Đức Cường','Trịnh Văn Dũng','Đỗ Kim Ngân','Châu Minh Quân'][i],role:['ADMIN','MANAGER','CASHIER','WAITER','WAITER','CHEF','CHEF','CASHIER','MANAGER'][i],branchId:i===0?null:(i<7?1:2),branch:i===0?null:branches[i<7?0:1],isActive:i!==4}));
const analytics=products.map(p=>({productId:p.id,productName:p.name,sellingPrice:p.sellingPrice,costPrice:p.costPrice,grossProfit:p.costPrice==null?null:p.sellingPrice-p.costPrice,foodCostRatioPct:p.costPrice==null?null:Math.round(p.costPrice/p.sellingPrice*1000)/10,isHighFoodCost:p.costPrice!=null&&p.costPrice/p.sellingPrice>0.35}));
const receipt=i=>({id:'r'+i,snapshot:{code:'HD-20261209-CN01-'+String(i).padStart(3,'0'),restaurantName:'DUSKO RESTAURANT',address:branches[0].address,tableName:'Bàn 0'+(i%9+1),issuedAt:new Date(now-i*3600000).toISOString(),openedAt:new Date(now-i*3600000-3600000).toISOString(),paidAt:new Date(now-i*3600000).toISOString(),staffName:'Thu ngân ca sáng',paymentMethods:[i%2?'CASH':'VNPAY'],subtotal:645000,discount:0,total:645000-i*10000,items:[{name:'Cơm chiên hải sản',quantity:5,price:129000,total:645000}]}});
const recipe=(name,unit,quantity,wasteRate=0)=>({quantity,wasteRate,ingredient:{id:name.length,name,unit}});
const kitchenProducts={1:{name:'Bò lúc lắc',recipes:[recipe('Bò thăn','kg',0.2,0.2),recipe('Khoai tây','kg',0.15)]},2:{name:'Cơm chiên hải sản',recipes:[recipe('Gạo','kg',0.2),recipe('Tôm sú','kg',0.12,0.1)]},3:{name:'Lẩu thái chua cay',recipes:[recipe('Tôm sú','kg',0.2,0.1),recipe('Mực','kg',0.15)]},4:{name:'Chả giò rế',recipes:[recipe('Thịt heo','kg',0.1)]},5:{name:'Trà đào cam sả',recipes:[recipe('Đào ngâm','kg',0.05)]},6:{name:'Gỏi ngó sen tôm thịt',recipes:[recipe('Ngó sen','kg',0.12,0.15)]}};
const kItem=(id,table,quantity,note)=>({id,quantity,note,order:{table:{tableName:table}}});
export const kitchenBatches=[
 {id:11,status:'SCHEDULED',stationType:'WOK_STATION',productId:1,totalQuantity:2,scheduledTime:new Date(now-78*60000).toISOString(),orderItems:[kItem(1,'Bàn 03',1),kItem(2,'Bàn 07',1,'Ít cay')]},
 {id:12,status:'SCHEDULED',stationType:'WOK_STATION',productId:2,totalQuantity:3,scheduledTime:new Date(now-4*60000).toISOString(),orderItems:[kItem(3,'Bàn 05',3)]},
 {id:13,status:'SCHEDULED',stationType:'FRY_STATION',productId:4,totalQuantity:1,scheduledTime:new Date(now-2*60000).toISOString(),orderItems:[kItem(4,'Bàn 02',1)]},
 {id:14,status:'SCHEDULED',stationType:'BAR_STATION',productId:5,totalQuantity:2,scheduledTime:new Date(now-60000).toISOString(),orderItems:[kItem(5,'Bàn 08',2,'Ít đường')]},
 {id:15,status:'COOKING',stationType:'WOK_STATION',productId:3,totalQuantity:1,scheduledTime:new Date(now-12*60000).toISOString(),startedAt:new Date(now-7*60000).toISOString(),orderItems:[kItem(6,'Bàn 02',1)]},
 {id:16,status:'COOKING',stationType:'WOK_STATION',productId:2,totalQuantity:2,scheduledTime:new Date(now-9*60000).toISOString(),startedAt:new Date(now-3*60000).toISOString(),orderItems:[kItem(7,'Bàn 10',2)]},
 {id:17,status:'COMPLETED',stationType:'COLD_DISH',productId:6,totalQuantity:2,scheduledTime:new Date(now-20*60000).toISOString(),completedAt:new Date(now-2*60000).toISOString(),orderItems:[kItem(8,'Bàn 03',2)]},
].map(b=>({...b,batchCode:'ME-'+b.id,product:kitchenProducts[b.productId]}));
export const optionGroups=[{id:1,name:'Độ chín',choices:[{id:1,name:'Tái'},{id:2,name:'Vừa',isDefault:true},{id:3,name:'Chín kỹ'}],_count:{products:4}},{id:2,name:'Độ cay',choices:[{id:4,name:'Không cay'},{id:5,name:'Ít cay'},{id:6,name:'Vừa',isDefault:true},{id:7,name:'Cay nhiều'}],_count:{products:9}},{id:3,name:'Độ ngọt',choices:[{id:8,name:'Không ngọt'},{id:9,name:'Ít ngọt'},{id:10,name:'Vừa',isDefault:true}],_count:{products:6}}];
export function data(page,u){const p=u.pathname;
 if(p==='/api/auth/profile')return user;
 if(p==='/api/bootstrap')return{user,branches,branchId:1,page,resources:{},revision:1};
 if(p==='/api/workspace'){const m=u.searchParams.get('module');if(m==='locations')return{branches,tables,qr};if(m==='inventory')return{ingredients,plan:null,history};if(m==='overview')return{dashboard:{todayRevenue:4250000,totalOrdersCount:17,lowStockCount:3,lowStockItems:ingredients.slice(0,3)},orders:[],batches:[{id:1,status:'SCHEDULED',scheduledTime:new Date(now-75*60000).toISOString()},{id:2,status:'COOKING',scheduledTime:new Date(now-10*60000).toISOString()}]};if(m==='orders')return{orders:[],products,tables};if(m==='kitchen')return kitchenBatches;return{categories,products};}
 if(p==='/api/catalog/branches')return branches;if(p==='/api/catalog/products')return products;if(p==='/api/catalog/categories')return categories;
 if(/tables$/.test(p))return tables;
 if(p==='/api/customers')return{items:customers};if(p==='/api/customer-tiers')return tiers;if(p==='/api/promotions')return promotions;
 if(p==='/api/users')return users;if(p==='/api/analytics/recipe-cost')return analytics;
 if(p==='/api/receipts/history')return{items:Array.from({length:12},(_,i)=>receipt(i+1)),total:12,page:1,pageSize:20};
 if(p==='/api/combos/approval')return{combos:[{id:'1+3',items:[{name:'Gỏi ngó sen tôm thịt'},{name:'Cơm chiên hải sản'}],total:218000,price:189000,approved:true,explanation:null},{id:'2+8',items:[{name:'Trà đào cam sả'},{name:'Cà phê sữa đá'}],total:78000,price:null,approved:false,explanation:null},{id:'4+5',items:[{name:'Bò lúc lắc khoai tây'},{name:'Nước ép dưa hấu'}],total:168000,price:null,approved:false,explanation:null}],saved:[]};
 if(p==='/api/fp-pipeline')return{dataset:null};
 if(p==='/api/fp-pipeline/datasets')return{datasets:[]};
 if(p==='/api/kds/batches')return kitchenBatches;
 if(p==='/api/inventory/ingredients')return ingredients;
 if(p==='/api/catalog/option-groups')return optionGroups;
 if(/\/api\/catalog\/products\/\d+\/manage$/.test(p))return{...products[0],status:'DRAFT',code:'NHAP-1A2B3C4D',recipes:[{ingredientId:3,quantity:0.2,wasteRate:0.2},{ingredientId:1,quantity:0.05,wasteRate:0}],optionGroupIds:[1]};
 if(/operating-policy$/.test(p))return{version:1,mode:'ADVISORY',priority:'BALANCED',targetCompletionMinutes:20,targetDishGapMinutes:5,solverConfigured:true,stationSlots:{WOK_STATION:2,STEAM_STATION:1,FRY_STATION:2,BAR_STATION:1,COLD_DISH:1}};
 if(/schedules\/current$/.test(p))return{status:'OFF'};
 if(p==='/api/kds/dispatch-status')return{pendingOrders:0};
 if(p==='/api/orders')return[];
 return undefined;}

import test from 'node:test';
import assert from 'node:assert/strict';
import {receiptMarkup} from '@dusko/core/receipt-format.js';
test('receipt shows restaurant address, exact discount and escapes stored menu content',()=>{
 const html=receiptMarkup({snapshot:{restaurantName:'DUSKO RESTAURANT',address:'120 Nguyễn Văn Bảo, Gò Vấp',code:'HD-123',tableName:'Bàn 2',openedAt:'2026-10-18T10:00:00Z',issuedAt:'2026-10-18T11:00:00Z',cashier:'Thu ngân',paymentMethods:['CASH'],items:[{name:'<img src=x onerror=alert(1)>',quantity:2,price:35000,total:70000,note:'ít cay'}],subtotal:70000,discount:10000,total:60000}});
 assert.match(html,/120 Nguyễn Văn Bảo, Gò Vấp/);assert.match(html,/Giảm giá/);assert.match(html,/60\.000/);assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img src=x/);
});
test('receipt lists each payment line with cash handed over, change and surcharge',()=>{
 const html=receiptMarkup({snapshot:{restaurantName:'DUSKO',address:'HCM',code:'HD-9',tableName:'Bàn 1 + Bàn 2',openedAt:'2026-12-12T10:00:00Z',issuedAt:'2026-12-12T11:00:00Z',staffName:'Thu ngân',paymentMethods:['CASH','POS_CARD'],payments:[{method:'CASH',amount:100000,tendered:200000,change:100000},{method:'POS_CARD',amount:22850,tendered:null,change:0}],items:[{name:'Cơm',quantity:1,price:130000,total:130000,note:''}],subtotal:130000,discount:13000,surcharge:5850,total:122850}});
 assert.match(html,/Phụ thu<\/span><b>\+5\.850/);assert.match(html,/Khách đưa<\/span><b>200\.000/);assert.match(html,/Tiền thối<\/span><b>100\.000/);assert.match(html,/Thẻ<\/span><b>22\.850/);assert.doesNotMatch(html,/Hình thức/);
});

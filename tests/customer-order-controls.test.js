import test from 'node:test';
import assert from 'node:assert/strict';
import {customerItemStatus} from '../apps/customer/src/customer-order-history.js';
import {dishNotePlaceholder} from '../apps/customer/src/customer-dish-details.js';

test('order confirmation and rejection override stale kitchen status; payment does not imply served',()=>{
  assert.deepEqual(customerItemStatus({status:'CANCELLED'},{servedAt:'date'}),['cancelled','Đã từ chối']);
  assert.deepEqual(customerItemStatus({status:'AWAITING_CONFIRMATION'},{kdsStatus:'DONE'}),['waiting','Chờ xác nhận']);
  assert.deepEqual(customerItemStatus({status:'PAID'},{kdsStatus:'COOKING'}),['cooking','Đang chế biến']);
  assert.deepEqual(customerItemStatus({status:'PENDING'},{servedAt:'date'}),['served','Đã lên bàn']);
  assert.deepEqual(customerItemStatus({status:'PENDING'},{kdsStatus:'DONE'}),['ready','Sẵn sàng']);
});
test('note suggestions distinguish drinks, food in miscategorized catalogs, hotpot and desserts',()=>{
  assert.match(dishNotePlaceholder({name:'Bia Tiger',category:{name:'Bia'}}),/ít đá/);
  assert.match(dishNotePlaceholder({name:'Canh chua',category:{name:'Bia'}}),/không hành/);
  assert.match(dishNotePlaceholder({name:'Trà đào'}),/ít đá/);
  assert.match(dishNotePlaceholder({name:'Lẩu Thái'}),/nước lẩu/);
  assert.match(dishNotePlaceholder({name:'Dưa hấu',category:{name:'Tráng miệng'}}),/ít ngọt/);
  assert.match(dishNotePlaceholder(),/ít cay/);
});

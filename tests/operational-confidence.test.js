import test from 'node:test';
import assert from 'node:assert/strict';
import {forecastCanPlan,forecastQualityNotice,modelQualityMarkup} from '../apps/admin/src/forecast-quality.js';
import {dispatchNotice,tableDispatchStatus} from '@dusko/features/kitchen/kitchen-dispatch.js';
import {customerItemStatus} from '../apps/customer/src/customer-order-history.js';
import {businessTomorrow} from '@dusko/core/business-time.js';

test('simulation and results without a saved run cannot create purchasing decisions',()=>{
  assert.equal(forecastCanPlan([{runId:'saved',dataScope:'REAL',sourceScope:'REAL',explanation:{source:{syntheticOrders:0}}}]),true);
  assert.equal(forecastCanPlan([{runId:'saved',dataScope:'DEMO',preview:true}]),false);
  assert.equal(forecastCanPlan([{}]),false);
  assert.match(forecastQualityNotice([{preview:true}]),/Không dùng để lập dự trù/);
  assert.match(forecastQualityNotice([{dataScope:'REAL',sourceScope:'REAL',explanation:{source:{observedDays:2,syntheticOrders:0}}}]),/ít hơn 7 ngày/);
  assert.doesNotMatch(modelQualityMarkup({model:{samples:10,mae:2},baseline:{mae:4}}),/chính xác 100%/);
});

test('accepted but undispatched dishes are distinct from kitchen queue and unconfirmed requests',()=>{
  const orders=[{status:'PENDING',confirmedAt:'2026-12-02T00:00:00Z',items:[{kdsStatus:'WAITING'}]},
    {status:'AWAITING_CONFIRMATION',items:[{kdsStatus:'WAITING'}]}];
  const status=tableDispatchStatus(orders,Date.parse('2026-12-02T00:02:00Z'));
  assert.deepEqual(status,{pendingOrders:1,delayed:true});
  assert.match(dispatchNotice(status),/không cần gửi lại món/);
  assert.match(dispatchNotice(null),/Chưa kiểm tra được/);
  assert.equal(dispatchNotice({pendingOrders:0}),'');
  assert.equal(customerItemStatus({status:'PENDING'},{kdsStatus:'WAITING'})[1],'Đang chuyển tới bếp');
  assert.equal(customerItemStatus({status:'PENDING'},{kdsStatus:'IN_BATCH'})[1],'Chờ chế biến');
  assert.equal(customerItemStatus({status:'AWAITING_CONFIRMATION'},{kdsStatus:'WAITING'})[1],'Chờ xác nhận');
});

test('default planning date follows restaurant UTC+7 across midnight and year boundary',()=>{
  assert.equal(businessTomorrow(new Date('2026-12-31T16:59:59Z')),'2027-01-01');
  assert.equal(businessTomorrow(new Date('2026-12-31T17:00:00Z')),'2027-01-02');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {filterServiceTables,seatedFor,serviceTableFilters,tableStatus,tableTask} from '@dusko/features/service/service-tables.js';
const tables=[
  {id:10,tableName:'Bàn 10',status:'EMPTY'},
  {id:2,tableName:'Bàn 2',status:'EMPTY'},
  {id:3,tableName:'Bàn 3',status:'SERVING',unconfirmedOrderCount:2,readyQuantity:3},
  {id:4,tableName:'Bàn 4',status:'SERVING',serviceRequestCount:1},
  {id:5,tableName:'Bàn 5',status:'RESERVED'},
  {id:6,tableName:'Bàn 6',status:'SERVING',checkoutReady:true},
  {id:7,tableName:'Bàn 7',status:'SERVING',billRequested:true,serviceRequestCount:1},
];
test('filter chips carry palette tones; only paying roles get the payment chip',()=>{
  assert.deepEqual(serviceTableFilters(false).map(f=>f.id),['ALL','ATTENTION','SERVING','EMPTY','RESERVED']);
  assert.deepEqual(serviceTableFilters(true).map(f=>f.id),['ALL','ATTENTION','PAY','SERVING','EMPTY','RESERVED']);
  assert.ok(serviceTableFilters(true).every(f=>f.id==='ALL'||f.tone));
  assert.ok(serviceTableFilters(true).every(f=>!/\d/.test(f.label)),'chips show no counts');
});
test('each chip selects the relevant tables',()=>{
  for(const [filter,expected] of Object.entries({SERVING:[3,4,6,7],ATTENTION:[3,4],EMPTY:[2,10],RESERVED:[5]}))
    assert.deepEqual(filterServiceTables(tables,{filter}).map(t=>t.id),expected);
  assert.deepEqual(filterServiceTables(tables,{filter:'PAY'}).map(t=>t.id),[7]);
  assert.deepEqual(filterServiceTables(tables,{filter:'PAY',mayPay:true}).map(t=>t.id),[6,7]);
});
test('tables stay in natural name order without mutating input; search ignores case and spaces',()=>{
  assert.deepEqual(filterServiceTables(tables).map(t=>t.id),[2,3,4,5,6,7,10]);
  assert.deepEqual(tables.map(t=>t.id),[10,2,3,4,5,6,7]);
  assert.deepEqual(filterServiceTables(tables,{search:'  BÀN 2  ',filter:'EMPTY'}).map(t=>t.id),[2]);
  assert.deepEqual(filterServiceTables(tables,{search:'Không tồn tại'}),[]);
});
test('one status per table, payment first, then attention',()=>{
  const status=(id,mayPay)=>tableStatus(tables.find(t=>t.id===id),mayPay);
  assert.equal(status(7).key,'pay');assert.equal(status(7).label,'Gọi thanh toán');
  assert.equal(status(6).key,'serving');assert.equal(status(6,true).key,'pay');
  assert.equal(status(3).tone,'warning');assert.equal(status(5).tone,'info');assert.equal(status(2).tone,'neutral');
});
test('task line and seated time',()=>{
  assert.equal(tableTask(tables[2]),'2 đơn chờ xác nhận · 3 món sẵn sàng');
  assert.equal(tableTask(tables[6]),'Khách gọi thanh toán');
  assert.equal(tableTask(tables[5]),'');assert.equal(tableTask(tables[5],true),'Có thể thanh toán');
  const now=Date.parse('2026-12-12T10:00:00Z');
  assert.equal(seatedFor('2026-12-12T09:15:00Z',now),'45 phút');
  assert.equal(seatedFor('2026-12-12T08:55:00Z',now),'1 giờ 5 phút');
  assert.equal(seatedFor(null,now),'');
});

test('table cards show the next booking and how long ready dishes have waited', async () => {
  const { bookingText, readyWait, tableTask } = await import('../packages/features/service/service-tables.js');
  const now = Date.parse('2026-12-12T12:00:00Z');
  assert.equal(bookingText({ nextReservation: { reservedAt: '2026-12-12T12:30:00Z', customerName: 'Chị Lan', partySize: 3 } }), 'Đặt 19:30 · 3 khách · Chị Lan');
  assert.equal(bookingText({}), '');
  const table = { readyQuantity: 2, oldestReadyAt: '2026-12-12T11:45:00Z' };
  assert.equal(readyWait(table, now), 15);
  assert.equal(tableTask(table, false, now), '2 món chờ mang ra 15 phút');
  assert.equal(tableTask({ ...table, oldestReadyAt: '2026-12-12T11:55:00Z' }, false, now), '2 món sẵn sàng');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createReadCache } from '@dusko/core/read-cache.js';
const tick = () => new Promise(resolve => setImmediate(resolve));

test('bootstrap resources are reused immediately and cleared on invalidation', async () => {
  const cache=createReadCache(); let calls=0;
  cache.prime('session:overview', {total:5});
  assert.deepEqual(await cache.read('session:overview',async()=>++calls),{total:5});
  assert.equal(calls,0);
  cache.clear();
  assert.equal(await cache.read('session:overview',async()=>++calls),1);
});

test('revisiting uses cached data, revalidates stale data, and keeps separate session/branch keys', async () => {
  let clock=0, calls=0, refreshes=0;
  const cache=createReadCache({now:()=>clock,onRefresh:()=>refreshes++});
  const fetch=async()=>++calls;
  assert.equal(await cache.read('user1:branch1',fetch),1);
  assert.equal(await cache.read('user1:branch1',fetch),1);
  assert.equal(calls,1);
  assert.equal(await cache.read('user2:branch1',fetch),2);
  assert.equal(await cache.read('user1:branch2',fetch),3);
  clock=16000;
  assert.equal(await cache.read('user1:branch1',fetch),1);
  await tick();
  assert.equal(await cache.read('user1:branch1',fetch),4);
  assert.equal(refreshes,1);
});

test('concurrent reads share a request; invalidation cannot be undone by its late response', async () => {
  let resolve, calls=0;
  const cache=createReadCache();
  const fetch=()=>{calls++;return new Promise(done=>{resolve=done;});};
  const first=cache.read('key',fetch), second=cache.read('key',fetch);
  await tick(); assert.equal(calls,1);
  cache.clear(); resolve('old');
  assert.deepEqual(await Promise.all([first,second]),['old','old']);
  assert.equal(await cache.read('key',async()=>'new'),'new');
});

test('expired entries wait for the server and background permission errors evict cached data', async () => {
  let clock=0, error;
  const cache=createReadCache({now:()=>clock,onError:value=>{error=value;}});
  await cache.read('key',async()=>'cached');
  clock=16000;
  const forbidden=Object.assign(new Error('forbidden'),{status:403});
  assert.equal(await cache.read('key',async()=>{throw forbidden;}),'cached');
  await tick(); assert.equal(error,forbidden);
  assert.equal(await cache.read('key',async()=>'authorized again'),'authorized again');
  clock=100000;
  await assert.rejects(cache.read('key',async()=>{throw forbidden;}),{status:403});
});

test('live expiry keeps stale reads usable and refreshes them; clear(match) drops only matching keys', async () => {
  let time = 0, calls = 0, refreshed = [];
  const cache = createReadCache({ now: () => time, onRefresh: key => refreshed.push(key) });
  const fetcher = value => () => { calls++; return value; };
  await cache.read('catalog', fetcher('a'));
  await cache.read('orders', fetcher('o1'));
  cache.clear(key => key === 'orders');
  cache.expire(key => key !== 'orders');
  assert.equal(await cache.read('catalog', fetcher('b')), 'a', 'stale value is served at once');
  await new Promise(resolve => setTimeout(resolve));
  assert.deepEqual(refreshed, ['catalog']);
  assert.equal(await cache.read('catalog', fetcher('c')), 'b', 'background refresh replaced the stale value');
  assert.equal(await cache.read('orders', fetcher('o2')), 'o2', 'dropped keys are fetched again');
  assert.equal(calls, 4);
});

test('a background check that returns the same data is not reported as a change', async () => {
  let clock = 0; const seen = [];
  const cache = createReadCache({ now: () => clock, onRefresh: (key, info) => seen.push([key, info.changed]) });
  cache.prime('tables', [{ id: 1, status: 'EMPTY' }]);
  clock = 20000; // past ttl: cached value now, check in the background
  await cache.read('tables', async () => [{ id: 1, status: 'EMPTY' }]); await tick(); await tick();
  clock = 40000;
  await cache.read('tables', async () => [{ id: 1, status: 'SERVING' }]); await tick(); await tick();
  assert.deepEqual(seen, [['tables', false], ['tables', true]]);
});

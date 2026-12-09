import test from 'node:test';
import assert from 'node:assert/strict';
import {categoryAtReadingLine} from '../apps/customer/src/customer-category-spy.js';

test('scrollspy waits until the next section reaches the sticky reading line',()=>{
  assert.equal(categoryAtReadingLine([-500,350,800],120,0),0);
  assert.equal(categoryAtReadingLine([-500,100,800],120,0),0);
  assert.equal(categoryAtReadingLine([-500,90,800],120,0),1);
});
test('hysteresis prevents tiny boundary movements from flipping back and forth',()=>{
  assert.equal(categoryAtReadingLine([-500,100,800],120,0),0);
  assert.equal(categoryAtReadingLine([-500,100,800],120,1),1);
  assert.equal(categoryAtReadingLine([-500,150,800],120,1),0);
  assert.equal(categoryAtReadingLine([-500,-200,90],120,0),2);
});
test('scrollspy handles filtered catalogs and the document end',()=>{
  assert.equal(categoryAtReadingLine([],120),-1);
  assert.equal(categoryAtReadingLine([200],120,8),0);
  assert.equal(categoryAtReadingLine([-900,-300,400],120,1,{atEnd:true}),2);
});

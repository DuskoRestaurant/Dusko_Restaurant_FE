import test from 'node:test';
import assert from 'node:assert/strict';
import {forecastSummary,ingredientPlanMarkup} from '../apps/admin/src/ai-workflow.js';
test('forecast summary separates learned predictions from historical fallback',()=>{
 assert.deepEqual(forecastSummary([{modelType:'LSTM',predictedQuantity:12},{modelType:'BASELINE_MA',predictedQuantity:8.5}]),{dishes:2,portions:20.5,learned:1,historical:1});
});
test('purchase calculation shows saved quantities and escapes ingredient names',()=>{
 const plan=ingredientPlanMarkup([{ingredient:{name:'<script>bad</script>',unit:'kg'},grossDemand:12,currentStock:11,safetyStock:2,suggestedOrderQty:3,approvedByUser:false}]);
 assert.match(plan,/1 nguyên liệu cần bổ sung/);assert.match(plan,/Chờ xem xét/);assert.doesNotMatch(plan,/<script>/);
 assert.match(plan,/12 nhu cầu \+ 2 tồn an toàn − 11 tồn khả dụng/);
});
// Forecast and basket explanations: apps/admin/src/pages/ai.test.jsx.

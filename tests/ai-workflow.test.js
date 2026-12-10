import test from 'node:test';
import assert from 'node:assert/strict';
import {forecastSummary} from '../apps/admin/src/ai-workflow.js';
test('forecast summary separates learned predictions from historical fallback',()=>{
 assert.deepEqual(forecastSummary([{modelType:'LSTM',predictedQuantity:12},{modelType:'BASELINE_MA',predictedQuantity:8.5}]),{dishes:2,portions:20.5,learned:1,historical:1});
});
// Forecast and basket explanations: apps/admin/src/pages/ai.test.jsx; purchase plan: apps/admin/src/dialogs.test.jsx.

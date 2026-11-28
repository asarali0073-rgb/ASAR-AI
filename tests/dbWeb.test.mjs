import test from 'node:test';
import assert from 'node:assert/strict';
import { taskTotals } from '../src/taskStats.ts';

test('web task summary returns task count and completed count for Home progress', () => {
  const summary = taskTotals([{done:0},{done:1},{done:false}]);
  assert.deepEqual(summary, { total:3, done:1 });
});

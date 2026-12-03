/**
 * Guard tests for the BD prep spacing rules (bdPrepRules.ts).
 * Run with: npx tsx packages/shared/__tests__/bdPrepRules.test.ts
 */
import assert from 'assert';
import {
  findPrepConflict,
  earliestAllowedPrepDate,
  normalizePrepCode,
  type PrepEvent,
} from '../src/constants/bdPrepRules';

const applied = (prepCode: PrepEvent['prepCode'], date: string): PrepEvent => ({ prepCode, date, source: 'applied' });

// 500: 28 days
assert.equal(findPrepConflict('BD500', '2026-01-28', [applied('BD500', '2026-01-01')])?.rule, 'interval');
assert.equal(findPrepConflict('BD500', '2026-01-29', [applied('BD500', '2026-01-01')]), null);
assert.equal(earliestAllowedPrepDate('BD500', '2026-01-10', [applied('BD500', '2026-01-01')]), '2026-01-29');
// Symmetric: a 500 scheduled later also blocks an earlier one
assert.equal(findPrepConflict('BD500', '2026-01-01', [applied('BD500', '2026-01-20')])?.rule, 'interval');

// 501: 14 days
assert.equal(findPrepConflict('BD501', '2026-01-14', [applied('BD501', '2026-01-01')])?.rule, 'interval');
assert.equal(findPrepConflict('BD501', '2026-01-15', [applied('BD501', '2026-01-01')]), null);

// CPP: 21 days
assert.equal(earliestAllowedPrepDate('CPP', '2026-01-02', [applied('CPP', '2026-01-01')]), '2026-01-22');

// 500 + 501 never the same day
assert.equal(findPrepConflict('BD501', '2026-03-01', [applied('BD500', '2026-03-01')])?.rule, 'same_day_500_501');
assert.equal(findPrepConflict('BD500', '2026-03-01', [applied('BD501', '2026-03-01')])?.rule, 'same_day_500_501');

// 7-day buffer after 500 before 501 — both scheduling directions
assert.equal(findPrepConflict('BD501', '2026-03-07', [applied('BD500', '2026-03-01')])?.rule, 'buffer_after_500');
assert.equal(findPrepConflict('BD501', '2026-03-08', [applied('BD500', '2026-03-01')]), null);
assert.equal(findPrepConflict('BD500', '2026-03-01', [applied('BD501', '2026-03-05')])?.rule, 'buffer_after_500');
// 501 BEFORE a 500 is fine
assert.equal(findPrepConflict('BD500', '2026-03-05', [applied('BD501', '2026-03-01')]), null);

// Names from the garden timeline / Chupchu
assert.equal(normalizePrepCode('500'), 'BD500');
assert.equal(normalizePrepCode('bd501'), 'BD501');
assert.equal(normalizePrepCode('פרפרט 500'), 'BD500');
assert.equal(normalizePrepCode('cpp'), 'CPP');
assert.equal(normalizePrepCode('508'), null);

console.log('bdPrepRules: all assertions passed');

/**
 * Guard tests for the BD 500 dose calculator, using the real params from bd500.json.
 * Run with: npx tsx packages/shared/__tests__/bd500Dose.test.ts
 */
import assert from 'assert';
import manual from '../data/manuals/bd500.json';
import { computeBd500Dose } from '../src/utils/bd500Dose';
import type { Bd500DoseParams } from '../src/types/manual';

const calc = manual.steps.flatMap(s => ('widget' in s && s.widget?.type === 'calculator' ? [s.widget] : []))[0] as { params: Bd500DoseParams };
const p = calc.params;

// The agreed numbers: 0.025 g/m², 0.01 L/m², minimum batch 5 g in 4 L
assert.equal(p.gramsPerM2, 0.025);
assert.equal(p.waterLitersPerM2, 0.01);
assert.equal(p.minGrams, 5);
assert.equal(p.minWaterLiters, 4);

// 100 m² → 2.5 g / 1 L, but never below the minimum batch
let d = computeBd500Dose(100, p);
assert.deepEqual([d.grams, d.liters, d.isMinimumBatch], [5, 4, true]);
assert.equal(d.minimumBatchCoversM2, 200);

// 0 / invalid area → minimum batch
assert.deepEqual([computeBd500Dose(0, p).grams, computeBd500Dose(NaN, p).liters], [5, 4]);

// 1000 m² → 25 g in 10 L (exactly one bucket, so no bucket count)
d = computeBd500Dose(1000, p);
assert.deepEqual([d.grams, d.liters, d.isMinimumBatch, d.buckets], [25, 10, false, null]);

// 2500 m² → 62.5 g in 25 L = 3 buckets of 10 L
d = computeBd500Dose(2500, p);
assert.deepEqual([d.grams, d.liters, d.buckets], [62.5, 25, 3]);

// rounding goes up, never under-doses: 230 m² → 5.75 → 6 g
assert.equal(computeBd500Dose(230, p).grams, 6);

console.log('bd500Dose: all assertions passed');

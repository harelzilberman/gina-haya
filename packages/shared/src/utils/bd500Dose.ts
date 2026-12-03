import type { Bd500DoseParams } from '../types/manual';

export interface Bd500Dose {
  grams: number;
  liters: number;
  /** The garden is small enough that the minimum batch applies (spray all of it). */
  isMinimumBatch: boolean;
  /** Area the minimum batch covers at the app's rate (m²). */
  minimumBatchCoversM2: number;
  /** Number of buckets of params.bucketLiters, when liters exceed one bucket; else null. */
  buckets: number | null;
}

/** Round UP to the step, so rounding never under-doses. */
function ceilTo(value: number, step: number): number {
  if (!(step > 0)) return value;
  // the epsilon keeps exact multiples (2.5 / 0.5) from creeping up a step
  return Math.ceil(value / step - 1e-9) * step;
}

/**
 * BD 500 batch for a garden area, from the manual's calculator params
 * (packages/shared/data/manuals/bd500.json). Never below the minimum batch.
 */
export function computeBd500Dose(areaM2: number, p: Bd500DoseParams): Bd500Dose {
  const area = Number.isFinite(areaM2) && areaM2 > 0 ? areaM2 : 0;
  const rawGrams = ceilTo(area * p.gramsPerM2, p.roundGramsTo);
  const rawLiters = ceilTo(area * p.waterLitersPerM2, p.roundLitersTo);
  const grams = Math.max(p.minGrams, rawGrams);
  const liters = Math.max(p.minWaterLiters, rawLiters);
  const bucket = p.bucketLiters ?? 0;
  return {
    grams,
    liters,
    isMinimumBatch: rawGrams <= p.minGrams && rawLiters <= p.minWaterLiters,
    minimumBatchCoversM2: Math.min(p.minGrams / p.gramsPerM2, p.minWaterLiters / p.waterLitersPerM2),
    buckets: bucket > 0 && liters > bucket ? Math.ceil(liters / bucket) : null,
  };
}

import type { HorsetailTeaParams } from '../types/manual';

// ── Horsetail tea, BD 508 (horsetail-tea manual, step "boil") ───────────────
//
// Water in the pot → grams of dried horsetail. Constants live in the manual
// JSON (packages/shared/data/manuals/horsetail-tea.json). Diluting the finished
// tea is the generic computeDilution (utils/dilution.ts).

export interface HorsetailTea {
  waterLiters: number;
  /** Rounded up to params.roundGramsTo. */
  horsetailGrams: number;
}

/** Float noise guard: 0.2 * 15 must count as 3 steps, not 3.000…4. */
const EPS = 1e-9;

/** Missing, negative or non-numeric water → zeros. */
export function computeHorsetailTea(waterLiters: number | null | undefined, p: HorsetailTeaParams): HorsetailTea {
  const water = typeof waterLiters === 'number' && Number.isFinite(waterLiters) && waterLiters > 0 ? waterLiters : 0;
  const steps = Math.max(0, Math.ceil((water * p.gramsPerLiter) / p.roundGramsTo - EPS));
  return { waterLiters: water, horsetailGrams: Math.round(steps * p.roundGramsTo * 1000) / 1000 };
}

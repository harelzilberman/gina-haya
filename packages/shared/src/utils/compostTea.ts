import type { CompostTeaParams } from '../types/manual';

// ── Aerated compost tea (compost-tea manual, step "setup") ──────────────────
//
// Water in the bucket → liters of compost for the mesh bag and spoons of
// molasses (optional food for the microbes). Constants live in the manual JSON
// (packages/shared/data/manuals/compost-tea.json).

export interface CompostTea {
  waterLiters: number;
  /** Rounded up to params.roundCompostTo. */
  compostLiters: number;
  /** Rounded DOWN to params.roundTbspTo (never more sugar than asked); 0 for a very small batch. */
  molassesTbsp: number;
}

/** Float noise guard: 0.7 / 0.1 must count as 7 steps, not 6.999…. */
const EPS = 1e-9;

const clean = (n: number) => Math.round(n * 1000) / 1000;

export function computeCompostTea(waterLiters: number | null | undefined, p: CompostTeaParams): CompostTea {
  const water = typeof waterLiters === 'number' && Number.isFinite(waterLiters) && waterLiters > 0 ? waterLiters : 0;
  const compostSteps = Math.ceil(water / p.waterLitersPerLiterCompost / p.roundCompostTo - EPS);
  const tbspSteps = Math.floor(water / p.waterLitersPerTbspMolasses / p.roundTbspTo + EPS);
  return {
    waterLiters: water,
    compostLiters: clean(Math.max(0, compostSteps) * p.roundCompostTo),
    molassesTbsp: clean(Math.max(0, tbspSteps) * p.roundTbspTo),
  };
}

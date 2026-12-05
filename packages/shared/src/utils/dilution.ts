// ── Diluting a concentrate (generic: calculator kind "dilution") ────────────
//
// "1:10" means 1 part concentrate to 10 parts water, so the concentrate is 1/11
// of the finished volume. The ratios and the rounding step live in the manual
// JSON (first used by data/manuals/nettle-ferment.json).

export interface DilutionRatio {
  concentrateParts: number;
  waterParts: number;
}

export interface Dilution {
  /** The finished volume asked for (L). */
  totalLiters: number;
  /** Rounded DOWN to the step (never stronger than the ratio). */
  concentrateLiters: number;
  /** The rest of the finished volume. */
  waterLiters: number;
}

/** Float noise guard: 0.07 / 0.01 must count as 7 steps, not 6.999…. */
const EPS = 1e-9;
const clean = (n: number) => Math.round(n * 1000) / 1000;
const positive = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

/** Missing, negative or non-numeric volume or ratio → all zeros. */
export function computeDilution(totalLiters: number | null | undefined, ratio: DilutionRatio | undefined, roundTo = 0.01): Dilution {
  if (!positive(totalLiters) || !ratio || !positive(ratio.concentrateParts) || !positive(ratio.waterParts)) {
    return { totalLiters: 0, concentrateLiters: 0, waterLiters: 0 };
  }
  const exact = (totalLiters * ratio.concentrateParts) / (ratio.concentrateParts + ratio.waterParts);
  const step = positive(roundTo) ? roundTo : 0.01;
  const concentrate = clean(Math.floor(exact / step + EPS) * step);
  return { totalLiters, concentrateLiters: concentrate, waterLiters: clean(totalLiters - concentrate) };
}

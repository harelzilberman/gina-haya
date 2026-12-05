"use strict";
// ── Diluting a concentrate (generic: calculator kind "dilution") ────────────
//
// "1:10" means 1 part concentrate to 10 parts water, so the concentrate is 1/11
// of the finished volume. The ratios and the rounding step live in the manual
// JSON (first used by data/manuals/nettle-ferment.json).
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeDilution = computeDilution;
/** Float noise guard: 0.07 / 0.01 must count as 7 steps, not 6.999…. */
const EPS = 1e-9;
const clean = (n) => Math.round(n * 1000) / 1000;
const positive = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0;
/** Missing, negative or non-numeric volume or ratio → all zeros. */
function computeDilution(totalLiters, ratio, roundTo = 0.01) {
    if (!positive(totalLiters) || !ratio || !positive(ratio.concentrateParts) || !positive(ratio.waterParts)) {
        return { totalLiters: 0, concentrateLiters: 0, waterLiters: 0 };
    }
    const exact = (totalLiters * ratio.concentrateParts) / (ratio.concentrateParts + ratio.waterParts);
    const step = positive(roundTo) ? roundTo : 0.01;
    const concentrate = clean(Math.floor(exact / step + EPS) * step);
    return { totalLiters, concentrateLiters: concentrate, waterLiters: clean(totalLiters - concentrate) };
}
//# sourceMappingURL=dilution.js.map
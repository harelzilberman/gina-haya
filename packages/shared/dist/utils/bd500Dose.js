"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeBd500Dose = computeBd500Dose;
/** Round UP to the step, so rounding never under-doses. */
function ceilTo(value, step) {
    if (!(step > 0))
        return value;
    // the epsilon keeps exact multiples (2.5 / 0.5) from creeping up a step
    return Math.ceil(value / step - 1e-9) * step;
}
/**
 * BD 500 batch for a garden area, from the manual's calculator params
 * (packages/shared/data/manuals/bd500.json). Never below the minimum batch.
 */
function computeBd500Dose(areaM2, p) {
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
//# sourceMappingURL=bd500Dose.js.map
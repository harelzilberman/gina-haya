"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PREP_DOSE_INFO = exports.computeCppDose = exports.computeBd501Dose = exports.computeBd500Dose = void 0;
exports.computePrepDose = computePrepDose;
/** Drop float dust (3 × 0.1 → 0.30000000000000004). */
const tidy = (n) => Math.round(n * 1000) / 1000;
/** Round UP to the step, so rounding never under-doses. */
function ceilTo(value, step) {
    if (!(step > 0))
        return value;
    // the epsilon keeps exact multiples (2.5 / 0.5) from creeping up a step
    return tidy(Math.ceil(value / step - 1e-9) * step);
}
/** The batch for a garden area. Never below the minimum batch. */
function computePrepDose(areaM2, p) {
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
/** BD 500 batch (params: data/manuals/bd500.json). */
exports.computeBd500Dose = computePrepDose;
/** BD 501 batch (params: data/manuals/bd501.json). */
exports.computeBd501Dose = computePrepDose;
/** CPP (cow pat pit) batch (params: data/manuals/cpp-apply.json). */
exports.computeCppDose = computePrepDose;
const STIR_AN_HOUR = {
    he: 'ערבוב: שעה שלמה, בכל גודל של מנה.',
    en: 'Stirring: a full hour, whatever the batch size.',
};
exports.PREP_DOSE_INFO = {
    'bd500-dose': { name: { he: 'פרפרט 500', en: 'BD 500' }, stirNote: STIR_AN_HOUR },
    'bd501-dose': { name: { he: 'פרפרט 501', en: 'BD 501' }, gramDecimals: 1, stirNote: STIR_AN_HOUR },
    'cpp-dose': {
        name: { he: 'קומפוסט בור פרה (CPP)', en: 'cow pat pit (CPP)' },
        gramDecimals: 1,
        stirNote: { he: 'ערבוב: עשרים דקות, בכל גודל של מנה.', en: 'Stirring: twenty minutes, whatever the batch size.' },
    },
};
//# sourceMappingURL=prepDose.js.map
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeBd501Dose = computeBd501Dose;
const bd500Dose_1 = require("./bd500Dose");
/** Drop float dust (3 × 0.1 → 0.30000000000000004). */
const tidy = (n) => Math.round(n * 1000) / 1000;
/**
 * BD 501 batch for a garden area, from the manual's calculator params
 * (packages/shared/data/manuals/bd501.json). Same rules as BD 500: grams and
 * liters round UP to their steps (0.1 g, whole liters) and never go below the
 * minimum batch.
 */
function computeBd501Dose(areaM2, p) {
    const d = (0, bd500Dose_1.computeBd500Dose)(areaM2, p);
    return { ...d, grams: tidy(d.grams), liters: tidy(d.liters) };
}
//# sourceMappingURL=bd501Dose.js.map
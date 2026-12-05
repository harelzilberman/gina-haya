"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeHorsetailTea = computeHorsetailTea;
/** Float noise guard: 0.2 * 15 must count as 3 steps, not 3.000…4. */
const EPS = 1e-9;
/** Missing, negative or non-numeric water → zeros. */
function computeHorsetailTea(waterLiters, p) {
    const water = typeof waterLiters === 'number' && Number.isFinite(waterLiters) && waterLiters > 0 ? waterLiters : 0;
    const steps = Math.max(0, Math.ceil((water * p.gramsPerLiter) / p.roundGramsTo - EPS));
    return { waterLiters: water, horsetailGrams: Math.round(steps * p.roundGramsTo * 1000) / 1000 };
}
//# sourceMappingURL=horsetailTea.js.map
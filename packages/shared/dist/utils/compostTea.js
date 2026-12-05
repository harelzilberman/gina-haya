"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computeCompostTea = computeCompostTea;
/** Float noise guard: 0.7 / 0.1 must count as 7 steps, not 6.999…. */
const EPS = 1e-9;
const clean = (n) => Math.round(n * 1000) / 1000;
function computeCompostTea(waterLiters, p) {
    const water = typeof waterLiters === 'number' && Number.isFinite(waterLiters) && waterLiters > 0 ? waterLiters : 0;
    const compostSteps = Math.ceil(water / p.waterLitersPerLiterCompost / p.roundCompostTo - EPS);
    const tbspSteps = Math.floor(water / p.waterLitersPerTbspMolasses / p.roundTbspTo + EPS);
    return {
        waterLiters: water,
        compostLiters: clean(Math.max(0, compostSteps) * p.roundCompostTo),
        molassesTbsp: clean(Math.max(0, tbspSteps) * p.roundTbspTo),
    };
}
//# sourceMappingURL=compostTea.js.map
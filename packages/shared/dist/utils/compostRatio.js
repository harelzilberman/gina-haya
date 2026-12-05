"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clampCompostRatio = clampCompostRatio;
exports.computeCompostRatio = computeCompostRatio;
function positive(n) {
    return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;
}
/** Clamp brown parts per green part; a missing / invalid ratio → defaultRatio. */
function clampCompostRatio(brownPerGreen, p) {
    const v = positive(brownPerGreen) || p.defaultRatio;
    return Math.min(p.maxRatio, Math.max(p.minRatio, v));
}
function computeCompostRatio(pile, brownPerGreen, p) {
    const length = positive(pile.lengthM);
    const width = positive(pile.widthM);
    const height = positive(pile.heightM);
    const ratio = clampCompostRatio(brownPerGreen, p);
    const totalLiters = Math.round(length * width * height * p.litersPerM3);
    const greenLiters = Math.round(totalLiters / (1 + ratio));
    const brownLiters = totalLiters - greenLiters;
    const barrows = (liters) => (liters > 0 ? Math.ceil(liters / p.wheelbarrowLiters) : 0);
    return {
        totalLiters,
        greenLiters,
        brownLiters,
        greenWheelbarrows: barrows(greenLiters),
        brownWheelbarrows: barrows(brownLiters),
        brownPerGreen: ratio,
        belowMinimum: totalLiters > 0 && (length < p.minLengthM || width < p.minWidthM || height < p.minHeightM),
    };
}
//# sourceMappingURL=compostRatio.js.map
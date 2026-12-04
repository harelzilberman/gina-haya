"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clampCompostLayer = clampCompostLayer;
exports.computeCompostVolume = computeCompostVolume;
function positive(n) {
    return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;
}
/** Clamp a layer to the params' range; a missing / invalid layer → defaultLayerCm. */
function clampCompostLayer(layerCm, p) {
    const v = positive(layerCm) || p.defaultLayerCm;
    return Math.min(p.maxLayerCm, Math.max(p.minLayerCm, v));
}
/**
 * Compost needed for a bed: give `areaM2`, or `lengthM` × `widthM` (area wins
 * when both are given). Liters, wheelbarrows and bags are rounded up.
 */
function computeCompostVolume(bed, layerCm, p) {
    const areaM2 = positive(bed.areaM2) || positive(bed.lengthM) * positive(bed.widthM);
    const layer = clampCompostLayer(layerCm, p);
    // the epsilon keeps float noise (3 × 1.2 × 3 × 10 = 108.00000000000001) from adding a liter
    const liters = areaM2 > 0 ? Math.ceil(areaM2 * layer * p.litersPerM2PerCm - 1e-9) : 0;
    return {
        areaM2,
        layerCm: layer,
        liters,
        wheelbarrows: liters > 0 ? Math.ceil(liters / p.wheelbarrowLiters) : 0,
        bags: liters > 0 ? Math.ceil(liters / p.bagLiters) : 0,
    };
}
//# sourceMappingURL=compostVolume.js.map
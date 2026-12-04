import type { CompostVolumeParams } from '../types/manual';
export interface CompostVolume {
    areaM2: number;
    /** The layer actually used, clamped to [minLayerCm, maxLayerCm]. */
    layerCm: number;
    /** Rounded up to whole liters. */
    liters: number;
    /** Rounded up; 0 when there is nothing to spread. */
    wheelbarrows: number;
    bags: number;
}
/** Clamp a layer to the params' range; a missing / invalid layer → defaultLayerCm. */
export declare function clampCompostLayer(layerCm: number | null | undefined, p: CompostVolumeParams): number;
/**
 * Compost needed for a bed: give `areaM2`, or `lengthM` × `widthM` (area wins
 * when both are given). Liters, wheelbarrows and bags are rounded up.
 */
export declare function computeCompostVolume(bed: {
    areaM2?: number | null;
    lengthM?: number | null;
    widthM?: number | null;
}, layerCm: number | null | undefined, p: CompostVolumeParams): CompostVolume;
//# sourceMappingURL=compostVolume.d.ts.map
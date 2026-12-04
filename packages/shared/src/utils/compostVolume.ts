import type { CompostVolumeParams } from '../types/manual';

// ── Compost for a bed (bed-prep manual, step "compost") ─────────────────────
//
// 1 cm of compost on 1 m² = 10 L (params.litersPerM2PerCm). Constants live in
// the manual JSON (packages/shared/data/manuals/bed-prep.json).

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

function positive(n: number | null | undefined): number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;
}

/** Clamp a layer to the params' range; a missing / invalid layer → defaultLayerCm. */
export function clampCompostLayer(layerCm: number | null | undefined, p: CompostVolumeParams): number {
  const v = positive(layerCm) || p.defaultLayerCm;
  return Math.min(p.maxLayerCm, Math.max(p.minLayerCm, v));
}

/**
 * Compost needed for a bed: give `areaM2`, or `lengthM` × `widthM` (area wins
 * when both are given). Liters, wheelbarrows and bags are rounded up.
 */
export function computeCompostVolume(
  bed: { areaM2?: number | null; lengthM?: number | null; widthM?: number | null },
  layerCm: number | null | undefined,
  p: CompostVolumeParams,
): CompostVolume {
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

import type { CompostRatioParams } from '../types/manual';

// ── Green and brown for a compost pile (compost-pile manual, step "ratio") ──
//
// The pile's volume is length × width × height; it is split by volume into
// 1 part green : `brownPerGreen` parts brown. The little garden soil between
// the layers is not counted. Constants live in the manual JSON
// (packages/shared/data/manuals/compost-pile.json).

export interface CompostRatio {
  /** Rounded to whole liters; green + brown = total. */
  totalLiters: number;
  greenLiters: number;
  brownLiters: number;
  /** Rounded up; 0 when there is nothing to bring. */
  greenWheelbarrows: number;
  brownWheelbarrows: number;
  /** The ratio actually used, clamped to [minRatio, maxRatio]. */
  brownPerGreen: number;
  /** A real pile, but too small to heat up well. */
  belowMinimum: boolean;
}

function positive(n: number | null | undefined): number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;
}

/** Clamp brown parts per green part; a missing / invalid ratio → defaultRatio. */
export function clampCompostRatio(brownPerGreen: number | null | undefined, p: CompostRatioParams): number {
  const v = positive(brownPerGreen) || p.defaultRatio;
  return Math.min(p.maxRatio, Math.max(p.minRatio, v));
}

export function computeCompostRatio(
  pile: { lengthM?: number | null; widthM?: number | null; heightM?: number | null },
  brownPerGreen: number | null | undefined,
  p: CompostRatioParams,
): CompostRatio {
  const length = positive(pile.lengthM);
  const width = positive(pile.widthM);
  const height = positive(pile.heightM);
  const ratio = clampCompostRatio(brownPerGreen, p);
  const totalLiters = Math.round(length * width * height * p.litersPerM3);
  const greenLiters = Math.round(totalLiters / (1 + ratio));
  const brownLiters = totalLiters - greenLiters;
  const barrows = (liters: number) => (liters > 0 ? Math.ceil(liters / p.wheelbarrowLiters) : 0);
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

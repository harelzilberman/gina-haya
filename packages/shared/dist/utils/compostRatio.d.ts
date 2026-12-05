import type { CompostRatioParams } from '../types/manual';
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
/** Clamp brown parts per green part; a missing / invalid ratio → defaultRatio. */
export declare function clampCompostRatio(brownPerGreen: number | null | undefined, p: CompostRatioParams): number;
export declare function computeCompostRatio(pile: {
    lengthM?: number | null;
    widthM?: number | null;
    heightM?: number | null;
}, brownPerGreen: number | null | undefined, p: CompostRatioParams): CompostRatio;
//# sourceMappingURL=compostRatio.d.ts.map
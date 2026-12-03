import type { Bd500DoseParams } from '../types/manual';
export interface Bd500Dose {
    grams: number;
    liters: number;
    /** The garden is small enough that the minimum batch applies (spray all of it). */
    isMinimumBatch: boolean;
    /** Area the minimum batch covers at the app's rate (m²). */
    minimumBatchCoversM2: number;
    /** Number of buckets of params.bucketLiters, when liters exceed one bucket; else null. */
    buckets: number | null;
}
/**
 * BD 500 batch for a garden area, from the manual's calculator params
 * (packages/shared/data/manuals/bd500.json). Never below the minimum batch.
 */
export declare function computeBd500Dose(areaM2: number, p: Bd500DoseParams): Bd500Dose;
//# sourceMappingURL=bd500Dose.d.ts.map
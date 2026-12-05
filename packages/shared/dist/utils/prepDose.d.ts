import type { LocalizedText, PrepDoseKind, PrepDoseParams } from '../types/manual';
export interface PrepDose {
    grams: number;
    liters: number;
    /** The garden is small enough that the minimum batch applies (spray all of it). */
    isMinimumBatch: boolean;
    /** Area the minimum batch covers at the app's rate (m²). */
    minimumBatchCoversM2: number;
    /** Number of buckets of params.bucketLiters, when liters exceed one bucket; else null. */
    buckets: number | null;
}
/** The batch for a garden area. Never below the minimum batch. */
export declare function computePrepDose(areaM2: number, p: PrepDoseParams): PrepDose;
/** BD 500 batch (params: data/manuals/bd500.json). */
export declare const computeBd500Dose: typeof computePrepDose;
/** BD 501 batch (params: data/manuals/bd501.json). */
export declare const computeBd501Dose: typeof computePrepDose;
/** CPP (cow pat pit) batch (params: data/manuals/cpp-apply.json). */
export declare const computeCppDose: typeof computePrepDose;
/** What the calculator says about each prep, beside its numbers. */
export interface PrepDoseInfo {
    /** As it reads after "grams of". */
    name: LocalizedText;
    /** Decimals shown for grams; absent → one below 10 g, none from 10 g. */
    gramDecimals?: number;
    stirNote: LocalizedText;
}
export declare const PREP_DOSE_INFO: Record<PrepDoseKind, PrepDoseInfo>;
//# sourceMappingURL=prepDose.d.ts.map
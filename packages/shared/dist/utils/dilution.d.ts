export interface DilutionRatio {
    concentrateParts: number;
    waterParts: number;
}
export interface Dilution {
    /** The finished volume asked for (L). */
    totalLiters: number;
    /** Rounded DOWN to the step (never stronger than the ratio). */
    concentrateLiters: number;
    /** The rest of the finished volume. */
    waterLiters: number;
}
/** Missing, negative or non-numeric volume or ratio → all zeros. */
export declare function computeDilution(totalLiters: number | null | undefined, ratio: DilutionRatio | undefined, roundTo?: number): Dilution;
//# sourceMappingURL=dilution.d.ts.map
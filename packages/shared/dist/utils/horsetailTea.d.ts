import type { HorsetailTeaParams } from '../types/manual';
export interface HorsetailTea {
    waterLiters: number;
    /** Rounded up to params.roundGramsTo. */
    horsetailGrams: number;
}
/** Missing, negative or non-numeric water → zeros. */
export declare function computeHorsetailTea(waterLiters: number | null | undefined, p: HorsetailTeaParams): HorsetailTea;
//# sourceMappingURL=horsetailTea.d.ts.map
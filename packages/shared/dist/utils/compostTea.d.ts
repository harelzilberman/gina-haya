import type { CompostTeaParams } from '../types/manual';
export interface CompostTea {
    waterLiters: number;
    /** Rounded up to params.roundCompostTo. */
    compostLiters: number;
    /** Rounded DOWN to params.roundTbspTo (never more sugar than asked); 0 for a very small batch. */
    molassesTbsp: number;
}
export declare function computeCompostTea(waterLiters: number | null | undefined, p: CompostTeaParams): CompostTea;
//# sourceMappingURL=compostTea.d.ts.map
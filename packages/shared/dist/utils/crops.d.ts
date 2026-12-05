import type { DayType } from '../types/calendar';
import type { LocalizedText, ManualTaskTemplate } from '../types/manual';
export interface Crop {
    id: string;
    name: LocalizedText;
    /** Other spellings, plurals and names, for search and task matching. */
    aliases: {
        he: string[];
        en: string[];
    };
    /** Which of the four calendar day types the crop belongs to. */
    element: DayType;
    depthCm: {
        min: number;
        max: number;
    };
    spacingCm: {
        inRow: number;
        betweenRows: number;
    };
    germinationDays: {
        min: number;
        max: number;
    };
    /** Sown straight into the bed, usually planted out from a seedling, or either. */
    method: 'direct' | 'transplant' | 'both';
    /** 1–12, northern hemisphere (Israel). */
    sowingMonths: number[];
    /** nameEn in web/src/data/plantTable.ts, or null. */
    plantTable: string | null;
    /** common_name_en in public.plants, or null. */
    plantsDb: string | null;
    /** The name is also an everyday Hebrew word (שום, בצל): needs a sowing / planting word to count. */
    ambiguousName?: boolean;
    note?: LocalizedText;
}
export interface CropData {
    needsReview: boolean;
    notes: string;
    sources: string[];
    crops: Crop[];
}
/** The day type as the calendar names it. */
export declare const ELEMENT_DAY_LABELS: Record<DayType, LocalizedText>;
export declare const SOWING_METHOD_LABELS: Record<Crop['method'], LocalizedText>;
export declare function findCrop(crops: Crop[], id: unknown): Crop | null;
/** Normalized for searching: no niqqud / geresh, base letters for final ones, יי → י, וו → ו. */
export declare function normalizeCropText(text: string): string;
/**
 * Crops whose Hebrew or English name (or alias) contains the query; names that
 * start with it come first. A leading ה / ל / ו is dropped when nothing else
 * matches ("העגבניה"). An empty query returns the whole list.
 */
export declare function searchCrops(crops: Crop[], query: string): Crop[];
/** The crop's usual months in a hemisphere (the south is six months off), sorted. */
export declare function cropSowingMonths(crop: Pick<Crop, 'sowingMonths'>, hemisphere?: 'north' | 'south'): number[];
/** Is "YYYY-MM-DD" in one of the crop's usual sowing months? */
export declare function isCropInSeason(crop: Pick<Crop, 'sowingMonths'>, date: string, hemisphere?: 'north' | 'south'): boolean;
/** "2–3", or "5" when both ends are equal. */
export declare function fmtRange(r: {
    min: number;
    max: number;
}): string;
/**
 * Task templates for one crop: "{crop}" becomes its name, and a template with
 * offsetFromCrop 'germinationMaxDays' lands that many days (plus offsetDays)
 * after the start date.
 */
export declare function resolveCropTasks(tasks: ManualTaskTemplate[], crop: Crop): ManualTaskTemplate[];
export interface CropTerm {
    term: string;
    /** Counts only next to a sowing / planting word (שום, בצל). */
    needsPlantingWord: boolean;
}
/** Every name and alias of every crop, for matching task titles. */
export declare function cropMatchTerms(crops: Crop[]): CropTerm[];
//# sourceMappingURL=crops.d.ts.map
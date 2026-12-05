import type { ManualTaskTemplate, SeasonOption } from '../types/manual';
/**
 * The default option for the garden's current season. An unknown latitude is
 * read as the northern hemisphere. No option claims the season → the first one.
 */
export declare function defaultSeasonOption(options: SeasonOption[], latitude: number | null | undefined, date: Date, timezone?: string | null): SeasonOption | undefined;
export declare function findSeasonOption(options: SeasonOption[], id: unknown): SeasonOption | undefined;
/**
 * Grams of seed mix for an area, rounded up to a whole gram. Missing, negative
 * or non-numeric input → 0.
 */
export declare function computeSeedRate(areaM2: number | null | undefined, gramsPerM2: number | null | undefined): number;
/** Does any task's date depend on the chosen season? */
export declare function tasksNeedSeason(tasks: ManualTaskTemplate[]): boolean;
/** Task templates for one season: offsetFromSeason adds its minimum days to flowering. */
export declare function resolveSeasonTasks(tasks: ManualTaskTemplate[], option: SeasonOption | undefined): ManualTaskTemplate[];
//# sourceMappingURL=seasonMix.d.ts.map
import type { BiodynamicDay } from '../types/calendar';
export type PrepCode = 'BD500' | 'BD501' | 'CPP';
export declare const PREP_CODES: readonly PrepCode[];
/** Minimum days between two applications of the same prep. */
export declare const PREP_MIN_INTERVAL_DAYS: Record<PrepCode, number>;
/** פרפרט 501 is blocked for this many days after a 500 (day 0 = the 500 day). */
export declare const BD501_BUFFER_AFTER_500_DAYS = 7;
export declare const PREP_LABELS: Record<PrepCode, {
    he: string;
    en: string;
}>;
/** The names CPP goes by in free text. "קומפוסט בחבית" (composting in a barrel) is not one. */
export declare const CPP_NAMES: readonly ["cpp", "cow pat", "barrel compost", "בור פרה", "קומפוסט חבית"];
/** Free-text prep names ("500", "bd500", "פרפרט 501", "cpp") → PrepCode, or null. */
export declare function normalizePrepCode(name: string | null | undefined): PrepCode | null;
export interface PrepEvent {
    prepCode: PrepCode;
    /** "YYYY-MM-DD" (garden-local date). */
    date: string;
    /** 'applied' = logged in the garden timeline or a task marked done; 'scheduled' = a pending task (planning mode only). */
    source: 'applied' | 'scheduled';
}
export type PrepConflictRule = 'interval' | 'same_day_500_501' | 'buffer_after_500';
export interface PrepConflict {
    rule: PrepConflictRule;
    other: PrepEvent;
    minDays: number;
}
/**
 * Which tasks count, by purpose:
 *   'planning' — can a prep be PLANNED on a date? (scheduling, the timing
 *                check, the day check, Chupchu's task inserts, rescheduling):
 *                done AND pending tasks count, so two planned 500s can't sit
 *                10 days apart. The task being edited / rescheduled is left
 *                out (excludeTaskId), so it never blocks itself.
 *   'history'  — what was actually APPLIED ("last application"): done only.
 * "skipped" never counts.
 */
export type PrepCountMode = 'planning' | 'history';
export declare const PREP_COUNTED_STATUSES: Record<PrepCountMode, readonly string[]>;
/**
 * garden_tasks rows → spacing events for `mode`. done → 'applied', pending →
 * 'scheduled' (planning only). `prepOf` names the row's prep, or null.
 */
export declare function prepEventsFromTasks<T extends {
    id?: string;
    date: string | null;
    status: string;
}>(rows: T[], prepOf: (row: T) => PrepCode | null, mode: PrepCountMode, opts?: {
    excludeTaskId?: string | null;
}): PrepEvent[];
/** The first rule `prep` on `date` breaks against `history`, or null when it is allowed. */
export declare function findPrepConflict(prep: PrepCode, date: string, history: PrepEvent[]): PrepConflict | null;
/** First date ≥ `from` with no conflict (searches `horizonDays`), or null. */
export declare function earliestAllowedPrepDate(prep: PrepCode, from: string, history: PrepEvent[], horizonDays?: number): string | null;
/** Friendly bilingual explanation of a conflict. */
export declare function describePrepConflict(prep: PrepCode, c: PrepConflict): {
    he: string;
    en: string;
};
export type PrepDayLike = Pick<BiodynamicDay, 'ascendingDescending' | 'nodeActive' | 'prep500Recommended' | 'prep501Recommended'> & Partial<Pick<BiodynamicDay, 'perigeeActive' | 'cppRecommended'>> & {
    nodeBlackoutToday?: boolean;
};
/**
 * The raw astronomical condition for a prep (prep_recommendations() in the
 * generator): 500 / CPP on a descending moon, 501 on an ascending moon (or a
 * day the calendar marks for 501), never on a node day; 501 also never at perigee.
 */
export declare function isPrepAstroWindow(prep: PrepCode, day: PrepDayLike): boolean;
/** The calendar's own spaced window flag for a prep, on a day that suits it. */
export declare function isPrepCalendarRecommended(prep: PrepCode, day: PrepDayLike): boolean;
//# sourceMappingURL=bdPrepRules.d.ts.map
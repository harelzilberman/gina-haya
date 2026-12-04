import { type PrepCode, type PrepConflict, type PrepDayLike, type PrepEvent } from '../constants/bdPrepRules';
import type { LocalizedText } from '../types/manual';
export type PrepDayInput = PrepDayLike & {
    date: string;
};
export interface PrepDayVerdict {
    date: string;
    good: boolean;
    astroOk: boolean;
    calendarRecommended: boolean;
    cooldownOk: boolean;
    conflict: PrepConflict | null;
    /** Plain-language reasons, in the order the gardener should read them. */
    reasons: LocalizedText[];
}
/**
 * Reasons for one day. `when: 'today'` words them for today ("הירח יורד היום"),
 * 'date' for a chosen date ("הירח יורד ביום הזה").
 */
export declare function prepDayReasons(prep: PrepCode, day: PrepDayLike | undefined, conflict: PrepConflict | null, when?: 'today' | 'date'): LocalizedText[];
/** The verdict for one date (`day` undefined: no calendar data → not good). */
export declare function evaluatePrepDay(prep: PrepCode, date: string, day: PrepDayLike | undefined, history: PrepEvent[], when?: 'today' | 'date'): PrepDayVerdict;
export declare const MAX_SUGGESTED_DATES = 3;
export type ScheduleDecision = 
/** Blocked by the cooldown rules (409). Never overridable. */
{
    kind: 'cooldown';
    conflict: PrepConflict;
    reason: LocalizedText;
    earliestAllowedDate: string | null;
}
/** Allowed by cooldown, but not a good day for the prep: don't save; suggest. */
 | {
    kind: 'notGoodDay';
    warning: LocalizedText;
    reasons: LocalizedText[];
    suggestedDates: string[];
}
/** Save. `forced`: saved on a not-good day because the gardener insisted. */
 | {
    kind: 'ok';
    forced: boolean;
};
export interface ScheduleInput {
    prep: PrepCode;
    date: string;
    /** Earliest date a suggestion may fall on (the garden's today). */
    today: string;
    /** Calendar days around the date (at least the chosen date; more → suggestions). */
    days: PrepDayInput[];
    history: PrepEvent[];
    /** Skip the day-quality check (never the cooldown). */
    force?: boolean;
}
/**
 * Nearest good dates to `date` (not before `today`), closest first; on a tie
 * the earlier date wins. Good = moon / node fit and no cooldown conflict.
 */
export declare function suggestPrepDates(prep: PrepCode, date: string, today: string, days: PrepDayInput[], history: PrepEvent[], max?: number): string[];
export declare function decideManualSchedule(input: ScheduleInput): ScheduleDecision;
//# sourceMappingURL=prepDayCheck.d.ts.map
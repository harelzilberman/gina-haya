import { type PrepConflict, type PrepDayLike, type PrepEvent } from '../constants/bdPrepRules';
import { type ManualActivityCode } from '../constants/manualActivities';
import type { BiodynamicDay, DayType } from '../types/calendar';
import type { LocalizedText } from '../types/manual';
/** The calendar fields the day checks read (a BiodynamicDay fits). */
export type ActivityDayLike = PrepDayLike & Partial<Pick<BiodynamicDay, 'perigeeActive' | 'dayType'>>;
export type PrepDayInput = ActivityDayLike & {
    date: string;
};
/** Soil work: descending moon (hemisphere rule already applied), not a node or perigee day. */
export declare function isSoilWorkDay(day: ActivityDayLike): boolean;
/** Transplanting: descending moon (hemisphere rule already applied), not a node or perigee day. */
export declare function isTransplantDay(day: ActivityDayLike): boolean;
/** What an activity needs besides the day: SOWING and TRANSPLANT use the crop's element. */
export interface ActivityContext {
    element?: DayType;
}
/**
 * Sowing a crop: a day of its element, not a node or perigee day (the moon's
 * direction doesn't block). Without an element nothing is a sowing day.
 */
export declare function isSowingDay(day: ActivityDayLike, element: DayType | undefined): boolean;
/** The moon / day condition for any activity. */
export declare function isActivityAstroWindow(activity: ManualActivityCode, day: ActivityDayLike, ctx?: ActivityContext): boolean;
/**
 * The calendar's pick: the prep window flag; soil work: a good root day;
 * sowing: an ascending moon; transplanting: a day of the crop's element.
 */
export declare function isActivityCalendarRecommended(activity: ManualActivityCode, day: ActivityDayLike, ctx?: ActivityContext): boolean;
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
export declare function prepDayReasons(prep: ManualActivityCode, day: ActivityDayLike | undefined, conflict: PrepConflict | null, when?: 'today' | 'date', ctx?: ActivityContext): LocalizedText[];
/**
 * The verdict for one date (`day` undefined: no calendar data → not good).
 * `prep` may be any manual activity; only BD preps have a cooldown.
 */
export declare function evaluatePrepDay(prep: ManualActivityCode, date: string, day: ActivityDayLike | undefined, history: PrepEvent[], when?: 'today' | 'date', ctx?: ActivityContext): PrepDayVerdict;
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
    prep: ManualActivityCode;
    date: string;
    /** Earliest date a suggestion may fall on (the garden's today). */
    today: string;
    /** Calendar days around the date (at least the chosen date; more → suggestions). */
    days: PrepDayInput[];
    history: PrepEvent[];
    /** Skip the day-quality check (never the cooldown). */
    force?: boolean;
    /** SOWING / TRANSPLANT: the crop's element. */
    element?: DayType;
}
/**
 * Nearest good dates to `date` (not before `today`), closest first; on a tie
 * the earlier date wins. Good = moon / node fit and no cooldown conflict.
 */
export declare function suggestPrepDates(prep: ManualActivityCode, date: string, today: string, days: PrepDayInput[], history: PrepEvent[], max?: number, ctx?: ActivityContext): string[];
export declare function decideManualSchedule(input: ScheduleInput): ScheduleDecision;
/**
 * The suggested date for a manual's task template: the first good day for its
 * activity on or after today + offsetDays (searching `days`); with no activity,
 * or no good day in `days`, today + offsetDays itself.
 */
export declare function templateDefaultDate(template: {
    offsetDays: number;
    activityCode?: ManualActivityCode;
}, today: string, days: PrepDayInput[], history?: PrepEvent[], ctx?: ActivityContext): string;
//# sourceMappingURL=prepDayCheck.d.ts.map
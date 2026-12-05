import type { PrepCode } from '../constants/bdPrepRules';
import type { LocalizedText } from '../types/manual';
/** Late afternoon recommended, early morning also possible (BD 500). */
export interface AfternoonPrepHoursRule {
    profile: 'afternoon';
    /** The afternoon window opens this many minutes before sunset and ends at sunset. */
    afternoonMinutesBeforeSunset: number;
    /** The morning window runs from sunrise for this many minutes. */
    morningMinutesAfterSunrise: number;
    /** Stirring time before the prep can go on. */
    stirMinutes: number;
    /** Start stirring no later than this many minutes before sunset (stir + spray). */
    latestStirMinutesBeforeSunset: number;
    /** Where the numbers come from (values to review). */
    notes?: string;
}
/** One recommended window around sunrise, no afternoon (BD 501). */
export interface MorningPrepHoursRule {
    profile: 'morning';
    /** The window opens this many minutes before sunrise; stirring starts then… */
    morningStartMinutesBeforeSunrise: number;
    /** …and closes this many minutes after sunrise. */
    morningMinutesAfterSunrise: number;
    /** Stirring time before the prep can go on. */
    stirMinutes: number;
    /** Where the numbers come from (values to review). */
    notes: string;
}
export type PrepHoursRule = AfternoonPrepHoursRule | MorningPrepHoursRule;
export declare const PREP_HOURS_RULES: Partial<Record<PrepCode, PrepHoursRule>>;
export interface TimeRange {
    /** "HH:MM", 24-hour, in the garden's timezone. */
    start: string;
    end: string;
}
/**
 * Hours of a day for work that wants a low sun (spraying, applying): a
 * morning window from sunrise and an afternoon window before sunset. Kept in
 * a manual's JSON (e.g. garlic-spray's treatmentPlan.hours).
 */
export interface DayHoursRule extends AfternoonWindowRule {
    /** The morning window runs from sunrise for this many minutes. */
    morningMinutesAfterSunrise: number;
}
/** A morning window from sunrise, on its own (e.g. horsetail tea). */
export interface SunriseWindowRule {
    /** The window runs from sunrise for this many minutes. */
    morningMinutesAfterSunrise: number;
}
/** An afternoon window before sunset, on its own (e.g. transplanting). */
export interface AfternoonWindowRule {
    /** The afternoon window opens this many minutes before sunset… */
    afternoonStartMinutesBeforeSunset: number;
    /** …and closes this many minutes before sunset (0 = at sunset). */
    afternoonEndMinutesBeforeSunset: number;
}
export interface DayHours {
    date: string;
    timezone: string;
    sunrise: string;
    sunset: string;
    morning: TimeRange;
    afternoon: TimeRange;
}
/**
 * Morning / afternoon windows on the local day `date` ("YYYY-MM-DD") at the
 * garden. Null when the coordinates are missing or the sun does not rise or
 * set that day (polar day / night).
 */
export declare function dayHours(rule: DayHoursRule, date: string, latitude: number, longitude: number, timeZone: string | null | undefined): DayHours | null;
/** The afternoon window on the local day `date` at the garden; null as in dayHours. */
export declare function afternoonWindow(rule: AfternoonWindowRule, date: string, latitude: number, longitude: number, timeZone: string | null | undefined): TimeRange | null;
/** One line: "אחר הצהריים 14:10–16:40 (מומלץ)". */
export declare function describeAfternoonWindow(r: TimeRange): LocalizedText;
/** One line: "בוקר 06:20–08:20 · אחר הצהריים 13:50–14:50". */
export declare function describeDayHours(h: DayHours): LocalizedText;
export interface PrepDayHours {
    date: string;
    timezone: string;
    sunrise: string;
    sunset: string;
    /** Late afternoon, sun low (recommended). Null for a morning-only prep (BD 501). */
    afternoon: (TimeRange & {
        /** Start stirring from here (the window start)… */
        stirFrom: string;
        /** …and no later than this, so the prep is on before sunset. */
        stirBy: string;
    }) | null;
    /**
     * Early morning. Beside an afternoon window it is "also possible"; alone it
     * is the recommended window, and stirFrom says when to start stirring.
     */
    morning: TimeRange & {
        stirFrom?: string;
    };
}
/**
 * Application hours for `prep` on the local day `date` ("YYYY-MM-DD") at the
 * garden. Null when the prep has no hours rule, or the sun does not rise or
 * set that day (polar day / night).
 */
export declare function prepDayHours(prep: PrepCode, date: string, latitude: number, longitude: number, timeZone: string | null | undefined): PrepDayHours | null;
/** The window from sunrise on the local day `date` at the garden; null as in dayHours. */
export declare function sunriseWindow(rule: SunriseWindowRule, date: string, latitude: number, longitude: number, timeZone: string | null | undefined): TimeRange | null;
/** One line: "בוקר 05:35–08:05". */
export declare function describeMorningWindow(r: TimeRange): LocalizedText;
/**
 * One line: "אחר הצהריים 14:20–16:50 (מומלץ) · בוקר 06:20–08:20 (אפשרי גם)",
 * or for a morning-only prep "בוקר 05:35–08:05 (מומלץ)".
 */
export declare function describePrepDayHours(h: PrepDayHours): LocalizedText;
/** When to start stirring for the recommended window. */
export declare function describePrepStirHint(h: PrepDayHours): LocalizedText;
/** The hours line written into the notes of a prep task booked from a manual. */
export declare function describePrepTaskNote(h: PrepDayHours): LocalizedText;
//# sourceMappingURL=prepHours.d.ts.map
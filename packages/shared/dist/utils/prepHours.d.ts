import type { PrepCode } from '../constants/bdPrepRules';
import type { LocalizedText } from '../types/manual';
export interface PrepHoursRule {
    /** The afternoon window opens this many minutes before sunset and ends at sunset. */
    afternoonMinutesBeforeSunset: number;
    /** The morning window runs from sunrise for this many minutes. */
    morningMinutesAfterSunrise: number;
    /** Stirring time before the prep can go on. */
    stirMinutes: number;
    /** Start stirring no later than this many minutes before sunset (stir + spray). */
    latestStirMinutesBeforeSunset: number;
}
export declare const PREP_HOURS_RULES: Partial<Record<PrepCode, PrepHoursRule>>;
export interface TimeRange {
    /** "HH:MM", 24-hour, in the garden's timezone. */
    start: string;
    end: string;
}
export interface PrepDayHours {
    date: string;
    timezone: string;
    sunrise: string;
    sunset: string;
    /** Recommended: late afternoon, sun low. */
    afternoon: TimeRange & {
        /** Start stirring from here (the window start)… */
        stirFrom: string;
        /** …and no later than this, so the prep is on before sunset. */
        stirBy: string;
    };
    /** Also possible: early morning, before the sun gets strong. */
    morning: TimeRange;
}
/**
 * Application hours for `prep` on the local day `date` ("YYYY-MM-DD") at the
 * garden. Null when the prep has no hours rule, or the sun does not rise or
 * set that day (polar day / night).
 */
export declare function prepDayHours(prep: PrepCode, date: string, latitude: number, longitude: number, timeZone: string | null | undefined): PrepDayHours | null;
/** One line: "אחר הצהריים 14:20–16:50 (מומלץ) · בוקר 06:20–08:20 (אפשרי גם)". */
export declare function describePrepDayHours(h: PrepDayHours): LocalizedText;
/** The stirring hint for the afternoon window. */
export declare function describePrepStirHint(h: PrepDayHours): LocalizedText;
//# sourceMappingURL=prepHours.d.ts.map
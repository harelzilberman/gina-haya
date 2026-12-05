import SunCalc from 'suncalc';
import { localDateToUTCMidnight } from './date';
import { DEFAULT_CALENDAR_TIMEZONE, isValidIanaTimeZone } from './calendarVariant';
import type { PrepCode } from '../constants/bdPrepRules';
import type { LocalizedText } from '../types/manual';

// ── Hours of the day to apply a prep ─────────────────────────────────────────
//
// Which DAYS suit a prep comes from the calendar (moon direction, nodes,
// cooldowns). This only adds the HOURS on such a day, from sunrise / sunset at
// the garden. Each prep has its own profile:
//   BD 500 — late afternoon while the sun is low (recommended), or early in the
//            morning before the sun gets strong.
//   BD 501 — the early morning only (stirring starts before sunrise).
//   CPP    — the BD 500 windows, with a 20-minute stir.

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

export const PREP_HOURS_RULES: Partial<Record<PrepCode, PrepHoursRule>> = {
  BD500: {
    profile: 'afternoon',
    afternoonMinutesBeforeSunset: 150,
    morningMinutesAfterSunrise: 120,
    stirMinutes: 60,
    latestStirMinutesBeforeSunset: 90,
  },
  CPP: {
    profile: 'afternoon',
    afternoonMinutesBeforeSunset: 150,
    morningMinutesAfterSunrise: 120,
    stirMinutes: 20,
    latestStirMinutesBeforeSunset: 50,
    notes: 'Values to review: the BD 500 windows; stirring 20 minutes plus 30 minutes to apply, so start no later than 50 minutes before sunset.',
  },
  BD501: {
    profile: 'morning',
    morningStartMinutesBeforeSunrise: 60,
    morningMinutesAfterSunrise: 90,
    stirMinutes: 60,
    notes: 'Values to review: stir one hour starting an hour before sunrise, apply right after; the window closes 1.5 h after sunrise.',
  },
};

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

const MINUTE_MS = 60_000;
const ROUND_MS = 5 * MINUTE_MS;

function hhmm(ms: number, timeZone: string): string {
  const rounded = Math.round(ms / ROUND_MS) * ROUND_MS;
  return new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' })
    .format(new Date(rounded));
}

/** Sunrise / sunset (ms) on the local day at the garden; null at the poles or without coordinates. */
function sunOn(date: string, latitude: number, longitude: number, timeZone: string | null | undefined): { zone: string; rise: number; set: number } | null {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const zone = isValidIanaTimeZone(timeZone) ? timeZone : DEFAULT_CALENDAR_TIMEZONE;
  const localNoon = Date.parse(localDateToUTCMidnight(date, zone)) + 12 * 60 * MINUTE_MS;
  const t = SunCalc.getTimes(new Date(localNoon), latitude, longitude);
  const rise = t.sunrise?.getTime();
  const set = t.sunset?.getTime();
  if (!Number.isFinite(rise) || !Number.isFinite(set) || set <= rise) return null;
  return { zone, rise, set };
}

/**
 * Morning / afternoon windows on the local day `date` ("YYYY-MM-DD") at the
 * garden. Null when the coordinates are missing or the sun does not rise or
 * set that day (polar day / night).
 */
export function dayHours(
  rule: DayHoursRule,
  date: string,
  latitude: number,
  longitude: number,
  timeZone: string | null | undefined,
): DayHours | null {
  const sun = sunOn(date, latitude, longitude, timeZone);
  if (!sun) return null;
  const { zone, rise, set } = sun;
  return {
    date,
    timezone: zone,
    sunrise: hhmm(rise, zone),
    sunset: hhmm(set, zone),
    morning: {
      start: hhmm(rise, zone),
      end: hhmm(rise + rule.morningMinutesAfterSunrise * MINUTE_MS, zone),
    },
    afternoon: {
      start: hhmm(set - rule.afternoonStartMinutesBeforeSunset * MINUTE_MS, zone),
      end: hhmm(set - rule.afternoonEndMinutesBeforeSunset * MINUTE_MS, zone),
    },
  };
}

/** The afternoon window on the local day `date` at the garden; null as in dayHours. */
export function afternoonWindow(
  rule: AfternoonWindowRule,
  date: string,
  latitude: number,
  longitude: number,
  timeZone: string | null | undefined,
): TimeRange | null {
  return dayHours({ ...rule, morningMinutesAfterSunrise: 0 }, date, latitude, longitude, timeZone)?.afternoon ?? null;
}

/** One line: "אחר הצהריים 14:10–16:40 (מומלץ)". */
export function describeAfternoonWindow(r: TimeRange): LocalizedText {
  const span = `${r.start}–${r.end}`;
  return { he: `אחר הצהריים ${span} (מומלץ)`, en: `Afternoon ${span} (recommended)` };
}

/** One line: "בוקר 06:20–08:20 · אחר הצהריים 13:50–14:50". */
export function describeDayHours(h: DayHours): LocalizedText {
  const m = `${h.morning.start}–${h.morning.end}`;
  const a = `${h.afternoon.start}–${h.afternoon.end}`;
  return {
    he: `בוקר ${m} · אחר הצהריים ${a}`,
    en: `Morning ${m} · Afternoon ${a}`,
  };
}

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
  morning: TimeRange & { stirFrom?: string };
}

/**
 * Application hours for `prep` on the local day `date` ("YYYY-MM-DD") at the
 * garden. Null when the prep has no hours rule, or the sun does not rise or
 * set that day (polar day / night).
 */
export function prepDayHours(
  prep: PrepCode,
  date: string,
  latitude: number,
  longitude: number,
  timeZone: string | null | undefined,
): PrepDayHours | null {
  const rule = PREP_HOURS_RULES[prep];
  if (!rule) return null;
  const sun = sunOn(date, latitude, longitude, timeZone);
  if (!sun) return null;
  const { zone, rise, set } = sun;
  const day = { date, timezone: zone, sunrise: hhmm(rise, zone), sunset: hhmm(set, zone) };
  const morningEnd = hhmm(rise + rule.morningMinutesAfterSunrise * MINUTE_MS, zone);
  if (rule.profile === 'morning') {
    const start = hhmm(rise - rule.morningStartMinutesBeforeSunrise * MINUTE_MS, zone);
    return { ...day, afternoon: null, morning: { start, end: morningEnd, stirFrom: start } };
  }
  const afternoonStart = hhmm(set - rule.afternoonMinutesBeforeSunset * MINUTE_MS, zone);
  return {
    ...day,
    afternoon: {
      start: afternoonStart,
      end: day.sunset,
      stirFrom: afternoonStart,
      stirBy: hhmm(set - rule.latestStirMinutesBeforeSunset * MINUTE_MS, zone),
    },
    morning: { start: day.sunrise, end: morningEnd },
  };
}

/** The window from sunrise on the local day `date` at the garden; null as in dayHours. */
export function sunriseWindow(
  rule: SunriseWindowRule,
  date: string,
  latitude: number,
  longitude: number,
  timeZone: string | null | undefined,
): TimeRange | null {
  const full: DayHoursRule = { ...rule, afternoonStartMinutesBeforeSunset: 0, afternoonEndMinutesBeforeSunset: 0 };
  return dayHours(full, date, latitude, longitude, timeZone)?.morning ?? null;
}

/** One line: "בוקר 05:35–08:05". */
export function describeMorningWindow(r: TimeRange): LocalizedText {
  const span = `${r.start}–${r.end}`;
  return { he: `בוקר ${span}`, en: `Morning ${span}` };
}

/**
 * One line: "אחר הצהריים 14:20–16:50 (מומלץ) · בוקר 06:20–08:20 (אפשרי גם)",
 * or for a morning-only prep "בוקר 05:35–08:05 (מומלץ)".
 */
export function describePrepDayHours(h: PrepDayHours): LocalizedText {
  const m = `${h.morning.start}–${h.morning.end}`;
  if (!h.afternoon) {
    return { he: `בוקר ${m} (מומלץ)`, en: `Morning ${m} (recommended)` };
  }
  const a = `${h.afternoon.start}–${h.afternoon.end}`;
  return {
    he: `אחר הצהריים ${a} (מומלץ) · בוקר ${m} (אפשרי גם)`,
    en: `Afternoon ${a} (recommended) · Morning ${m} (also possible)`,
  };
}

/** When to start stirring for the recommended window. */
export function describePrepStirHint(h: PrepDayHours): LocalizedText {
  if (!h.afternoon) {
    const from = h.morning.stirFrom ?? h.morning.start;
    return { he: `התחילו לערבב בשעה ${from}`, en: `Start stirring at ${from}` };
  }
  return {
    he: `התחילו לערבב בשעה ${h.afternoon.stirFrom} (ולא אחרי ${h.afternoon.stirBy}), ויישמו מיד בסיום, עד השקיעה (${h.sunset}).`,
    en: `Start stirring at ${h.afternoon.stirFrom} (no later than ${h.afternoon.stirBy}) and apply right after, before sunset (${h.sunset}).`,
  };
}

/** The hours line written into the notes of a prep task booked from a manual. */
export function describePrepTaskNote(h: PrepDayHours): LocalizedText {
  const m = `${h.morning.start}–${h.morning.end}`;
  if (!h.afternoon) {
    const from = h.morning.stirFrom ?? h.morning.start;
    return {
      he: `מומלץ בבוקר ${m}: התחילו לערבב בשעה ${from} ויישמו מיד בסיום.`,
      en: `Recommended: morning ${m}. Start stirring at ${from} and apply right after.`,
    };
  }
  const a = `${h.afternoon.start}–${h.afternoon.end}`;
  return {
    he: `מומלץ אחר הצהריים ${a}: התחילו לערבב ב-${h.afternoon.stirFrom} ויישמו מיד בסיום, עד השקיעה. אפשרי גם בבוקר ${m}.`,
    en: `Recommended: afternoon ${a}. Start stirring at ${h.afternoon.stirFrom} and apply right after, before sunset. Also possible: morning ${m}.`,
  };
}

import SunCalc from 'suncalc';
import { localDateToUTCMidnight } from './date';
import { DEFAULT_CALENDAR_TIMEZONE, isValidIanaTimeZone } from './calendarVariant';
import type { PrepCode } from '../constants/bdPrepRules';
import type { LocalizedText } from '../types/manual';

// ── Hours of the day to apply a prep ─────────────────────────────────────────
//
// Which DAYS suit a prep comes from the calendar (moon direction, nodes,
// cooldowns). This only adds the HOURS on such a day, from sunrise / sunset at
// the garden: BD 500 goes on in the late afternoon while the sun is low
// (recommended), or early in the morning before the sun gets strong.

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

export const PREP_HOURS_RULES: Partial<Record<PrepCode, PrepHoursRule>> = {
  BD500: {
    afternoonMinutesBeforeSunset: 150,
    morningMinutesAfterSunrise: 120,
    stirMinutes: 60,
    latestStirMinutesBeforeSunset: 90,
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
export interface DayHoursRule {
  /** The morning window runs from sunrise for this many minutes. */
  morningMinutesAfterSunrise: number;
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
export function prepDayHours(
  prep: PrepCode,
  date: string,
  latitude: number,
  longitude: number,
  timeZone: string | null | undefined,
): PrepDayHours | null {
  const rule = PREP_HOURS_RULES[prep];
  if (!rule) return null;
  const h = dayHours({
    morningMinutesAfterSunrise: rule.morningMinutesAfterSunrise,
    afternoonStartMinutesBeforeSunset: rule.afternoonMinutesBeforeSunset,
    afternoonEndMinutesBeforeSunset: 0,
  }, date, latitude, longitude, timeZone);
  const sun = sunOn(date, latitude, longitude, timeZone);
  if (!h || !sun) return null;
  return {
    ...h,
    afternoon: {
      ...h.afternoon,
      stirFrom: h.afternoon.start,
      stirBy: hhmm(sun.set - rule.latestStirMinutesBeforeSunset * MINUTE_MS, sun.zone),
    },
  };
}

/** One line: "אחר הצהריים 14:20–16:50 (מומלץ) · בוקר 06:20–08:20 (אפשרי גם)". */
export function describePrepDayHours(h: PrepDayHours): LocalizedText {
  const a = `${h.afternoon.start}–${h.afternoon.end}`;
  const m = `${h.morning.start}–${h.morning.end}`;
  return {
    he: `אחר הצהריים ${a} (מומלץ) · בוקר ${m} (אפשרי גם)`,
    en: `Afternoon ${a} (recommended) · Morning ${m} (also possible)`,
  };
}

/** The stirring hint for the afternoon window. */
export function describePrepStirHint(h: PrepDayHours): LocalizedText {
  return {
    he: `התחילו לערבב בשעה ${h.afternoon.stirFrom} (ולא אחרי ${h.afternoon.stirBy}), ויישמו מיד בסיום, עד השקיעה (${h.sunset}).`,
    en: `Start stirring at ${h.afternoon.stirFrom} (no later than ${h.afternoon.stirBy}) and apply right after, before sunset (${h.sunset}).`,
  };
}

import { addDaysISO, localTodayISO } from './calendarVariant';
import { getGardenSeason, type Season } from './season';
import type { FermentRange, ManualFermentCheck, PlantFermentParams } from '../types/manual';

// ── Fermented plant fertilizer (nettle-ferment) ─────────────────────────────
//
// Plants → water, and the weeks of fermenting that follow (fermentTracker).
// Quantities and day ranges live in the manual JSON
// (packages/shared/data/manuals/nettle-ferment.json).

export interface PlantFerment {
  plantsKg: number;
  waterLiters: number;
}

/** Kilograms of fresh plants → liters of water. Missing or negative input → zeros. */
export function computePlantFerment(plantsKg: number | null | undefined, p: PlantFermentParams): PlantFerment {
  const kg = typeof plantsKg === 'number' && Number.isFinite(plantsKg) && plantsKg > 0 ? plantsKg : 0;
  const water = Math.round((kg * p.litersPerKg) / p.roundLitersTo) * p.roundLitersTo;
  return { plantsKg: kg, waterLiters: Math.round(water * 1000) / 1000 };
}

/** The garden's season on a date; null when the latitude is unknown. */
export function seasonOnDate(latitude: number | null | undefined, dateISO: string): Season | null {
  return getGardenSeason(latitude, new Date(`${dateISO}T12:00:00Z`), 'UTC')?.season ?? null;
}

/** The ranges to show: the season's own, or all of them when no season picks one. */
export function fermentRangesFor(ranges: FermentRange[], season: Season | null): FermentRange[] {
  const match = season ? ranges.find(r => r.seasons.includes(season)) : undefined;
  return match ? [match] : ranges;
}

export interface FermentWindow {
  minDays: number;
  maxDays: number;
}

/** From the earliest to the latest ready day of the shown ranges. */
export function fermentWindow(ranges: FermentRange[]): FermentWindow {
  return {
    minDays: Math.min(...ranges.map(r => r.minDays)),
    maxDays: Math.max(...ranges.map(r => r.maxDays)),
  };
}

/** Days from the start to the check: the earliest of the shown ranges. */
export function fermentCheckDays(ranges: FermentRange[]): number {
  return Math.min(...ranges.map(r => r.checkAfterDays));
}

/** The one check booked for a ferment (kept in manual state). startDate null: booked before starting. */
export interface FermentCheckBooking {
  startDate: string | null;
  date: string;
}

/**
 * The check already booked for the ferment started on `startDate` (null: none
 * started), or null when one may be booked. A check booked before starting
 * counts for a ferment that starts by its date.
 */
export function bookedFermentCheck(
  booking: FermentCheckBooking | null | undefined,
  startDate: string | null,
  todayISO: string,
): FermentCheckBooking | null {
  if (!booking) return null;
  if (booking.startDate === startDate) return startDate !== null || booking.date >= todayISO ? booking : null;
  return booking.startDate === null && startDate !== null && booking.date >= startDate ? booking : null;
}

function daysBetween(fromISO: string, toISO: string): number {
  return Math.round((Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / 86_400_000);
}

export type FermentPhase = 'fermenting' | 'ready' | 'past';

/**
 * "Day N" (the start date is day 1) and where it falls: before the ready range,
 * inside it (start + minDays … start + maxDays), or after it.
 */
export function fermentProgress(startISO: string, todayISO: string, window: FermentWindow) {
  const elapsed = Math.max(0, daysBetween(startISO, todayISO));
  const phase: FermentPhase = elapsed < window.minDays ? 'fermenting' : elapsed <= window.maxDays ? 'ready' : 'past';
  return {
    day: elapsed + 1,
    phase,
    readyFrom: addDaysISO(startISO, window.minDays),
    readyTo: addDaysISO(startISO, window.maxDays),
  };
}

/** A check can be booked for a start no later than tomorrow (timezones) and no older than this. */
const MAX_START_AGE_DAYS = 90;

export function isValidFermentStart(startISO: unknown, todayISO: string): startISO is string {
  if (typeof startISO !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(startISO)) return false;
  const t = Date.parse(`${startISO}T00:00:00Z`);
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== startISO) return false;
  const age = daysBetween(startISO, todayISO);
  return age >= -1 && age <= MAX_START_AGE_DAYS;
}

/**
 * The garden_tasks fields of the "is it ready?" check: checkAfterDays after the
 * start, for the garden's season at the start (unknown latitude → the earliest
 * check), never before today. The route adds user, status and source.
 */
export function fermentCheckRow(
  widget: { ranges: FermentRange[]; check: ManualFermentCheck },
  startISO: string,
  garden: { latitude: number | null | undefined; timezone: string | null | undefined },
  lang: 'he' | 'en',
  link: string,
  now: Date = new Date(),
) {
  const days = fermentCheckDays(fermentRangesFor(widget.ranges, seasonOnDate(garden.latitude, startISO)));
  const wanted = addDaysISO(startISO, days);
  const today = localTodayISO(garden.timezone, now);
  const { check } = widget;
  return {
    date: wanted < today ? today : wanted,
    title: check.title[lang],
    type: check.type,
    category: check.category,
    notes: [check.notes?.[lang], link].filter((l): l is string => !!l).join('\n'),
  };
}

/**
 * The suggested date of a task counted from the ferment's start
 * (ManualTaskTemplate.fromFermentStart): start + offsetDays, never before today.
 * Not started → today + offsetDays.
 */
export function dateFromFermentStart(startISO: string | null, offsetDays: number, todayISO: string): string {
  const date = addDaysISO(startISO ?? todayISO, offsetDays);
  return date < todayISO ? todayISO : date;
}

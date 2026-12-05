import type { ManualTaskTemplate, SeasonOption } from '../types/manual';
import { getGardenSeason } from './season';

// ── Season mixes (seasonPicker, seed-rate calculator, season tasks) ─────────
//
// The options (mix, days to flowering, the garden seasons each is the default
// in) and the sowing rates live in the manual JSON
// (packages/shared/data/manuals/green-manure.json).

/**
 * The default option for the garden's current season. An unknown latitude is
 * read as the northern hemisphere. No option claims the season → the first one.
 */
export function defaultSeasonOption(
  options: SeasonOption[],
  latitude: number | null | undefined,
  date: Date,
  timezone?: string | null,
): SeasonOption | undefined {
  const known = latitude != null && Number.isFinite(Number(latitude));
  const season = getGardenSeason(known ? latitude : 0, date, timezone)!.season;
  return options.find(o => o.defaultInSeasons.includes(season)) ?? options[0];
}

export function findSeasonOption(options: SeasonOption[], id: unknown): SeasonOption | undefined {
  return typeof id === 'string' ? options.find(o => o.id === id) : undefined;
}

/**
 * Grams of seed mix for an area, rounded up to a whole gram. Missing, negative
 * or non-numeric input → 0.
 */
export function computeSeedRate(areaM2: number | null | undefined, gramsPerM2: number | null | undefined): number {
  const ok = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;
  if (!ok(areaM2) || !ok(gramsPerM2)) return 0;
  // the epsilon keeps float noise from adding a gram
  return Math.ceil(areaM2 * gramsPerM2 - 1e-9);
}

/** Does any task's date depend on the chosen season? */
export function tasksNeedSeason(tasks: ManualTaskTemplate[]): boolean {
  return tasks.some(t => !!t.offsetFromSeason);
}

/** Task templates for one season: offsetFromSeason adds its minimum days to flowering. */
export function resolveSeasonTasks(tasks: ManualTaskTemplate[], option: SeasonOption | undefined): ManualTaskTemplate[] {
  return tasks.map(({ offsetFromSeason, ...t }) => ({
    ...t,
    offsetDays: t.offsetDays + (offsetFromSeason === 'daysToFloweringMin' ? option?.daysToFlowering.min ?? 0 : 0),
  }));
}

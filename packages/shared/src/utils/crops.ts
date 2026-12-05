import type { DayType } from '../types/calendar';
import type { LocalizedText, ManualTaskTemplate } from '../types/manual';
import { cleanWords } from './textWords';

// ── Home-garden crops (data/crops.json) ──────────────────────────────────────
//
// The list the cropPicker widget shows and the SOWING day check reads. The data
// lives in packages/shared/data/crops.json; web imports it, the API reads it,
// and everything here takes the list as an argument.

export interface Crop {
  id: string;
  name: LocalizedText;
  /** Other spellings, plurals and names, for search and task matching. */
  aliases: { he: string[]; en: string[] };
  /** Which of the four calendar day types the crop belongs to. */
  element: DayType;
  depthCm: { min: number; max: number };
  spacingCm: { inRow: number; betweenRows: number };
  germinationDays: { min: number; max: number };
  /** Sown straight into the bed, usually planted out from a seedling, or either. */
  method: 'direct' | 'transplant' | 'both';
  /** 1–12, northern hemisphere (Israel). */
  sowingMonths: number[];
  /** nameEn in web/src/data/plantTable.ts, or null. */
  plantTable: string | null;
  /** common_name_en in public.plants, or null. */
  plantsDb: string | null;
  /** The name is also an everyday Hebrew word (שום, בצל): needs a sowing / planting word to count. */
  ambiguousName?: boolean;
  note?: LocalizedText;
}

export interface CropData {
  needsReview: boolean;
  notes: string;
  sources: string[];
  crops: Crop[];
}

/** The day type as the calendar names it. */
export const ELEMENT_DAY_LABELS: Record<DayType, LocalizedText> = {
  root:   { he: 'יום שורש', en: 'root day' },
  leaf:   { he: 'יום עלה',  en: 'leaf day' },
  flower: { he: 'יום פרח',  en: 'flower day' },
  fruit:  { he: 'יום פרי',  en: 'fruit day' },
};

export const SOWING_METHOD_LABELS: Record<Crop['method'], LocalizedText> = {
  direct:     { he: 'זורעים ישר בערוגה', en: 'Sow straight into the bed' },
  transplant: { he: 'נהוג לשתול שתיל (אפשר לזרוע במגש)', en: 'Usually planted as a seedling (can be sown in a tray)' },
  both:       { he: 'זריעה בערוגה או שתילת שתיל', en: 'Sow in the bed or plant a seedling' },
};

export function findCrop(crops: Crop[], id: unknown): Crop | null {
  return typeof id === 'string' ? crops.find(c => c.id === id) ?? null : null;
}

// ── Search ───────────────────────────────────────────────────────────────────

/** Normalized for searching: no niqqud / geresh, base letters for final ones, יי → י, וו → ו. */
export function normalizeCropText(text: string): string {
  return cleanWords(text).join(' ').replace(/יי/g, 'י').replace(/וו/g, 'ו');
}

/**
 * Crops whose Hebrew or English name (or alias) contains the query; names that
 * start with it come first. A leading ה / ל / ו is dropped when nothing else
 * matches ("העגבניה"). An empty query returns the whole list.
 */
export function searchCrops(crops: Crop[], query: string): Crop[] {
  const q = normalizeCropText(query);
  if (!q) return crops;
  const run = (needle: string) => crops
    .map((crop, i) => {
      const names = [crop.name.he, crop.name.en, ...crop.aliases.he, ...crop.aliases.en].map(normalizeCropText);
      const rank = names.some(n => n.startsWith(needle)) ? 0
        : names.some(n => n.split(' ').some(w => w.startsWith(needle))) ? 1
        : names.some(n => n.includes(needle)) ? 2
        : -1;
      return { crop, rank, i };
    })
    .filter(x => x.rank >= 0)
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map(x => x.crop);
  const hits = run(q);
  if (hits.length || q.length < 3 || !/^[הלו]/.test(q)) return hits;
  return run(q.slice(1));
}

// ── Season ───────────────────────────────────────────────────────────────────

/** The crop's usual months in a hemisphere (the south is six months off), sorted. */
export function cropSowingMonths(crop: Pick<Crop, 'sowingMonths'>, hemisphere: 'north' | 'south' = 'north'): number[] {
  const months = hemisphere === 'south' ? crop.sowingMonths.map(m => ((m + 5) % 12) + 1) : crop.sowingMonths;
  return [...months].sort((a, b) => a - b);
}

/** Is "YYYY-MM-DD" in one of the crop's usual sowing months? */
export function isCropInSeason(crop: Pick<Crop, 'sowingMonths'>, date: string, hemisphere: 'north' | 'south' = 'north'): boolean {
  return cropSowingMonths(crop, hemisphere).includes(Number(date.slice(5, 7)));
}

/** "2–3", or "5" when both ends are equal. */
export function fmtRange(r: { min: number; max: number }): string {
  return r.min === r.max ? String(r.min) : `${r.min}–${r.max}`;
}

// ── Crop-dependent calendar tasks (addToCalendar with cropActivity) ──────────

const CROP_PLACEHOLDER = /\{crop\}/g;

function fill(text: LocalizedText, crop: Crop): LocalizedText {
  return { he: text.he.replace(CROP_PLACEHOLDER, crop.name.he), en: text.en.replace(CROP_PLACEHOLDER, crop.name.en.toLowerCase()) };
}

/**
 * Task templates for one crop: "{crop}" becomes its name, and a template with
 * offsetFromCrop 'germinationMaxDays' lands that many days (plus offsetDays)
 * after the start date.
 */
export function resolveCropTasks(tasks: ManualTaskTemplate[], crop: Crop): ManualTaskTemplate[] {
  return tasks.map(({ offsetFromCrop, ...t }) => ({
    ...t,
    title: fill(t.title, crop),
    ...(t.notes ? { notes: fill(t.notes, crop) } : {}),
    offsetDays: t.offsetDays + (offsetFromCrop === 'germinationMaxDays' ? crop.germinationDays.max : 0),
  }));
}

// ── Task matching (relatedContentForTask) ────────────────────────────────────

export interface CropTerm {
  term: string;
  /** Counts only next to a sowing / planting word (שום, בצל). */
  needsPlantingWord: boolean;
}

/** Every name and alias of every crop, for matching task titles. */
export function cropMatchTerms(crops: Crop[]): CropTerm[] {
  return crops.flatMap(c => [c.name.he, c.name.en, ...c.aliases.he, ...c.aliases.en]
    .map(term => ({ term, needsPlantingWord: !!c.ambiguousName })));
}

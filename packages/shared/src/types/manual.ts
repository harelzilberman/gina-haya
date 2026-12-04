// ── Guided Manuals (מדריכים מודרכים) ────────────────────────────────────────
//
// Step-by-step how-to manuals that play like a video but advance at the
// gardener's pace. Source of truth: packages/shared/data/manuals/<slug>.json
// (+ index.json). The API serves them (GET /api/manuals…) with clip / voice /
// poster paths resolved to public Supabase Storage URLs.

import type { PrepCode } from '../constants/bdPrepRules';
import type { PrepDayHours } from '../utils/prepHours';

export interface LocalizedText {
  he: string;
  en: string;
}

export interface ManualChecklistWidget {
  type: 'checklist';
  items: LocalizedText[];
}

export interface ManualTimerWidget {
  type: 'timer';
  durationSec: number;
  /** Switch the stirring direction every N seconds (vortex → chaos → reverse). */
  alternateEverySec?: number;
  /** Direction labels shown while the timer runs (alternating). */
  labels?: { clockwise: LocalizedText; counterClockwise: LocalizedText };
}

/** Constants for the BD 500 dose calculator — kept in the manual JSON so they can be corrected without a code change. */
export interface Bd500DoseParams {
  /** Grams of prep per m² of garden. */
  gramsPerM2: number;
  /** Liters of water per m² of garden. */
  waterLitersPerM2: number;
  /** Smallest practical batch (a vortex needs some volume). */
  minGrams: number;
  minWaterLiters: number;
  /** Round results to this step (e.g. 0.5). */
  roundGramsTo: number;
  roundLitersTo: number;
  /** Default garden area shown in the input. */
  defaultAreaM2: number;
  /** Above this many liters, also show the batch as N buckets of this size. */
  bucketLiters?: number;
}

/** A published dose recommendation the app's rate was checked against. */
export interface ManualDoseSource {
  name: string;
  rate: LocalizedText;
}

export interface ManualCalculatorWidget {
  type: 'calculator';
  kind: 'bd500-dose';
  params: Bd500DoseParams;
  note?: LocalizedText;
  /** Why the app's rate differs from the sources (e.g. deliberately generous). */
  rateNote?: LocalizedText;
  sources?: ManualDoseSource[];
}

export interface ManualTimingCheckWidget {
  type: 'timingCheck';
  prepCode: PrepCode;
}

export interface ManualAddToCalendarWidget {
  type: 'addToCalendar';
  prepCode: PrepCode;
}

export type ManualWidget =
  | ManualChecklistWidget
  | ManualTimerWidget
  | ManualCalculatorWidget
  | ManualTimingCheckWidget
  | ManualAddToCalendarWidget;

export interface ManualStep {
  id: string;
  title: LocalizedText;
  /** What Chupchu says on this step (≈20 words max). */
  chupchuLine: LocalizedText;
  /** Optional extra detail under the line. */
  body?: LocalizedText;
  /** Remotion composition id, e.g. "bd500-stir". Rendered to clips/<id>.mp4 + .jpg. */
  clip: string;
  /** Storage paths in the "manuals" bucket, written by manual-studio's voice script. */
  voice?: Partial<Record<'he' | 'en', string>>;
  widget?: ManualWidget;
}

export interface Manual {
  slug: string;
  version: number;
  /** Draft: visible only to ADMIN_EMAIL until quantities and practices are verified. */
  needsReview: boolean;
  category: string;
  title: LocalizedText;
  summary: LocalizedText;
  estimatedMinutes: number;
  /** Links the manual to the BD prep cooldown rules (bdPrepRules.ts). */
  prepCode?: PrepCode;
  steps: ManualStep[];
}

/** One entry of packages/shared/data/manuals/index.json. */
export interface ManualIndexEntry {
  slug: string;
  title: LocalizedText;
  category: string;
  stepCount: number;
  estimatedMinutes: number;
  order: number;
}

// ── API response shapes ──────────────────────────────────────────────────────

export interface ManualListItem extends ManualIndexEntry {
  summary: LocalizedText;
  needsReview: boolean;
  prepCode: PrepCode | null;
  posterUrl: string | null;
}

export interface ResolvedManualStep extends Omit<ManualStep, 'voice'> {
  clipUrl: string;
  posterUrl: string;
  voiceUrl: Partial<Record<'he' | 'en', string>>;
}

export interface ResolvedManual extends Omit<Manual, 'steps'> {
  steps: ResolvedManualStep[];
}

export interface ManualTimingDay {
  date: string;
  /** Moon / node conditions fit the prep (descending + no node for 500). */
  astroOk: boolean;
  /** The calendar marks this a spaced prep window (prep500Recommended…). */
  calendarRecommended: boolean;
  /** No cooldown conflict with the garden's prep history. */
  cooldownOk: boolean;
}

export interface ManualTimingWindow {
  start: string;
  end: string;
  days: number;
  calendarRecommended: boolean;
  /** Application hours on the window's first day (null: no rule for this prep, or no location). */
  hours: PrepDayHours | null;
}

export interface ManualTimingResponse {
  prepCode: PrepCode;
  gardenId: string;
  timezone: string;
  hemisphere: 'north' | 'south';
  locationName: string | null;
  today: {
    date: string;
    good: boolean;
    reasons: LocalizedText[];
    /** Application hours today (null: no rule for this prep, or no location). */
    hours: PrepDayHours | null;
  };
  windows: ManualTimingWindow[];
  lastApplied: string | null;
}

export interface ManualScheduleConflict {
  error: 'prep_cooldown';
  reason: LocalizedText;
  conflict: { prepCode: PrepCode; date: string };
  earliestAllowedDate: string | null;
}

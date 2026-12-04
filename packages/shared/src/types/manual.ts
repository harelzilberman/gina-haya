// ── Guided Manuals (מדריכים מודרכים) ────────────────────────────────────────
//
// Step-by-step how-to manuals that play like a video but advance at the
// gardener's pace. Source of truth: packages/shared/data/manuals/<slug>.json
// (+ index.json). The API serves them (GET /api/manuals…) with clip / voice /
// poster paths resolved to public Supabase Storage URLs.

import type { PrepCode } from '../constants/bdPrepRules';
import type { PrepDayHours } from '../utils/prepHours';
import type { ContentTag } from '../constants/contentTags';

export interface LocalizedText {
  he: string;
  en: string;
}

/** One thing to have ready (display only: no checkbox, no counter). */
export interface ManualEquipmentItem {
  /** A single emoji shown beside the text. */
  icon: string;
  text: LocalizedText;
}

export interface ManualEquipmentWidget {
  type: 'equipment';
  items: ManualEquipmentItem[];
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
  | ManualEquipmentWidget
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
  /** Shown under the body as a warning box (e.g. never use a sprayer that held poison). */
  warning?: LocalizedText;
  /** Remotion composition id, e.g. "bd500-stir". Rendered to clips/<id>.mp4 + .jpg. */
  clip: string;
  /**
   * What the voice says, when it should differ from chupchuLine (spelled for the
   * TTS: numbers in words, nikud, phonetic names). Absent → chupchuLine is spoken.
   * Build-time only: the API does not send it.
   */
  voiceText?: Partial<Record<'he' | 'en', string>>;
  /** Storage paths in the "manuals" bucket, written by manual-studio's voice-local/finalize.py. */
  voice?: Partial<Record<'he' | 'en', string>>;
  widget?: ManualWidget;
}

export interface Manual {
  slug: string;
  version: number;
  /** Draft: visible only to ADMIN_EMAIL until quantities and practices are verified. */
  needsReview: boolean;
  category: string;
  /** Content tags (constants/contentTags.ts), for related content and search. */
  tags: ContentTag[];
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
  tags: ContentTag[];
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

export interface ResolvedManualStep extends Omit<ManualStep, 'voice' | 'voiceText'> {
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

/** GET /api/manuals/:slug/day?date= */
export interface ManualDayResponse {
  prepCode: PrepCode;
  date: string;
  good: boolean;
  /** No cooldown conflict (a not-good day may still be bookable with force). */
  cooldownOk: boolean;
  reasons: LocalizedText[];
  hours: PrepDayHours | null;
}

/** 201 from POST /schedule: saved. */
export interface ManualScheduleSaved {
  saved: true;
  task: { id: string; date: string; title: string; notes?: string | null };
  /** Set when the gardener insisted on a not-good day (force: true). */
  warning: LocalizedText | null;
}

/** 200 from POST /schedule: allowed by cooldown but not a good day; nothing saved. */
export interface ManualScheduleNotGoodDay {
  saved: false;
  warning: LocalizedText;
  reasons: LocalizedText[];
  suggestedDates: string[];
}

export type ManualScheduleResult = ManualScheduleSaved | ManualScheduleNotGoodDay;

export interface ManualScheduleConflict {
  error: 'prep_cooldown';
  reason: LocalizedText;
  conflict: { prepCode: PrepCode; date: string };
  earliestAllowedDate: string | null;
}

import type { PrepCode } from '../constants/bdPrepRules';
import type { ManualActivityCode } from '../constants/manualActivities';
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
    labels?: {
        clockwise: LocalizedText;
        counterClockwise: LocalizedText;
    };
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
/** Constants for the compost-volume calculator (kept in the manual JSON). */
export interface CompostVolumeParams {
    /** Liters of compost for a 1 cm layer on 1 m² (= 10). */
    litersPerM2PerCm: number;
    /** Layer used when the soil test gave no recommendation. */
    defaultLayerCm: number;
    minLayerCm: number;
    maxLayerCm: number;
    wheelbarrowLiters: number;
    bagLiters: number;
    /** Default bed size shown in the inputs. */
    defaultLengthM: number;
    defaultWidthM: number;
}
export interface ManualCompostCalculatorWidget {
    type: 'calculator';
    kind: 'compost-volume';
    params: CompostVolumeParams;
    note?: LocalizedText;
}
/**
 * "When, where you are?" — next good windows for the manual's activity.
 * BD preps name `prepCode` (cooldown rules + hours apply); other work names
 * `activity` (e.g. SOIL_WORK: moon / day quality only, no cooldown, no hours).
 */
export interface ManualTimingCheckWidget {
    type: 'timingCheck';
    prepCode?: PrepCode;
    activity?: ManualActivityCode;
}
/** The calendar task an addToCalendar widget creates, when it is not a BD prep. */
export interface ManualTaskTemplate {
    title: LocalizedText;
    /** The suggested date is the first good day on or after today + offsetDays. */
    offsetDays: number;
    /** garden_tasks.type */
    type: 'maintenance' | 'custom';
    /** garden_tasks.category (watering, planting, composting, general, …) */
    category: string;
    /** Day check for the suggested date and the live day badge; absent → any day. */
    activityCode?: ManualActivityCode;
    /** Added to the task's notes above the manual link. */
    notes?: LocalizedText;
}
/**
 * Add a task to the garden calendar. A BD prep manual (prepCode) books the
 * next application with the cooldown rules; `task` books any other task.
 */
export interface ManualAddToCalendarWidget {
    type: 'addToCalendar';
    prepCode?: PrepCode;
    task?: ManualTaskTemplate;
}
/** One answer of a soil-test question. */
export interface SoilTestOption {
    id: string;
    label: LocalizedText;
}
export interface SoilTestQuestion {
    id: string;
    prompt: LocalizedText;
    options: SoilTestOption[];
}
/**
 * Advice shown when every listed question has one of the listed answers
 * (e.g. { "squeeze": ["sandy"] }). Rules are data, in the manual JSON.
 */
export interface SoilTestRule {
    id: string;
    when: Record<string, string[]>;
    advice: LocalizedText;
    /** Recommended compost layer (cm); the largest of the matching rules wins. */
    compostCm?: number;
}
export interface ManualSoilTestWidget {
    type: 'soilTest';
    questions: SoilTestQuestion[];
    rules: SoilTestRule[];
    /** Shown when no rule matches (all answers look healthy). */
    noIssues: {
        advice: LocalizedText;
        compostCm?: number;
    };
}
/** A button to another guided manual (hidden when the viewer can't see it). */
export interface ManualLinkWidget {
    type: 'manualLink';
    slug: string;
    label: LocalizedText;
}
/** A button to an article (/articles/<slug>). */
export interface ManualArticleLinkWidget {
    type: 'articleLink';
    slug: string;
    label: LocalizedText;
}
export type ManualWidget = ManualEquipmentWidget | ManualTimerWidget | ManualCalculatorWidget | ManualCompostCalculatorWidget | ManualTimingCheckWidget | ManualAddToCalendarWidget | ManualSoilTestWidget | ManualLinkWidget | ManualArticleLinkWidget;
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
    /** Moon / node conditions fit the activity (descending + no node for 500 and soil work). */
    astroOk: boolean;
    /** The calendar marks this a spaced prep window (prep500Recommended…); for soil work: a root day. */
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
    /** What the windows are for (a BD prep or e.g. SOIL_WORK). */
    activity: ManualActivityCode;
    /** The BD prep, when the activity is one (cooldown + hours); else null. */
    prepCode: PrepCode | null;
    /** The window search starts this many days after today (addToCalendar task templates). */
    offsetDays: number;
    /** for=calendar with a task template: its default date (templateDefaultDate); else null. */
    suggestedDate: string | null;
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
    activity: ManualActivityCode;
    prepCode: PrepCode | null;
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
    task: {
        id: string;
        date: string;
        title: string;
        notes?: string | null;
    };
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
    conflict: {
        prepCode: PrepCode;
        date: string;
    };
    earliestAllowedDate: string | null;
}
//# sourceMappingURL=manual.d.ts.map
import type { PrepCode } from '../constants/bdPrepRules';
import type { CropActivityCode, ManualActivityCode } from '../constants/manualActivities';
import type { AfternoonWindowRule, DayHours, DayHoursRule, PrepDayHours, SunriseWindowRule, TimeRange } from '../utils/prepHours';
import type { ContentTag } from '../constants/contentTags';
import type { DayType } from './calendar';
import type { Season } from '../utils/season';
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
    /** Heading (default: "Stirring timer"). */
    label?: LocalizedText;
    /** Shown when the time is up (default: the BD 500 stirring message). */
    doneText?: LocalizedText;
    /**
     * Keep the start time (manual state + localStorage), so the countdown
     * survives leaving the step or closing the page (e.g. a 2-hour steep).
     */
    persistent?: boolean;
    /** An optional button while the timer runs: one calendar task on the day it ends. */
    reminder?: ManualTimerReminder;
}
/** The calendar task for the moment a timer ends (the compost tea is ready). */
export interface ManualTimerReminder {
    /** The button's text. */
    button: LocalizedText;
    title: LocalizedText;
    /** garden_tasks.type */
    type: 'maintenance' | 'custom';
    /** garden_tasks.category */
    category: string;
    /** Added to the task's notes under the ready time, above the manual link. */
    notes?: LocalizedText;
}
/** Constants for the horsetail-tea calculator (kept in the manual JSON). */
export interface HorsetailTeaParams {
    defaultWaterLiters: number;
    /** Grams of dried horsetail for 1 liter of water. */
    gramsPerLiter: number;
    /** Grams are rounded up to this step. */
    roundGramsTo: number;
    /** Where the numbers come from (values to review). */
    notes?: string;
}
/** Liters of water → grams of dried horsetail. */
export interface ManualHorsetailTeaCalculatorWidget {
    type: 'calculator';
    kind: 'horsetail-tea';
    params: HorsetailTeaParams;
    note?: LocalizedText;
}
/** Constants for the compost-tea calculator (kept in the manual JSON). */
export interface CompostTeaParams {
    defaultWaterLiters: number;
    /** Liters of water for 1 liter of compost (10 = 1:10 by volume). */
    waterLitersPerLiterCompost: number;
    /** Liters of water for 1 tablespoon of molasses. */
    waterLitersPerTbspMolasses: number;
    /** Compost is rounded up to this step (liters). */
    roundCompostTo: number;
    /** Molasses is rounded down to this step (tablespoons). */
    roundTbspTo: number;
    /** Where the numbers come from (values to review). */
    notes?: string;
}
/** Water → compost for the mesh bag + molasses. */
export interface ManualCompostTeaCalculatorWidget {
    type: 'calculator';
    kind: 'compost-tea';
    params: CompostTeaParams;
    note?: LocalizedText;
}
/** Constants for a prep dose calculator — kept in the manual JSON so they can be corrected without a code change. */
export interface PrepDoseParams {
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
    /** Where the numbers come from (values to review). */
    notes?: string;
}
/** A published dose recommendation the app's rate was checked against. */
export interface ManualDoseSource {
    name: string;
    rate: LocalizedText;
}
/** BD 500 and BD 501 dose constants: names of the shared shape. */
export type Bd500DoseParams = PrepDoseParams;
export type Bd501DoseParams = PrepDoseParams;
/** The preps with a dose calculator (utils/prepDose.ts). */
export type PrepDoseKind = 'bd500-dose' | 'bd501-dose' | 'cpp-dose';
export interface ManualCalculatorWidget {
    type: 'calculator';
    kind: PrepDoseKind;
    params: PrepDoseParams;
    note?: LocalizedText;
    /** An extra line shown only when the minimum batch applies. */
    minimumBatchNote?: LocalizedText;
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
/** Grams of seed mix per m², by season option id (kept in the manual JSON). */
export interface SeedRateParams {
    defaultAreaM2: number;
    gramsPerM2: Record<string, number>;
    /** Where the numbers come from (values to review). */
    notes?: string;
}
/** Area → grams of the chosen season's seed mix (see seasonPicker). */
export interface ManualSeedRateCalculatorWidget {
    type: 'calculator';
    kind: 'seed-rate';
    params: SeedRateParams;
    note?: LocalizedText;
}
/** Constants for the plant-ferment calculator (kept in the manual JSON). */
export interface PlantFermentParams {
    defaultPlantsKg: number;
    /** Liters of water for 1 kg of fresh plants. */
    litersPerKg: number;
    /** Water is rounded to this step (liters). */
    roundLitersTo: number;
    /** Where the numbers come from (values to review). */
    notes?: string;
}
/** Kilograms of fresh plants → liters of water to ferment them in. */
export interface ManualPlantFermentCalculatorWidget {
    type: 'calculator';
    kind: 'plant-ferment';
    params: PlantFermentParams;
    note?: LocalizedText;
}
/** One way of diluting: concentrateParts of concentrate to waterParts of water. */
export interface DilutionOption {
    id: string;
    label: LocalizedText;
    concentrateParts: number;
    waterParts: number;
}
/** Constants for the dilution calculator (kept in the manual JSON). */
export interface DilutionParams {
    /** The first option is the default. */
    options: DilutionOption[];
    /** Finished volume shown in the input (L). */
    defaultVolumeL: number;
    /** The concentrate is rounded down to this step (L). */
    roundConcentrateTo: number;
    /** Where the numbers come from (values to review). */
    notes?: string;
}
/** A ratio and a finished volume → liters of concentrate and of water. */
export interface ManualDilutionCalculatorWidget {
    type: 'calculator';
    kind: 'dilution';
    params: DilutionParams;
    /** What is being diluted, as it reads after "liters of". */
    concentrateName: LocalizedText;
    note?: LocalizedText;
}
/** One expected ready range of a ferment (days after the start). */
export interface FermentRange {
    id: string;
    label: LocalizedText;
    /** The garden seasons (utils/season.ts) that use this range. */
    seasons: Season[];
    minDays: number;
    maxDays: number;
    /** The "is it ready?" check is booked this many days after the start. */
    checkAfterDays: number;
}
/** The "is it ready?" calendar task (the range's checkAfterDays after the start). */
export interface ManualFermentCheck {
    /** The button's text. */
    button: LocalizedText;
    title: LocalizedText;
    /** garden_tasks.type */
    type: 'maintenance' | 'custom';
    /** garden_tasks.category */
    category: string;
    /** In the task's notes, above the manual link. */
    notes?: LocalizedText;
}
/** Start fermenting → "day N", the expected ready range and a daily line. */
export interface ManualFermentTrackerWidget {
    type: 'fermentTracker';
    /** The season's range is shown; no garden location → all of them. */
    ranges: FermentRange[];
    startButton: LocalizedText;
    /** Shown every day while fermenting ("stir it today"). */
    dailyLine: LocalizedText;
    /** Shown once the ready range starts, and after it ends. */
    readyText: LocalizedText;
    pastText: LocalizedText;
    check: ManualFermentCheck;
    /** Where the numbers come from (values to review). */
    notes?: string;
}
/** One season's seed mix. */
export interface SeasonOption {
    id: string;
    label: LocalizedText;
    /** The months (1–12) in which this option is the default, in the northern hemisphere; mirrored by six months in the south. */
    defaultInMonths: number[];
    mix: LocalizedText[];
    /** Typical days from sowing to the start of flowering. */
    daysToFlowering: {
        min: number;
        max: number;
    };
}
/** Choose the season's mix; the choice is kept for later steps (calculator, calendar). */
export interface ManualSeasonPickerWidget {
    type: 'seasonPicker';
    options: SeasonOption[];
    /** Where the numbers come from (values to review). */
    notes?: string;
}
export interface ManualCompostCalculatorWidget {
    type: 'calculator';
    kind: 'compost-volume';
    params: CompostVolumeParams;
    note?: LocalizedText;
}
/**
 * Green and brown material for a compost pile (kept in the manual JSON). A ratio
 * is the number of brown parts per 1 part green, by volume.
 */
export interface CompostRatioParams {
    defaultLengthM: number;
    defaultWidthM: number;
    defaultHeightM: number;
    /** A pile with a shorter side or a lower height than these does not heat up well. */
    minLengthM: number;
    minWidthM: number;
    minHeightM: number;
    minRatio: number;
    maxRatio: number;
    defaultRatio: number;
    ratioStep: number;
    litersPerM3: number;
    wheelbarrowLiters: number;
    /** Where the numbers come from (values to review). */
    notes?: string;
}
export interface ManualCompostRatioCalculatorWidget {
    type: 'calculator';
    kind: 'compost-ratio';
    params: CompostRatioParams;
    note?: LocalizedText;
    /** Shown when the pile is below the minimum size. */
    smallPileNote: LocalizedText;
}
/** One prep's place in the top-view diagram of the pile. */
export interface PrepPlacementItem {
    /** "502" … "507" */
    code: string;
    name: LocalizedText;
    /** Position in the diagram, percent of its width / height. */
    x: number;
    y: number;
    /** 'hole': alone in its own hole; 'spray': stirred in water, a hole and the whole pile (507). */
    method: 'hole' | 'spray';
}
/** A top view of the pile with each prep's position; tap one for its name. */
export interface ManualPrepPlacementWidget {
    type: 'prepPlacement';
    items: PrepPlacementItem[];
    /** The line under a tapped prep, by method. */
    methodNotes: Record<PrepPlacementItem['method'], LocalizedText>;
    /** Where the numbers come from (values to review). */
    notes?: string;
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
    /** The recommended afternoon hours for work that is not a prep (TRANSPLANT). */
    hours?: ManualWorkHours;
    /** SOWING with a fixed day type (green manure: leaf): no crop to choose. */
    element?: DayType;
    /**
     * Hours only, with no day rule (horsetail tea): a morning window from sunrise.
     * Used without prepCode / activity.
     */
    sunriseHours?: SunriseWindowRule & {
        notes?: string;
    };
}
/** Afternoon hours for garden work, kept in the manual JSON. */
export interface ManualWorkHours extends AfternoonWindowRule {
    /** Where the numbers come from (values to review). */
    notes?: string;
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
    /**
     * Crop tasks (addToCalendar with cropActivity): add the chosen crop's longest
     * germination time to offsetDays. "{crop}" in the title / notes is its name.
     */
    offsetFromCrop?: 'germinationMaxDays';
    /** Season tasks (seasonPicker): add the chosen season's minimum days to flowering to offsetDays. */
    offsetFromSeason?: 'daysToFloweringMin';
    /**
     * An any-day task suggested offsetDays after the saved start of the manual's
     * ferment (fermentTracker); not started → after today.
     */
    fromFermentStart?: boolean;
    /** Plan / crop tasks: which hours line goes in the notes (treatmentPlan or timingCheck hours). */
    slot?: 'morning' | 'afternoon';
}
/**
 * Add a task to the garden calendar. A BD prep manual (prepCode) books the
 * next application with the cooldown rules; `task` books any other task.
 */
export interface ManualAddToCalendarWidget {
    type: 'addToCalendar';
    prepCode?: PrepCode;
    task?: ManualTaskTemplate;
    /**
     * Several tasks booked together from one start date: each lands on
     * start + offsetDays, with no day check (see ManualTreatmentPlanWidget).
     */
    tasks?: ManualTaskTemplate[];
    /**
     * Crop-dependent tasks: the gardener's chosen crop (cropPicker) fills `tasks`,
     * and the start date is day-checked for this activity and that crop.
     */
    cropActivity?: CropActivityCode;
    /**
     * With cropActivity: a fixed day type instead of a chosen crop (green manure:
     * leaf). The start date is day-checked for it; a seasonPicker may set offsets.
     */
    element?: DayType;
}
/**
 * Choose a crop from data/crops.json. 'pick' (default): searchable list, the
 * crop's facts and its next good sowing windows; the choice is kept for later
 * steps. 'summary': depth and spacing of the chosen crop, or a prompt to choose
 * one. 'transplant': the same search, with the facts for planting a seedling
 * (spacing, day type, how it is usually grown); the days come from timingCheck.
 */
export interface ManualCropPickerWidget {
    type: 'cropPicker';
    mode?: 'pick' | 'summary' | 'transplant';
}
/** Spraying hours: early morning, and a late-afternoon window before sunset. */
export interface ManualSprayHours extends DayHoursRule {
    /** Don't spray above this temperature (°C); shown as a hint. */
    maxTempC: number;
    /** Where the numbers come from. */
    notes?: string;
}
/**
 * A treatment schedule from a start date (default today): the list is shown
 * first, then one button books every task (addToCalendar with `tasks`).
 */
export interface ManualTreatmentPlanWidget {
    type: 'treatmentPlan';
    /** offsetDays: days after the start date (0 = the start date). */
    tasks: ManualTaskTemplate[];
    /** Shown under the list (e.g. "spray again after rain"). */
    note?: LocalizedText;
    hours?: ManualSprayHours;
}
/** How strong the base is: cloves per liter, or whole heads per liter. */
export interface PestRecipeStrength {
    id: string;
    label: LocalizedText;
    clovesPerLiter?: number;
    headsPerLiter?: number;
}
export interface PestRecipeAdditive {
    id: string;
    label: LocalizedText;
    /** Level teaspoons per liter of water. */
    tspPerLiter: number;
    /** Hard cap (teaspoons per liter), whatever tspPerLiter says. */
    maxTspPerLiter?: number;
    /** What exactly (e.g. chili or cayenne powder). */
    form?: LocalizedText;
    /** A countable alternative per liter (e.g. 1–2 crushed hot peppers). */
    alternative?: {
        perLiterMin: number;
        perLiterMax: number;
        label: LocalizedText;
    };
    /** Always added together with these additives (baking soda → oil). */
    requires?: string[];
    /** Doesn't mix with water (oil, neem): shows the shake / pure-soap note. */
    mixesPoorly?: boolean;
    /** The caution for this add-in (the article's table). */
    warning: LocalizedText;
}
export interface PestRecipeProblem {
    id: string;
    label: LocalizedText;
    /** Additives this problem needs. */
    additives: string[];
    /** Additives the gardener may add for this problem. */
    optional?: string[];
}
export interface PestRecipeParams {
    batch: {
        defaultLiters: number;
        minLiters: number;
        maxLiters: number;
        stepLiters: number;
    };
    strengths: PestRecipeStrength[];
    defaultStrength: string;
    units: {
        /** Milliliters in a level teaspoon. */
        tspMl: number;
        tspPerTbsp: number;
        /** Spoon amounts are rounded to this many teaspoons (and never below it). */
        roundTspTo: number;
        /** Whole heads are rounded up to this step. */
        roundHeadsTo: number;
    };
    additives: PestRecipeAdditive[];
    problems: PestRecipeProblem[];
    /** Shown when an additive that doesn't mix with water is in the recipe. */
    mixNote: LocalizedText;
    /** Shown once, small: why there is no dish soap. */
    dishSoapNote: LocalizedText;
    /** Where the numbers come from. */
    sources?: string[];
}
export interface ManualPestRecipeWidget {
    type: 'pestRecipe';
    params: PestRecipeParams;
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
    /** 'all' (default): every listed question must match; 'any': one is enough. */
    match?: 'all' | 'any';
    advice: LocalizedText;
    /** Recommended compost layer (cm); the largest of the matching rules wins. */
    compostCm?: number;
}
/** Single-choice questions → advice from rules (soil test, compost check). */
export interface ManualQuestionnaire {
    questions: SoilTestQuestion[];
    rules: SoilTestRule[];
    /** Shown when no rule matches (all answers look healthy). */
    noIssues: {
        advice: LocalizedText;
        compostCm?: number;
    };
}
export interface ManualSoilTestWidget extends ManualQuestionnaire {
    type: 'soilTest';
}
/** How is the compost pile doing: temperature, smell, moisture. */
export interface ManualCompostDiagnoseWidget extends ManualQuestionnaire {
    type: 'compostDiagnose';
    /** Shown under the advice. */
    note?: LocalizedText;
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
export type ManualWidget = ManualEquipmentWidget | ManualTimerWidget | ManualCalculatorWidget | ManualCompostCalculatorWidget | ManualCompostRatioCalculatorWidget | ManualSeedRateCalculatorWidget | ManualCompostTeaCalculatorWidget | ManualHorsetailTeaCalculatorWidget | ManualPlantFermentCalculatorWidget | ManualDilutionCalculatorWidget | ManualFermentTrackerWidget | ManualSeasonPickerWidget | ManualPrepPlacementWidget | ManualCompostDiagnoseWidget | ManualTimingCheckWidget | ManualAddToCalendarWidget | ManualSoilTestWidget | ManualLinkWidget | ManualArticleLinkWidget | ManualPestRecipeWidget | ManualTreatmentPlanWidget | ManualCropPickerWidget;
export interface ManualStep {
    id: string;
    title: LocalizedText;
    /** What Chupchu says on this step (≈20 words max). */
    chupchuLine: LocalizedText;
    /** Optional extra detail under the line. */
    body?: LocalizedText;
    /** Shown under the body as a warning box (e.g. never use a sprayer that held poison). */
    warning?: LocalizedText;
    /** More warning boxes under it, one each (e.g. food safety before harvest). */
    extraWarnings?: LocalizedText[];
    /** Remotion composition id, e.g. "bd500-stir". Rendered to clips/<id>.mp4 + .jpg. */
    clip: string;
    /**
     * What the voice says, when it should differ from chupchuLine (spelled for the
     * TTS: numbers in words, nikud, phonetic names). Absent → chupchuLine is spoken.
     * Build-time only: the API does not send it. (Voice playback is off for now.)
     */
    voiceText?: Partial<Record<'he' | 'en', string>>;
    /** Storage paths in the "manuals" bucket, written by manual-studio's voice-local/finalize.py. Unused for now. */
    voice?: Partial<Record<'he' | 'en', string>>;
    /** The nature sound layer under this step (base names from data/manuals/sounds.json). */
    sound?: ManualStepSound;
    widget?: ManualWidget;
    /** More widgets, shown after `widget` (e.g. a recipe and an article link). */
    widgets?: ManualWidget[];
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
    /** The soft music bed under the whole manual. */
    ambience?: ManualAmbience;
    /** Quantities and practices in the text that are waiting for review. */
    review?: {
        notes: string;
        sources: string[];
    };
    steps: ManualStep[];
}
/** Default music bed volume (0..1). */
export declare const AMBIENCE_DEFAULT_VOLUME = 0.35;
/** Default step layer volume (0..1). */
export declare const STEP_SOUND_DEFAULT_VOLUME = 1;
export interface ManualAmbience {
    /** Base name of the music bed, e.g. "music-bed". */
    music: string;
    /** 0..1, default AMBIENCE_DEFAULT_VOLUME. */
    volume?: number;
}
export type ManualOneShot = 'chime';
export interface ManualStepSound {
    /** Base name of the looping nature layer, e.g. "birds-morning". */
    layer?: string;
    /** 0..1, default STEP_SOUND_DEFAULT_VOLUME. */
    volume?: number;
    /** Played once when the step opens. */
    oneShot?: ManualOneShot;
}
/** One processed version of a sound in the manifest. */
export interface SoundVersion {
    /** Storage path in the "manuals" bucket, e.g. "sound/birds-morning-2.mp3". */
    file: string;
    seconds: number;
    /** Short content hash; clients load the file as ?v=<hash>. */
    hash: string;
}
/** data/manuals/sounds.json: base name → its versions (only names with at least one file). */
export type SoundManifest = Record<string, SoundVersion[]>;
/** One entry of packages/shared/data/manuals/index.json. */
export interface ManualIndexEntry {
    slug: string;
    title: LocalizedText;
    category: string;
    tags: ContentTag[];
    stepCount: number;
    estimatedMinutes: number;
    /** Waiting time on top of estimatedMinutes (e.g. "+ steeping"). */
    extraTime?: LocalizedText;
    /** Extra words a task or search should find this manual by; not shown. */
    keywords?: string[];
    order: number;
}
export interface ManualListItem extends ManualIndexEntry {
    summary: LocalizedText;
    needsReview: boolean;
    prepCode: PrepCode | null;
    posterUrl: string | null;
}
/**
 * GET /api/manuals/:slug → step.sound. Base names stay as in the JSON; the URLs
 * list every available version (each with ?v=<hash>). A player picks one at
 * random each time the layer starts (never the same one twice in a row) and
 * loops it gaplessly. Empty layerUrls / no oneShotUrl: nothing to play.
 */
export interface ResolvedStepSound extends ManualStepSound {
    volume: number;
    layerUrls: string[];
    oneShotUrl?: string;
}
/**
 * GET /api/manuals/:slug → ambience. One version is picked at random per manual
 * session and looped under every step. Absent when the manual has no ambience
 * or none of its versions exist yet.
 */
export interface ResolvedAmbience extends ManualAmbience {
    volume: number;
    musicUrls: string[];
}
export interface ResolvedManualStep extends Omit<ManualStep, 'voice' | 'voiceText' | 'sound'> {
    clipUrl: string;
    posterUrl: string;
    /** Voice files when they exist. The web player does not play them for now. */
    voiceUrl: Partial<Record<'he' | 'en', string>>;
    /** Present when the step names a sound (layerUrls may be empty until the file exists). */
    sound?: ResolvedStepSound;
}
/** The full GET /api/manuals/:slug response (web now, mobile later). */
export interface ResolvedManual extends Omit<Manual, 'steps' | 'ambience'> {
    ambience?: ResolvedAmbience;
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
    /** The manual's own afternoon hours (timingCheck.hours) on the first day. */
    afternoon?: TimeRange | null;
    /** The days of the window that are the calendar's pick. */
    recommendedDates: string[];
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
        /** The manual's own afternoon hours today. */
        afternoon?: TimeRange | null;
    };
    windows: ManualTimingWindow[];
    lastApplied: string | null;
}
/** GET /api/manuals/:slug/hours?date= — spraying hours for a treatment plan. */
export interface ManualHoursResponse {
    date: string;
    /** null: no garden location, or no sunrise / sunset that day. */
    hours: DayHours | null;
    maxTempC: number | null;
}
/** GET /api/manuals/:slug/morning — morning hours for a manual with no day rule. */
export interface ManualMorningResponse {
    gardenId: string;
    timezone: string;
    locationName: string | null;
    /** Today and tomorrow; window null: no location, or no sunrise that day. */
    days: Array<{
        date: string;
        window: TimeRange | null;
    }>;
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
    /** The manual's own afternoon hours (timingCheck.hours) on this day. */
    afternoon?: TimeRange | null;
}
/** 201 from POST /schedule: saved. */
export interface ManualScheduleSaved {
    saved: true;
    /** The task, or the first of a plan's tasks. */
    task: {
        id: string;
        date: string;
        title: string;
        notes?: string | null;
    };
    /** A plan (addToCalendar `tasks` / treatmentPlan): every task booked. */
    tasks?: Array<{
        id: string;
        date: string;
        title: string;
        notes?: string | null;
    }>;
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
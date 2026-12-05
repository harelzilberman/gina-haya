import fs from 'fs';
import path from 'path';
import {
  normalizePrepCode,
  CPP_NAMES,
  CPP_APPLY_SLUG,
  prepEventsFromTasks,
  PREP_COUNTED_STATUSES,
  type PrepCountMode,
  addDaysISO,
  type Manual,
  type ManualIndexEntry,
  type ManualListItem,
  type ResolvedManual,
  type PrepEvent,
  type ManualActivityCode,
  type ManualTaskTemplate,
  type ManualTreatmentPlanWidget,
  type ManualWorkHours,
  manualWidgetsOfType,
  resolveAmbience,
  resolveStepSound,
  type SoundManifest,
  type DayType,
  type SeasonOption,
} from '@gina-haya/shared';
import { db } from '../db/client';

// ── Guided manuals: data loading + URL resolution ────────────────────────────
//
// Source of truth: packages/shared/data/manuals/ (index.json + <slug>.json),
// the same single-source pattern as articles.json. Read from disk once per
// process: src/services and dist/services sit at the same depth, so the
// relative path works under tsx and in the Docker build (which copies
// packages/shared whole).

const MANUALS_DIR = path.resolve(__dirname, '../../../shared/data/manuals');

/** Clip file name ("<clipId>.mp4" / ".jpg") → content hash. */
type ClipManifest = Record<string, string>;

let cache: { index: ManualIndexEntry[]; bySlug: Map<string, Manual>; sounds: SoundManifest; clips: ClipManifest } | null = null;

/** data/manuals/sounds.json (written by manual-studio's sound:build); {} when absent. */
function loadSoundManifest(): SoundManifest {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(MANUALS_DIR, 'sounds.json'), 'utf8')) as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as SoundManifest : {};
  } catch {
    return {};
  }
}

/** data/manuals/clips.json (written by manual-studio's upload); {} when absent. */
function loadClipManifest(): ClipManifest {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(MANUALS_DIR, 'clips.json'), 'utf8')) as unknown;
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as ClipManifest : {};
  } catch {
    return {};
  }
}

function load() {
  if (cache) return cache;
  const index = JSON.parse(fs.readFileSync(path.join(MANUALS_DIR, 'index.json'), 'utf8')) as ManualIndexEntry[];
  const bySlug = new Map<string, Manual>();
  for (const entry of index) {
    const file = path.join(MANUALS_DIR, `${entry.slug}.json`);
    try {
      const manual = JSON.parse(fs.readFileSync(file, 'utf8')) as Manual;
      if (manual.steps.length !== entry.stepCount) {
        console.warn(`[manuals] index.json says ${entry.slug} has ${entry.stepCount} steps; the manual has ${manual.steps.length}`);
      }
      bySlug.set(entry.slug, manual);
    } catch (err: any) {
      console.error(`[manuals] cannot load ${file}:`, err?.message);
    }
  }
  cache = {
    index: [...index].sort((a, b) => a.order - b.order).filter(e => bySlug.has(e.slug)),
    bySlug,
    sounds: loadSoundManifest(),
    clips: loadClipManifest(),
  };
  return cache;
}

export function isAdminEmail(email: string | null | undefined): boolean {
  return !!process.env.ADMIN_EMAIL && !!email && email === process.env.ADMIN_EMAIL;
}

/** All manuals in index order (drafts included) — for Chupchu's tool description. */
export function allManualIndexEntries(): Array<ManualIndexEntry & { needsReview: boolean }> {
  const { index, bySlug } = load();
  return index.map(e => ({ ...e, needsReview: bySlug.get(e.slug)!.needsReview }));
}

/** Any manual by slug, drafts included — callers gate needsReview themselves. */
export function findManual(slug: string): Manual | null {
  return load().bySlug.get(slug) ?? null;
}

/** A manual the viewer may see (drafts: admin only), else null. */
export function getManualFor(slug: string, viewerEmail: string | null | undefined): Manual | null {
  const manual = findManual(slug);
  if (!manual) return null;
  if (manual.needsReview && !isAdminEmail(viewerEmail)) return null;
  return manual;
}

// ── What a manual times / books ──────────────────────────────────────────────

/**
 * The activity the timing widget checks: the manual's BD prep, else the
 * timingCheck widget's activity, else the calendar task's. null: nothing to time.
 */
export function timingActivity(manual: Manual): ManualActivityCode | null {
  const check = manualWidgetsOfType(manual, 'timingCheck')[0];
  return manual.prepCode ?? check?.prepCode ?? check?.activity ?? calendarTarget(manual).activity;
}

/** The afternoon hours the manual's timingCheck gives for `activity`, or null. */
export function workHoursRule(manual: Manual, activity: ManualActivityCode): ManualWorkHours | null {
  return manualWidgetsOfType(manual, 'timingCheck').find(w => w.activity === activity)?.hours ?? null;
}

export interface CalendarTarget {
  /** Drives the day check (null: any day is fine). */
  activity: ManualActivityCode | null;
  /** One task booked on the first good day after its offset (bed-prep). */
  template: ManualTaskTemplate | null;
  /** Several tasks from one start date, no day check (garlic-spray's treatmentPlan). */
  plan: Pick<ManualTreatmentPlanWidget, 'tasks' | 'note' | 'hours'> | null;
  /** Tasks for the chosen crop; the start date is day-checked (sowing-calendar, transplanting). */
  cropTasks?: ManualTaskTemplate[];
  /** cropTasks with a fixed day type instead of a chosen crop (green-manure: leaf). */
  element?: DayType;
}

/** The fixed day type of the manual's timingCheck for `activity`, if it has one. */
export function timingElement(manual: Manual, activity: ManualActivityCode | null): DayType | undefined {
  return manualWidgetsOfType(manual, 'timingCheck').find(w => w.activity === activity)?.element;
}

/** The season options of the manual's seasonPicker ([] when it has none). */
export function seasonOptions(manual: Manual): SeasonOption[] {
  return manualWidgetsOfType(manual, 'seasonPicker')[0]?.options ?? [];
}

/**
 * What the manual books: a treatmentPlan (or addToCalendar with `tasks`),
 * an addToCalendar task template or crop tasks, or the manual's BD prep.
 */
export function calendarTarget(manual: Manual): CalendarTarget {
  const plan = manualWidgetsOfType(manual, 'treatmentPlan')[0];
  if (plan) return { activity: null, template: null, plan };
  const w = manualWidgetsOfType(manual, 'addToCalendar')[0];
  if (w?.cropActivity && w.tasks?.length) {
    return { activity: w.cropActivity, template: null, plan: null, cropTasks: w.tasks, ...(w.element ? { element: w.element } : {}) };
  }
  if (w?.tasks?.length) return { activity: null, template: null, plan: { tasks: w.tasks } };
  if (w?.task) return { activity: w.task.activityCode ?? null, template: w.task, plan: null };
  return { activity: w?.prepCode ?? manual.prepCode ?? null, template: null, plan: null };
}

// ── Storage URLs ─────────────────────────────────────────────────────────────
// Public bucket "manuals": clips/<clipId>.mp4 + clips/<clipId>.jpg (poster;
// hashes of re-uploaded clips in data/manuals/clips.json),
// sound/<name>.mp3 (+ -2, -3 … versions; listed in data/manuals/sounds.json),
// voice/<lang>/<slug>/<stepId>-<hash>.mp3 (paths stored in the manual JSON).

function storageBase(): string {
  const override = process.env.MANUALS_STORAGE_URL?.replace(/\/$/, '');
  if (override) return override;
  const supabase = (process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
  return `${supabase}/storage/v1/object/public/manuals`;
}

export function manualAssetUrl(storagePath: string): string {
  return `${storageBase()}/${storagePath.replace(/^\//, '')}`;
}

/** clips/<name>, cache-busted with ?v=<hash> when the manifest knows the file. */
function clipAssetUrl(name: string): string {
  const url = manualAssetUrl(`clips/${name}`);
  const hash = load().clips[name];
  return hash ? `${url}?v=${encodeURIComponent(hash)}` : url;
}

export const clipUrl   = (clipId: string) => clipAssetUrl(`${clipId}.mp4`);
export const posterUrl = (clipId: string) => clipAssetUrl(`${clipId}.jpg`);

export function listManualsFor(viewerEmail: string | null | undefined): ManualListItem[] {
  const { index, bySlug } = load();
  const admin = isAdminEmail(viewerEmail);
  return index
    .filter(e => admin || !bySlug.get(e.slug)!.needsReview)
    .map(e => {
      const m = bySlug.get(e.slug)!;
      return {
        ...e,
        summary: m.summary,
        needsReview: m.needsReview,
        prepCode: m.prepCode ?? null,
        posterUrl: m.steps[0] ? posterUrl(m.steps[0].clip) : null,
      };
    });
}

export function resolveManual(manual: Manual, sounds: SoundManifest = load().sounds): ResolvedManual {
  const { ambience, ...rest } = manual;
  const music = resolveAmbience(ambience, sounds, manualAssetUrl);
  return {
    ...rest,
    ...(music ? { ambience: music } : {}),
    steps: manual.steps.map(({ voice, voiceText: _voiceText, sound, ...step }) => {
      const resolvedSound = resolveStepSound(sound, sounds, manualAssetUrl);
      return {
        ...step,
        clipUrl: clipUrl(step.clip),
        posterUrl: posterUrl(step.clip),
        voiceUrl: {
          ...(voice?.he ? { he: manualAssetUrl(voice.he) } : {}),
          ...(voice?.en ? { en: manualAssetUrl(voice.en) } : {}),
        },
        ...(resolvedSound ? { sound: resolvedSound } : {}),
      };
    }),
  };
}

// ── Prep history (applied + scheduled) for the cooldown rules ────────────────

/** source_action of a garden_tasks row created from a manual. */
export const manualTaskSource = (slug: string) => `manual:${slug}`;

/**
 * Prep history reads biodynamic tasks, and CPP tasks of any type (Chupchu's
 * are "custom"): booked from the cpp manual, or named for it in the title.
 */
const PREP_TASK_FILTER = [
  'type.eq.biodynamic',
  `source_action.eq.manual:${CPP_APPLY_SLUG}`,
  ...CPP_NAMES.map(n => `title.ilike.%${n}%`),
].join(',');

/**
 * A garden's BD prep events: applications logged in garden_timeline
 * (event_type 'bd_prep', the same rows Chupchu's log_bd_prep writes and
 * get_bd_prep_history reads) plus the user's biodynamic prep tasks
 * (garden_tasks has no garden_id, so tasks are per user):
 *   mode 'planning' — done + pending tasks (can a prep be planned on a date?);
 *                     opts.excludeTaskId leaves out the task being edited
 *   mode 'history'  — done tasks only (what was actually applied)
 * Skipped tasks never count.
 */
export async function getPrepHistory(
  /** null: no garden → no timeline events, tasks only. */
  gardenId: string | null,
  userId: string,
  aroundDate: string,
  mode: PrepCountMode,
  opts: { excludeTaskId?: string | null } = {},
): Promise<PrepEvent[]> {
  const from = addDaysISO(aroundDate, -400);
  const to   = addDaysISO(aroundDate, 400);

  const [timeline, tasks] = await Promise.all([
    gardenId
      ? db.from('garden_timeline')
        .select('prep_name, event_date')
        .eq('garden_id', gardenId)
        .eq('event_type', 'bd_prep')
        .is('deleted_at', null)
        .gte('event_date', from)
        .lte('event_date', to)
      : Promise.resolve({ data: [] as Array<{ prep_name: string | null; event_date: string }>, error: null }),
    db.from('garden_tasks')
      .select('id, title, date, type, source_action, status')
      .eq('user_id', userId)
      .or(PREP_TASK_FILTER)
      .in('status', [...PREP_COUNTED_STATUSES[mode]])
      .gte('date', from)
      .lte('date', to),
  ]);
  if (timeline.error) throw timeline.error;
  if (tasks.error) throw tasks.error;

  const events: PrepEvent[] = [];
  for (const row of timeline.data ?? []) {
    const code = normalizePrepCode(row.prep_name);
    if (code && row.event_date) events.push({ prepCode: code, date: String(row.event_date).slice(0, 10), source: 'applied' });
  }
  events.push(...prepEventsFromTasks(tasks.data ?? [], row => {
    const src = String(row.source_action ?? '');
    const fromManual = src.startsWith('manual:') ? load().bySlug.get(src.slice(7))?.prepCode ?? null : null;
    const code = fromManual ?? normalizePrepCode(src) ?? normalizePrepCode(row.title);
    // outside the biodynamic type only CPP tasks count (PREP_TASK_FILTER)
    return row.type === 'biodynamic' || code === 'CPP' ? code : null;
  }, mode, opts));
  return events;
}

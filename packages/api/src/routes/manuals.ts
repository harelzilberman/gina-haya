import { Router, type IRouter, type Request } from 'express';
import {
  localTodayISO,
  addDaysISO,
  MANUAL_ACTIVITY_LABELS,
  prepDayHours,
  describePrepTaskNote,
  afternoonWindow,
  type TimeRange,
  type ManualWorkHours,
  evaluatePrepDay,
  decideManualSchedule,
  templateDefaultDate,
  isPrepCode,
  dayHours,
  treatmentPlanRows,
  activityNeedsCrop,
  findCrop,
  resolveCropTasks,
  resolveSeasonTasks,
  findSeasonOption,
  tasksNeedSeason,
  manualWidgetsOfType,
  hasReminder,
  isValidReminderEnd,
  timerReminderRow,
  fermentCheckRow,
  morningOnlyWindow,
  type ManualMorningResponse,
  isValidFermentStart,
  type Crop,
  type DayType,
  type ManualHoursResponse,
  type ManualActivityCode,
  type PrepDayHours,
  type LocalizedText,
  type ManualDayResponse,
  type ManualScheduleConflict,
  type ManualScheduleNotGoodDay,
  type ManualScheduleSaved,
  type ManualTimingDay,
  type ManualTimingResponse,
  type ManualTimingWindow,
  type PrepCode,
} from '@gina-haya/shared';
import { db } from '../db/client';
import { verifyToken, optionalAuth } from '../middleware/auth';
import { getVariantDays, datesBetween } from '../db/queries/calendar';
import { getGardenZone, calendarLocationOf } from '../utils/zone';
import { resolveGardenId } from '../utils/garden';
import { CROPS } from '../services/crops';
import { gardenSunCoords } from '../utils/sunCoords';
import {
  listManualsFor,
  getManualFor,
  resolveManual,
  getPrepHistory,
  manualTaskSource,
  timingActivity,
  calendarTarget,
  workHoursRule,
  timingElement,
  seasonOptions,
} from '../services/manuals';

// ── Guided manuals ───────────────────────────────────────────────────────────
// Free for every tier: no subscription gating. Auth only where a garden is
// involved (timing / day → location, schedule → garden_tasks). Which days are
// good is decided in one place: evaluatePrepDay / decideManualSchedule
// (shared/src/utils/prepDayCheck.ts), for a BD prep (cooldown + hours) or
// another activity such as SOIL_WORK (day quality only). Drafts
// (needsReview: true) are served to ADMIN_EMAIL only.
//
// The activity: /timing → the timingCheck widget's (timingActivity);
// /timing?for=calendar, /day and /schedule → the addToCalendar widget's
// (calendarTarget: a BD prep, a task template with offsetDays, or crop tasks).
// SOWING and TRANSPLANT also need ?crop= / body.crop (an id from data/crops.json):
// the crop's element decides which days are good (SOWING) or recommended
// (TRANSPLANT, which also returns the manual's afternoon hours). A manual may fix
// the day type itself (green-manure: element "leaf"): then no crop is needed, and
// /schedule takes body.season (a seasonPicker option id).

export const manualsRouter: IRouter = Router();

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIMING_HORIZON_DAYS = 60;
const MAX_WINDOWS = 3;
/** Suggestions for a not-good date are searched this many days either side of it. */
const SUGGEST_RANGE_DAYS = 21;

function isIsoDate(v: unknown): v is string {
  return typeof v === 'string' && ISO_DATE.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
}

// GET /api/manuals — index (drafts only for the admin)
manualsRouter.get('/', optionalAuth, (req, res) => {
  res.json(listManualsFor(req.user?.email));
});

// GET /api/manuals/:slug — full manual with public clip / poster / voice URLs
manualsRouter.get('/:slug', optionalAuth, (req, res) => {
  const manual = getManualFor(req.params.slug, req.user?.email);
  if (!manual) return res.status(404).json({ error: 'manual_not_found' });
  res.json(resolveManual(manual));
});

interface GardenRow {
  id: string;
  timezone: string | null;
  latitude: number | null;
  longitude: number | null;
  location_region: string | null;
  location_name: string | null;
}

/**
 * The crop a SOWING / TRANSPLANT check is for: null when the activity needs none
 * (or the manual fixes the day type itself); an error code when missing / unknown.
 */
function cropFor(activity: ManualActivityCode | null, requested: unknown, fixed?: DayType): { crop: Crop | null } | { error: string } {
  if (!activityNeedsCrop(activity) || fixed) return { crop: null };
  if (typeof requested !== 'string' || !requested) return { error: 'crop_required' };
  const crop = findCrop(CROPS, requested);
  return crop ? { crop } : { error: 'unknown_crop' };
}

/** The caller's garden: ?gardenId / body.gardenId (owner-checked), else the default resolution chain. */
async function loadGarden(req: Request, requested: unknown): Promise<{ garden: GardenRow } | { status: number; error: string }> {
  const userId = req.user!.id;
  const { gardenId, reason } = await resolveGardenId(userId, typeof requested === 'string' && requested ? requested : null);
  if (!gardenId) {
    if (reason === 'db-error') return { status: 500, error: 'internal_error' };
    return { status: 400, error: reason === 'no-gardens' ? 'no_gardens' : 'garden_required' };
  }
  const { data, error } = await db
    .from('gardens')
    .select('id, timezone, latitude, longitude, location_region, location_name')
    .eq('id', gardenId)
    .eq('user_id', userId)
    .maybeSingle();
  if (error) return { status: 500, error: 'internal_error' };
  if (!data) return { status: 404, error: 'garden_not_found' };
  return { garden: data as GardenRow };
}

function hoursFor(activity: ManualActivityCode, date: string, coords: { lat: number; lon: number } | null, timezone: string): PrepDayHours | null {
  return coords && isPrepCode(activity) ? prepDayHours(activity, date, coords.lat, coords.lon, timezone) : null;
}

function afternoonOn(rule: ManualWorkHours | null, date: string, coords: { lat: number; lon: number } | null, timezone: string): TimeRange | null {
  return rule && coords ? afternoonWindow(rule, date, coords.lat, coords.lon, timezone) : null;
}

function groupWindows(
  days: ManualTimingDay[],
  hoursOn: (date: string) => PrepDayHours | null,
  afternoonFor: (date: string) => TimeRange | null,
): ManualTimingWindow[] {
  const out: ManualTimingWindow[] = [];
  let cur: ManualTimingWindow | null = null;
  let prevDate: string | null = null;
  for (const d of days) {
    const ok = d.astroOk && d.cooldownOk;
    const continues = ok && cur && prevDate && addDaysISO(prevDate, 1) === d.date;
    if (ok && continues && cur) {
      cur.end = d.date;
      cur.days += 1;
      cur.calendarRecommended ||= d.calendarRecommended;
      if (d.calendarRecommended) cur.recommendedDates.push(d.date);
    } else if (ok) {
      if (out.length >= MAX_WINDOWS) break;
      cur = {
        start: d.date, end: d.date, days: 1, calendarRecommended: d.calendarRecommended, hours: hoursOn(d.date),
        afternoon: afternoonFor(d.date),
        recommendedDates: d.calendarRecommended ? [d.date] : [],
      };
      out.push(cur);
    } else {
      cur = null;
    }
    prevDate = d.date;
  }
  return out;
}

// GET /api/manuals/:slug/timing?gardenId=&for=calendar — next good windows + is today good, and why.
// for=calendar: the addToCalendar activity, windows from today + the template's offsetDays.
manualsRouter.get('/:slug/timing', verifyToken, async (req, res) => {
  const manual = getManualFor(req.params.slug, req.user!.email);
  if (!manual) return res.status(404).json({ error: 'manual_not_found' });
  const forCalendar = req.query.for === 'calendar';
  const target = calendarTarget(manual);
  const prep = forCalendar ? target.activity : timingActivity(manual);
  if (!prep) return res.status(400).json({ error: 'manual_has_no_timing' });
  const offsetDays = forCalendar && target.template ? Math.max(0, Math.round(target.template.offsetDays)) : 0;
  const fixed = forCalendar ? target.element : timingElement(manual, prep);
  const picked = cropFor(prep, req.query.crop, fixed);
  if ('error' in picked) return res.status(400).json({ error: picked.error });
  const ctx = { element: fixed ?? picked.crop?.element };
  // What the suggested date is for: a task template, or the first of a crop's (or fixed day type's) tasks
  const dated = !forCalendar ? null : target.template ?? (ctx.element ? { offsetDays: 0, activityCode: prep } : null);

  try {
    const g = await loadGarden(req, req.query.gardenId);
    if ('error' in g) return res.status(g.status).json({ error: g.error });
    const zone = getGardenZone(g.garden);
    const today = localTodayISO(zone.timezone);
    const from = addDaysISO(today, offsetDays);

    const [days, history, [todayDay]] = await Promise.all([
      getVariantDays(datesBetween(from, addDaysISO(from, TIMING_HORIZON_DAYS - 1)), calendarLocationOf(zone)),
      isPrepCode(prep) ? getPrepHistory(g.garden.id, req.user!.id, today, 'planning') : Promise.resolve([]),
      offsetDays > 0 ? getVariantDays([today], calendarLocationOf(zone)) : Promise.resolve([undefined]),
    ]);

    const timingDays: ManualTimingDay[] = days.map(day => {
      const v = evaluatePrepDay(prep, day.date, day, history, 'date', ctx);
      return { date: day.date, astroOk: v.astroOk, calendarRecommended: v.calendarRecommended, cooldownOk: v.cooldownOk };
    });

    const todayVerdict = evaluatePrepDay(prep, today, todayDay ?? days.find(d => d.date === today), history, 'today', ctx);
    // "Last application" is HISTORY: only what was actually applied (logged events + done tasks;
    // pending tasks come in as 'scheduled' and are left out here).
    const applied = history.filter(e => e.prepCode === prep && e.source === 'applied' && e.date <= today).map(e => e.date).sort();
    const coords = gardenSunCoords(g.garden, zone.timezone);
    const hoursOn = (date: string) => hoursFor(prep, date, coords, zone.timezone);
    const rule = workHoursRule(manual, prep);
    const afternoonFor = (date: string) => afternoonOn(rule, date, coords, zone.timezone);

    const body: ManualTimingResponse = {
      activity: prep,
      prepCode: isPrepCode(prep) ? prep : null,
      offsetDays,
      suggestedDate: dated ? templateDefaultDate(dated, today, days, history, ctx) : null,
      gardenId: g.garden.id,
      timezone: zone.timezone,
      hemisphere: zone.latitude != null && zone.latitude < 0 ? 'south' : 'north',
      locationName: g.garden.location_name ?? null,
      today: {
        date: today,
        good: todayVerdict.good,
        reasons: todayVerdict.reasons,
        hours: hoursOn(today),
        afternoon: afternoonFor(today),
      },
      windows: groupWindows(timingDays, hoursOn, afternoonFor),
      lastApplied: applied.length ? applied[applied.length - 1] : null,
    };
    res.json(body);
  } catch (err: any) {
    console.error('[GET /api/manuals/:slug/timing]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

// GET /api/manuals/:slug/day?date=YYYY-MM-DD&gardenId= — is that date good, why, and the hours
manualsRouter.get('/:slug/day', verifyToken, async (req, res) => {
  const manual = getManualFor(req.params.slug, req.user!.email);
  if (!manual) return res.status(404).json({ error: 'manual_not_found' });
  const { activity: prep, element: fixed } = calendarTarget(manual);
  if (!prep) return res.status(400).json({ error: 'manual_has_no_timing' });
  if (!isIsoDate(req.query.date)) {
    return res.status(400).json({ error: 'invalid_date', message: 'date must be YYYY-MM-DD' });
  }
  const date = req.query.date;
  const picked = cropFor(prep, req.query.crop, fixed);
  if ('error' in picked) return res.status(400).json({ error: picked.error });

  try {
    const g = await loadGarden(req, req.query.gardenId);
    if ('error' in g) return res.status(g.status).json({ error: g.error });
    const zone = getGardenZone(g.garden);
    const today = localTodayISO(zone.timezone);

    const [[day], history] = await Promise.all([
      getVariantDays([date], calendarLocationOf(zone)),
      isPrepCode(prep) ? getPrepHistory(g.garden.id, req.user!.id, date, 'planning') : Promise.resolve([]),
    ]);
    const v = evaluatePrepDay(prep, date, day, history, date === today ? 'today' : 'date', { element: fixed ?? picked.crop?.element });
    const coords = gardenSunCoords(g.garden, zone.timezone);
    const body: ManualDayResponse = {
      activity: prep,
      prepCode: isPrepCode(prep) ? prep : null,
      date,
      good: v.good,
      cooldownOk: v.cooldownOk,
      reasons: v.reasons,
      hours: hoursFor(prep, date, coords, zone.timezone),
      afternoon: afternoonOn(workHoursRule(manual, prep), date, coords, zone.timezone),
    };
    res.json(body);
  } catch (err: any) {
    console.error('[GET /api/manuals/:slug/day]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

// GET /api/manuals/:slug/hours?date=YYYY-MM-DD&gardenId= — spraying hours of a treatment plan's day
// (morning + late afternoon from the plan's hours rule, at the garden's location)
manualsRouter.get('/:slug/hours', verifyToken, async (req, res) => {
  const manual = getManualFor(req.params.slug, req.user!.email);
  if (!manual) return res.status(404).json({ error: 'manual_not_found' });
  const rule = calendarTarget(manual).plan?.hours;
  if (!rule) return res.status(400).json({ error: 'manual_has_no_hours' });
  if (!isIsoDate(req.query.date)) {
    return res.status(400).json({ error: 'invalid_date', message: 'date must be YYYY-MM-DD' });
  }
  const date = req.query.date;
  try {
    const g = await loadGarden(req, req.query.gardenId);
    if ('error' in g) return res.status(g.status).json({ error: g.error });
    const zone = getGardenZone(g.garden);
    const coords = gardenSunCoords(g.garden, zone.timezone);
    const body: ManualHoursResponse = {
      date,
      hours: coords ? dayHours(rule, date, coords.lat, coords.lon, zone.timezone) : null,
      maxTempC: rule.maxTempC,
    };
    res.json(body);
  } catch (err: any) {
    console.error('[GET /api/manuals/:slug/hours]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

// GET /api/manuals/:slug/morning?gardenId= — today's and tomorrow's morning window
// for a timingCheck with hours and no day rule (horsetail-tea: morningHoursOf).
manualsRouter.get('/:slug/morning', verifyToken, async (req, res) => {
  const manual = getManualFor(req.params.slug, req.user!.email);
  if (!manual) return res.status(404).json({ error: 'manual_not_found' });
  const prep = manualWidgetsOfType(manual, 'timingCheck').find(w => w.morningHoursOf)?.morningHoursOf;
  if (!prep) return res.status(400).json({ error: 'manual_has_no_hours' });
  try {
    const g = await loadGarden(req, req.query.gardenId);
    if ('error' in g) return res.status(g.status).json({ error: g.error });
    const zone = getGardenZone(g.garden);
    const today = localTodayISO(zone.timezone);
    const coords = gardenSunCoords(g.garden, zone.timezone);
    const body: ManualMorningResponse = {
      gardenId: g.garden.id,
      timezone: zone.timezone,
      locationName: g.garden.location_name ?? null,
      days: [today, addDaysISO(today, 1)].map(date => ({
        date,
        window: coords ? morningOnlyWindow(prep, date, coords.lat, coords.lon, zone.timezone) : null,
      })),
    };
    res.json(body);
  } catch (err: any) {
    console.error('[GET /api/manuals/:slug/morning]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

// POST /api/manuals/:slug/reminder { gardenId?, endsAt, lang? }
// One task on the day a running timer ends (compost-tea: the tea is ready), with
// the time of day in its notes. endsAt is an ISO instant within the timer's length
// from now. No day check: the tea is ready when it is ready.
manualsRouter.post('/:slug/reminder', verifyToken, async (req, res) => {
  const manual = getManualFor(req.params.slug, req.user!.email);
  if (!manual) return res.status(404).json({ error: 'manual_not_found' });
  const timer = manualWidgetsOfType(manual, 'timer').find(hasReminder);
  if (!timer) return res.status(400).json({ error: 'manual_has_no_reminder' });
  const lang: 'he' | 'en' = req.body?.lang === 'en' ? 'en' : 'he';
  const endsAt = typeof req.body?.endsAt === 'string' ? Date.parse(req.body.endsAt) : NaN;
  if (!isValidReminderEnd(endsAt, Date.now(), timer.durationSec)) {
    return res.status(400).json({ error: 'invalid_ends_at' });
  }

  try {
    const g = await loadGarden(req, req.body?.gardenId);
    if ('error' in g) return res.status(g.status).json({ error: g.error });
    const zone = getGardenZone(g.garden);
    const row = timerReminderRow(timer.reminder, new Date(endsAt), zone.timezone, lang, `/manuals/${manual.slug}`);
    const { data: task, error } = await db
      .from('garden_tasks')
      .insert({
        user_id:       req.user!.id,
        status:        'pending',
        priority:      'medium',
        source_action: manualTaskSource(manual.slug),
        ...row,
      })
      .select()
      .single();
    if (error) {
      console.error('[POST /api/manuals/:slug/reminder] insert failed:', error.message, error.code);
      return res.status(500).json({ error: 'internal_error' });
    }
    const body: ManualScheduleSaved = { saved: true, task, warning: null };
    res.status(201).json(body);
  } catch (err: any) {
    console.error('[POST /api/manuals/:slug/reminder]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

// POST /api/manuals/:slug/ferment-check { gardenId?, startDate, lang? }
// One task on the first day of the ready range of a ferment started on startDate
// (nettle-ferment): the range follows the garden's season (fermentCheckRow). No
// day check: the brew is ready when it is ready.
manualsRouter.post('/:slug/ferment-check', verifyToken, async (req, res) => {
  const manual = getManualFor(req.params.slug, req.user!.email);
  if (!manual) return res.status(404).json({ error: 'manual_not_found' });
  const tracker = manualWidgetsOfType(manual, 'fermentTracker')[0];
  if (!tracker) return res.status(400).json({ error: 'manual_has_no_ferment' });
  const lang: 'he' | 'en' = req.body?.lang === 'en' ? 'en' : 'he';

  try {
    const g = await loadGarden(req, req.body?.gardenId);
    if ('error' in g) return res.status(g.status).json({ error: g.error });
    const zone = getGardenZone(g.garden);
    const startDate: unknown = req.body?.startDate;
    if (!isValidFermentStart(startDate, localTodayISO(zone.timezone))) {
      return res.status(400).json({ error: 'invalid_start_date' });
    }
    const row = fermentCheckRow(tracker, startDate, { latitude: zone.latitude, timezone: zone.timezone }, lang, `/manuals/${manual.slug}`);
    const { data: task, error } = await db
      .from('garden_tasks')
      .insert({
        user_id:       req.user!.id,
        status:        'pending',
        priority:      'medium',
        source_action: manualTaskSource(manual.slug),
        ...row,
      })
      .select()
      .single();
    if (error) {
      console.error('[POST /api/manuals/:slug/ferment-check] insert failed:', error.message, error.code);
      return res.status(500).json({ error: 'internal_error' });
    }
    const body: ManualScheduleSaved = { saved: true, task, warning: null };
    res.status(201).json(body);
  } catch (err: any) {
    console.error('[POST /api/manuals/:slug/ferment-check]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

// POST /api/manuals/:slug/schedule { gardenId, date, lang?, force? }
//   cooldown conflict      → 409 prep_cooldown (BD preps only; never overridable)
//   not a good day         → 200 { saved: false, warning, reasons, suggestedDates } (nothing saved)
//   good day, or force     → 201 { saved: true, task, warning } (a garden_tasks row)
// A task template (bed-prep: "bed ready for planting") books its own title / type /
// category; its activityCode (if any) is the day check. BD preps book the prep.
// A plan (garlic-spray: treatmentPlan) books all its tasks from `date` (the start
// date), with no day check: each on start + offsetDays, spraying hours in the notes.
manualsRouter.post('/:slug/schedule', verifyToken, async (req, res) => {
  const manual = getManualFor(req.params.slug, req.user!.email);
  if (!manual) return res.status(404).json({ error: 'manual_not_found' });
  const { activity: prep, template, plan, cropTasks, element: fixed } = calendarTarget(manual);
  if (!prep && !template && !plan) return res.status(400).json({ error: 'manual_has_no_calendar' });

  const { gardenId, date } = (req.body ?? {}) as { gardenId?: string; date?: string };
  const lang: 'he' | 'en' = req.body?.lang === 'en' ? 'en' : 'he';
  const force = req.body?.force === true;
  if (!isIsoDate(date)) {
    return res.status(400).json({ error: 'invalid_date', message: 'date must be YYYY-MM-DD' });
  }
  const picked = cropFor(prep, req.body?.crop, fixed);
  if ('error' in picked) return res.status(400).json({ error: picked.error });
  const element = fixed ?? picked.crop?.element;
  // Tasks dated from the chosen season (seasonPicker) need body.season
  const season = findSeasonOption(seasonOptions(manual), req.body?.season);
  if (cropTasks && tasksNeedSeason(cropTasks) && !season) {
    return res.status(400).json({ error: req.body?.season ? 'unknown_season' : 'season_required' });
  }

  try {
    const g = await loadGarden(req, gardenId);
    if ('error' in g) return res.status(g.status).json({ error: g.error });
    const zone = getGardenZone(g.garden);
    const today = localTodayISO(zone.timezone);
    if (date < today) {
      return res.status(400).json({ error: 'date_in_past', earliestAllowedDate: today });
    }

    if (plan) {
      const coords = gardenSunCoords(g.garden, zone.timezone);
      const rows = treatmentPlanRows(plan.tasks, date, lang, {
        link: `/manuals/${manual.slug}`,
        hoursRule: plan.hours,
        hoursOn: d => (coords && plan.hours ? dayHours(plan.hours, d, coords.lat, coords.lon, zone.timezone) : null),
        note: plan.note,
      });
      const { data: tasks, error } = await db
        .from('garden_tasks')
        .insert(rows.map(r => ({
          user_id:       req.user!.id,
          status:        'pending',
          priority:      'medium',
          source_action: manualTaskSource(manual.slug),
          ...r,
        })))
        .select();
      if (error || !tasks?.length) {
        console.error('[POST /api/manuals/:slug/schedule] plan insert failed:', error?.message, error?.code);
        return res.status(500).json({ error: 'internal_error' });
      }
      const body: ManualScheduleSaved = { saved: true, task: tasks[0], tasks, warning: null };
      return res.status(201).json(body);
    }

    let warning: LocalizedText | null = null;
    if (prep) {
      const from = addDaysISO(date, -SUGGEST_RANGE_DAYS) < today ? today : addDaysISO(date, -SUGGEST_RANGE_DAYS);
      const [days, history] = await Promise.all([
        getVariantDays(datesBetween(from, addDaysISO(date, SUGGEST_RANGE_DAYS)), calendarLocationOf(zone)),
        isPrepCode(prep) ? getPrepHistory(g.garden.id, req.user!.id, date, 'planning') : Promise.resolve([]),
      ]);

      const decision = decideManualSchedule({ prep, date, today, days, history, force, element });
      if (decision.kind === 'cooldown') {
        const body: ManualScheduleConflict = {
          error: 'prep_cooldown',
          reason: decision.reason,
          conflict: { prepCode: decision.conflict.other.prepCode, date: decision.conflict.other.date },
          earliestAllowedDate: decision.earliestAllowedDate,
        };
        return res.status(409).json(body);
      }
      if (decision.kind === 'notGoodDay') {
        const body: ManualScheduleNotGoodDay = {
          saved: false,
          warning: decision.warning,
          reasons: decision.reasons,
          suggestedDates: decision.suggestedDates,
        };
        return res.status(200).json(body);
      }

      // Saved on a day the calendar doesn't favour, because the gardener insisted
      if (decision.forced && !evaluatePrepDay(prep, date, days.find(d => d.date === date), history, 'date', { element }).good) {
        const label = MANUAL_ACTIVITY_LABELS[prep];
        warning = {
          he: `נוסף לפי בקשתכם, אבל ${date.split('-').reverse().join('.')} אינו יום מתאים ל${label.he} לפי הלוח.`,
          en: `Added as you asked, but ${date} is not a good ${label.en} day by the calendar.`,
        };
      }
    }

    const link = `/manuals/${manual.slug}`;
    // The chosen crop's tasks, all from the checked start date (sowing + germination check,
    // planting out + seedling check). A task with slot 'afternoon' gets that day's hours.
    // With a fixed day type there is no crop; the season sets the later tasks' dates.
    if (cropTasks && element) {
      const rule = prep ? workHoursRule(manual, prep) : null;
      const coords = gardenSunCoords(g.garden, zone.timezone);
      const resolved = picked.crop ? resolveCropTasks(cropTasks, picked.crop) : resolveSeasonTasks(cropTasks, season);
      const rows = treatmentPlanRows(resolved, date, lang, {
        link,
        hoursOn: d => {
          const afternoon = afternoonOn(rule, d, coords, zone.timezone);
          return afternoon ? { afternoon } : null;
        },
      });
      const { data: tasks, error } = await db
        .from('garden_tasks')
        .insert(rows.map(r => ({
          user_id:       req.user!.id,
          status:        'pending',
          priority:      'medium',
          source_action: manualTaskSource(manual.slug),
          ...r,
        })))
        .select();
      if (error || !tasks?.length) {
        console.error('[POST /api/manuals/:slug/schedule] crop tasks insert failed:', error?.message, error?.code);
        return res.status(500).json({ error: 'internal_error' });
      }
      const first = tasks.find(t => t.date === date) ?? tasks[0];
      const body: ManualScheduleSaved = { saved: true, task: first, tasks, warning };
      return res.status(201).json(body);
    }

    let row: Record<string, unknown>;
    if (template) {
      const extra = template.notes?.[lang];
      row = {
        title:    template.title[lang],
        type:     template.type,
        category: template.category,
        notes:    extra ? `${extra}\n${link}` : link,
      };
    } else {
      // A BD prep: the recommended hours go in the task's notes (its description)
      const hours = hoursFor(prep!, date, gardenSunCoords(g.garden, zone.timezone), zone.timezone);
      const hoursLine = hours ? describePrepTaskNote(hours)[lang] : null;
      row = {
        title:    manual.title[lang],
        type:     'biodynamic',
        category: 'bd_prep',
        notes:    hoursLine ? `${hoursLine}\n${link}` : link,
      };
    }

    const { data: task, error } = await db
      .from('garden_tasks')
      .insert({
        user_id:       req.user!.id,
        date,
        status:        'pending',
        priority:      'medium',
        source_action: manualTaskSource(manual.slug),
        ...row,
      })
      .select()
      .single();
    if (error) {
      console.error('[POST /api/manuals/:slug/schedule] insert failed:', error.message, error.code);
      return res.status(500).json({ error: 'internal_error' });
    }
    const body: ManualScheduleSaved = { saved: true, task, warning };
    res.status(201).json(body);
  } catch (err: any) {
    console.error('[POST /api/manuals/:slug/schedule]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

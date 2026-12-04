import { Router, type IRouter, type Request } from 'express';
import {
  localTodayISO,
  addDaysISO,
  findPrepConflict,
  earliestAllowedPrepDate,
  describePrepConflict,
  isPrepAstroWindow,
  isPrepCalendarRecommended,
  PREP_LABELS,
  prepDayHours,
  DEFAULT_CALENDAR_TIMEZONE,
  type PrepDayHours,
  type BiodynamicDay,
  type LocalizedText,
  type ManualScheduleConflict,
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
import { resolveGardenWeatherCoords, REGION_COORDS } from '../services/weather';
import {
  listManualsFor,
  getManualFor,
  resolveManual,
  getPrepHistory,
  manualTaskSource,
} from '../services/manuals';

// ── Guided manuals ───────────────────────────────────────────────────────────
// Free for every tier: no subscription gating. Auth only where a garden is
// involved (timing → location, schedule → garden_tasks). Drafts
// (needsReview: true) are served to ADMIN_EMAIL only.

export const manualsRouter: IRouter = Router();

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIMING_HORIZON_DAYS = 60;
const MAX_WINDOWS = 3;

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

/**
 * Sunrise / sunset coordinates for the garden: its own, else its region's
 * centroid, else Jerusalem — but only when the garden keeps Israel time
 * (every fallback is in Israel; elsewhere the hours would be wrong).
 */
function gardenSunCoords(garden: GardenRow, timezone: string): { lat: number; lon: number } | null {
  const exact = resolveGardenWeatherCoords(garden);
  if (exact) return { lat: exact.lat, lon: exact.lon };
  return timezone === DEFAULT_CALENDAR_TIMEZONE ? REGION_COORDS['default'] : null;
}

function hoursFor(prep: PrepCode, date: string, coords: { lat: number; lon: number } | null, timezone: string): PrepDayHours | null {
  return coords ? prepDayHours(prep, date, coords.lat, coords.lon, timezone) : null;
}

function todayReasons(prep: PrepCode, day: BiodynamicDay | undefined, conflictText: LocalizedText | null): LocalizedText[] {
  const reasons: LocalizedText[] = [];
  const label = PREP_LABELS[prep];
  if (!day) {
    reasons.push({ he: 'אין נתוני לוח ביודינמי להיום.', en: 'No biodynamic calendar data for today.' });
  } else {
    const node = day.nodeBlackoutToday ?? day.nodeActive;
    const wantsDescending = prep !== 'BD501';
    const descending = day.ascendingDescending === 'descending';
    if (node) {
      reasons.push({ he: 'היום יום צומת — לא מיישמים פרפרטים.', en: 'Today is a node day — no preps are applied.' });
    }
    if (wantsDescending) {
      reasons.push(descending
        ? { he: 'הירח יורד היום ✓', en: 'The moon is descending today ✓' }
        : { he: `הירח עולה היום — ${label.he} מחכה לירח יורד.`, en: `The moon is ascending today — ${label.en} waits for a descending moon.` });
    } else {
      reasons.push(!descending || day.prep501Recommended
        ? { he: 'הירח עולה היום ✓', en: 'The moon is ascending today ✓' }
        : { he: `הירח יורד היום — ${label.he} מחכה לירח עולה.`, en: `The moon is descending today — ${label.en} waits for an ascending moon.` });
    }
    if (!node && isPrepCalendarRecommended(prep, day) && prep !== 'CPP') {
      reasons.push({ he: `הלוח מסמן את היום כחלון מומלץ ל${label.he}.`, en: `The calendar marks today as a recommended ${label.en} window.` });
    }
  }
  if (conflictText) reasons.push(conflictText);
  return reasons;
}

function groupWindows(days: ManualTimingDay[], hoursOn: (date: string) => PrepDayHours | null): ManualTimingWindow[] {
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
    } else if (ok) {
      if (out.length >= MAX_WINDOWS) break;
      cur = { start: d.date, end: d.date, days: 1, calendarRecommended: d.calendarRecommended, hours: hoursOn(d.date) };
      out.push(cur);
    } else {
      cur = null;
    }
    prevDate = d.date;
  }
  return out;
}

// GET /api/manuals/:slug/timing?gardenId= — next good windows + is today good, and why
manualsRouter.get('/:slug/timing', verifyToken, async (req, res) => {
  const manual = getManualFor(req.params.slug, req.user!.email);
  if (!manual) return res.status(404).json({ error: 'manual_not_found' });
  if (!manual.prepCode) return res.status(400).json({ error: 'manual_has_no_prep' });
  const prep = manual.prepCode;

  try {
    const g = await loadGarden(req, req.query.gardenId);
    if ('error' in g) return res.status(g.status).json({ error: g.error });
    const zone = getGardenZone(g.garden);
    const today = localTodayISO(zone.timezone);

    const [days, history] = await Promise.all([
      getVariantDays(datesBetween(today, addDaysISO(today, TIMING_HORIZON_DAYS - 1)), calendarLocationOf(zone)),
      getPrepHistory(g.garden.id, req.user!.id, today),
    ]);

    const timingDays: ManualTimingDay[] = days.map(day => ({
      date: day.date,
      astroOk: isPrepAstroWindow(prep, day),
      calendarRecommended: isPrepCalendarRecommended(prep, day),
      cooldownOk: !findPrepConflict(prep, day.date, history),
    }));

    const todayDay = days.find(d => d.date === today);
    const todayTiming = timingDays.find(d => d.date === today);
    const todayConflict = findPrepConflict(prep, today, history);
    const coords = gardenSunCoords(g.garden, zone.timezone);
    const hoursOn = (date: string) => hoursFor(prep, date, coords, zone.timezone);
    const applied = history.filter(e => e.prepCode === prep && e.source === 'applied' && e.date <= today).map(e => e.date).sort();

    const body: ManualTimingResponse = {
      prepCode: prep,
      gardenId: g.garden.id,
      timezone: zone.timezone,
      hemisphere: zone.latitude != null && zone.latitude < 0 ? 'south' : 'north',
      locationName: g.garden.location_name ?? null,
      today: {
        date: today,
        good: !!todayTiming && todayTiming.astroOk && todayTiming.cooldownOk,
        reasons: todayReasons(prep, todayDay, todayConflict ? describePrepConflict(prep, todayConflict) : null),
        hours: hoursOn(today),
      },
      windows: groupWindows(timingDays, hoursOn),
      lastApplied: applied.length ? applied[applied.length - 1] : null,
    };
    res.json(body);
  } catch (err: any) {
    console.error('[GET /api/manuals/:slug/timing]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

// POST /api/manuals/:slug/schedule { gardenId, date, lang? } — cooldown check, then a garden_tasks row
manualsRouter.post('/:slug/schedule', verifyToken, async (req, res) => {
  const manual = getManualFor(req.params.slug, req.user!.email);
  if (!manual) return res.status(404).json({ error: 'manual_not_found' });
  if (!manual.prepCode) return res.status(400).json({ error: 'manual_has_no_prep' });
  const prep = manual.prepCode;

  const { gardenId, date } = (req.body ?? {}) as { gardenId?: string; date?: string };
  const lang: 'he' | 'en' = req.body?.lang === 'en' ? 'en' : 'he';
  if (typeof date !== 'string' || !ISO_DATE.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) {
    return res.status(400).json({ error: 'invalid_date', message: 'date must be YYYY-MM-DD' });
  }

  try {
    const g = await loadGarden(req, gardenId);
    if ('error' in g) return res.status(g.status).json({ error: g.error });
    const zone = getGardenZone(g.garden);
    const today = localTodayISO(zone.timezone);
    if (date < today) {
      return res.status(400).json({ error: 'date_in_past', earliestAllowedDate: today });
    }

    const history = await getPrepHistory(g.garden.id, req.user!.id, date);
    const conflict = findPrepConflict(prep, date, history);
    if (conflict) {
      const body: ManualScheduleConflict = {
        error: 'prep_cooldown',
        reason: describePrepConflict(prep, conflict),
        conflict: { prepCode: conflict.other.prepCode, date: conflict.other.date },
        earliestAllowedDate: earliestAllowedPrepDate(prep, date, history),
      };
      return res.status(409).json(body);
    }

    // Not blocking: the moon / node condition on that date
    const [day] = await getVariantDays([date], calendarLocationOf(zone));
    const warning: LocalizedText | null = day && !isPrepAstroWindow(prep, day)
      ? {
          he: `שימו לב: ${date.split('-').reverse().join('.')} אינו יום מתאים ל${PREP_LABELS[prep].he} לפי הלוח (כיוון הירח או יום צומת).`,
          en: `Note: ${date} is not a good ${PREP_LABELS[prep].en} day by the calendar (moon direction or a node day).`,
        }
      : null;

    // The recommended hours go in the task's notes (its description)
    const hours = hoursFor(prep, date, gardenSunCoords(g.garden, zone.timezone), zone.timezone);
    const hoursLine = hours
      ? (lang === 'he'
          ? `מומלץ אחר הצהריים ${hours.afternoon.start}–${hours.afternoon.end}: התחילו לערבב ב-${hours.afternoon.stirFrom} ויישמו מיד בסיום, עד השקיעה. אפשרי גם בבוקר ${hours.morning.start}–${hours.morning.end}.`
          : `Recommended: afternoon ${hours.afternoon.start}–${hours.afternoon.end}. Start stirring at ${hours.afternoon.stirFrom} and apply right after, before sunset. Also possible: morning ${hours.morning.start}–${hours.morning.end}.`)
      : null;

    const { data: task, error } = await db
      .from('garden_tasks')
      .insert({
        user_id:       req.user!.id,
        date,
        title:         manual.title[lang],
        type:          'biodynamic',
        status:        'pending',
        category:      'bd_prep',
        priority:      'medium',
        notes:         hoursLine ? `${hoursLine}
/manuals/${manual.slug}` : `/manuals/${manual.slug}`,
        source_action: manualTaskSource(manual.slug),
      })
      .select()
      .single();
    if (error) {
      console.error('[POST /api/manuals/:slug/schedule] insert failed:', error.message, error.code);
      return res.status(500).json({ error: 'internal_error' });
    }
    res.status(201).json({ ok: true, task, warning });
  } catch (err: any) {
    console.error('[POST /api/manuals/:slug/schedule]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

import {
  normalizePrepCode,
  evaluatePrepDay,
  prepDayHours,
  relatedContentForTask,
  PREP_LABELS,
  DEFAULT_CALENDAR_TIMEZONE,
  type ContentItem,
} from '@gina-haya/shared';
import { db } from '../db/client';
import { getVariantDays, type CalendarLocation } from '../db/queries/calendar';
import { findTasks, type TaskTurnContext } from './chupchuTasks';
import { visibleArticles, visibleManuals } from './content';
import { getPrepHistory } from './manuals';
import { gardenSunCoords } from '../utils/sunCoords';

// Everything Chupchu needs to answer about one calendar task in one turn
// (POST /api/chupchu/chat with taskContext.id): the task re-read from the DB
// (owner-checked), that date's calendar day for the garden, the prep verdict
// and hours for prep tasks, and the related guides (same scorer as the task
// card). The client's own fields are never trusted.

export async function buildChatTaskContext(opts: {
  userId: string;
  viewerEmail: string | null;
  taskId: string;
  lang: 'he' | 'en';
  garden: { latitude?: number | null; longitude?: number | null; location_region?: string | null } | null;
  gardenId: string | null;
  calLoc: CalendarLocation;
}): Promise<TaskTurnContext | null> {
  const { userId, taskId, lang } = opts;
  if (!/^[0-9a-f-]{36}$/i.test(taskId)) return null;
  const today = new Date().toISOString().slice(0, 10);
  const found = await findTasks(db, userId, { id: taskId }, today);
  const task = found.tasks[0];
  if (!task) return null;

  const timezone = opts.calLoc.timezone ?? DEFAULT_CALENDAR_TIMEZONE;
  const [day] = await getVariantDays([task.date], opts.calLoc).catch(() => []);

  // Prep tasks: the same day check and hours as the manual's timing widget
  const isPrep = task.category === 'bd_prep' || task.type === 'biodynamic'
    || /^prep\d+/.test(task.source ?? '') || (task.source ?? '').startsWith('manual:');
  const prep = isPrep ? normalizePrepCode(`${task.title} ${task.source ?? ''}`) : null;
  let prepInfo: TaskTurnContext['prep'] = null;
  if (prep) {
    const history = opts.gardenId
      // Planning check for this task's date, with the task itself left out;
      // a logged application of the same prep that day is this task too.
      ? (await getPrepHistory(opts.gardenId, userId, task.date, 'planning', { excludeTaskId: task.id }).catch(() => []))
        .filter(e => !(e.date === task.date && e.prepCode === prep))
      : [];
    const coords = opts.garden ? gardenSunCoords(opts.garden, timezone) : null;
    prepInfo = {
      label: PREP_LABELS[prep][lang],
      verdict: evaluatePrepDay(prep, task.date, day, history, 'date'),
      hours: coords ? prepDayHours(prep, task.date, coords.lat, coords.lon, timezone) : null,
    };
  }

  let related: ContentItem[] = [];
  try {
    related = relatedContentForTask(
      { title: task.title, notes: task.description, category: task.category, type: task.type, source_action: task.source },
      visibleArticles(lang),
      visibleManuals(opts.viewerEmail),
    ).map(({ score: _score, ...item }) => item);
  } catch {
    related = [];
  }

  const he = lang === 'he';
  return {
    task,
    lang,
    day: day ? {
      dayType: he ? day.dayTypeHe : day.dayType,
      moonPhase: he ? (day.moonPhaseHe ?? day.moonPhaseNameHe) : day.moonPhaseName,
      direction: he ? day.ascendingDescendingHe : day.ascendingDescending,
      node: !!(day.nodeBlackoutToday ?? day.nodeActive),
      plantingScore: day.plantingScore,
    } : null,
    prep: prepInfo,
    related,
    baseUrl: (process.env.WEB_BASE_URL || 'https://www.gina-haya.com').replace(/\/+$/, ''),
  };
}

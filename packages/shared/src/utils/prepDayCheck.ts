import {
  PREP_LABELS,
  findPrepConflict,
  earliestAllowedPrepDate,
  describePrepConflict,
  isPrepAstroWindow,
  isPrepCalendarRecommended,
  type PrepCode,
  type PrepConflict,
  type PrepDayLike,
  type PrepEvent,
} from '../constants/bdPrepRules';
import type { LocalizedText } from '../types/manual';

// ── Is this a good day for the prep? ─────────────────────────────────────────
//
// One place for the day check used by the manuals API: the timing widget
// (today), GET /api/manuals/:slug/day and POST /api/manuals/:slug/schedule.
// A good day = the moon / node condition fits (isPrepAstroWindow) AND no
// cooldown conflict with the garden's prep history (findPrepConflict).

export type PrepDayInput = PrepDayLike & { date: string };

export interface PrepDayVerdict {
  date: string;
  good: boolean;
  astroOk: boolean;
  calendarRecommended: boolean;
  cooldownOk: boolean;
  conflict: PrepConflict | null;
  /** Plain-language reasons, in the order the gardener should read them. */
  reasons: LocalizedText[];
}

/**
 * Reasons for one day. `when: 'today'` words them for today ("הירח יורד היום"),
 * 'date' for a chosen date ("הירח יורד ביום הזה").
 */
export function prepDayReasons(
  prep: PrepCode,
  day: PrepDayLike | undefined,
  conflict: PrepConflict | null,
  when: 'today' | 'date' = 'date',
): LocalizedText[] {
  const reasons: LocalizedText[] = [];
  const label = PREP_LABELS[prep];
  const today = when === 'today';
  if (!day) {
    reasons.push(today
      ? { he: 'אין נתוני לוח ביודינמי להיום.', en: 'No biodynamic calendar data for today.' }
      : { he: 'אין נתוני לוח ביודינמי ליום הזה.', en: 'No biodynamic calendar data for this day.' });
  } else {
    const node = day.nodeBlackoutToday ?? day.nodeActive;
    const wantsDescending = prep !== 'BD501';
    const descending = day.ascendingDescending === 'descending';
    const onDayHe = today ? 'היום' : 'ביום הזה';
    const onDayEn = today ? 'today' : 'on this day';
    if (node) {
      reasons.push(today
        ? { he: 'היום יום צומת — לא מיישמים פרפרטים.', en: 'Today is a node day — no preps are applied.' }
        : { he: 'זה יום צומת — לא מיישמים בו פרפרטים.', en: 'This is a node day — no preps are applied.' });
    }
    if (wantsDescending) {
      reasons.push(descending
        ? { he: `הירח יורד ${onDayHe} ✓`, en: `The moon is descending ${onDayEn} ✓` }
        : { he: `הירח עולה ${onDayHe} — ${label.he} מחכה לירח יורד.`, en: `The moon is ascending ${onDayEn} — ${label.en} waits for a descending moon.` });
    } else {
      reasons.push(!descending || day.prep501Recommended
        ? { he: `הירח עולה ${onDayHe} ✓`, en: `The moon is ascending ${onDayEn} ✓` }
        : { he: `הירח יורד ${onDayHe} — ${label.he} מחכה לירח עולה.`, en: `The moon is descending ${onDayEn} — ${label.en} waits for an ascending moon.` });
    }
    if (!node && isPrepCalendarRecommended(prep, day) && prep !== 'CPP') {
      reasons.push(today
        ? { he: `הלוח מסמן את היום כחלון מומלץ ל${label.he}.`, en: `The calendar marks today as a recommended ${label.en} window.` }
        : { he: `הלוח מסמן את היום הזה כחלון מומלץ ל${label.he}.`, en: `The calendar marks this day as a recommended ${label.en} window.` });
    }
  }
  if (conflict) reasons.push(describePrepConflict(prep, conflict));
  return reasons;
}

/** The verdict for one date (`day` undefined: no calendar data → not good). */
export function evaluatePrepDay(
  prep: PrepCode,
  date: string,
  day: PrepDayLike | undefined,
  history: PrepEvent[],
  when: 'today' | 'date' = 'date',
): PrepDayVerdict {
  const conflict = findPrepConflict(prep, date, history);
  const astroOk = !!day && isPrepAstroWindow(prep, day);
  return {
    date,
    good: astroOk && !conflict,
    astroOk,
    calendarRecommended: !!day && isPrepCalendarRecommended(prep, day),
    cooldownOk: !conflict,
    conflict,
    reasons: prepDayReasons(prep, day, conflict, when),
  };
}

// ── Scheduling decision ──────────────────────────────────────────────────────

export const MAX_SUGGESTED_DATES = 3;

export type ScheduleDecision =
  /** Blocked by the cooldown rules (409). Never overridable. */
  | { kind: 'cooldown'; conflict: PrepConflict; reason: LocalizedText; earliestAllowedDate: string | null }
  /** Allowed by cooldown, but not a good day for the prep: don't save; suggest. */
  | { kind: 'notGoodDay'; warning: LocalizedText; reasons: LocalizedText[]; suggestedDates: string[] }
  /** Save. `forced`: saved on a not-good day because the gardener insisted. */
  | { kind: 'ok'; forced: boolean };

export interface ScheduleInput {
  prep: PrepCode;
  date: string;
  /** Earliest date a suggestion may fall on (the garden's today). */
  today: string;
  /** Calendar days around the date (at least the chosen date; more → suggestions). */
  days: PrepDayInput[];
  history: PrepEvent[];
  /** Skip the day-quality check (never the cooldown). */
  force?: boolean;
}

function dayDistance(a: string, b: string): number {
  return Math.abs(Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000));
}

/**
 * Nearest good dates to `date` (not before `today`), closest first; on a tie
 * the earlier date wins. Good = moon / node fit and no cooldown conflict.
 */
export function suggestPrepDates(
  prep: PrepCode,
  date: string,
  today: string,
  days: PrepDayInput[],
  history: PrepEvent[],
  max = MAX_SUGGESTED_DATES,
): string[] {
  return days
    .filter(d => d.date >= today && d.date !== date)
    .filter(d => isPrepAstroWindow(prep, d) && !findPrepConflict(prep, d.date, history))
    .map(d => d.date)
    .sort((a, b) => dayDistance(a, date) - dayDistance(b, date) || a.localeCompare(b))
    .slice(0, max)
    .sort();
}

export function decideManualSchedule(input: ScheduleInput): ScheduleDecision {
  const { prep, date, today, days, history, force } = input;
  const conflict = findPrepConflict(prep, date, history);
  if (conflict) {
    return {
      kind: 'cooldown',
      conflict,
      reason: describePrepConflict(prep, conflict),
      earliestAllowedDate: earliestAllowedPrepDate(prep, date, history),
    };
  }
  if (force) return { kind: 'ok', forced: true };

  const day = days.find(d => d.date === date);
  const verdict = evaluatePrepDay(prep, date, day, history, 'date');
  if (verdict.good) return { kind: 'ok', forced: false };

  const label = PREP_LABELS[prep];
  return {
    kind: 'notGoodDay',
    warning: {
      he: `התאריך הזה פחות מתאים ל${label.he} לפי הלוח, ולכן עוד לא הוספתי אותו ליומן.`,
      en: `This date is not a good ${label.en} day by the calendar, so I haven't added it yet.`,
    },
    reasons: verdict.reasons.filter(r => !r.he.endsWith('✓')),
    suggestedDates: suggestPrepDates(prep, date, today, days, history),
  };
}

// ── Biodynamic prep spacing rules ────────────────────────────────────────────
//
// TypeScript twin of apply_prep_cooldowns() + prep_recommendations() in
// packages/api/scripts/generate_calendar.py — that script applies these rules
// when it marks the calendar's prep windows (prep_500_recommended, …). Here
// they are checked against a garden's REAL prep history: logged bd_prep events
// plus tasks — done + pending when PLANNING, done only for HISTORY (see
// PrepCountMode / prepEventsFromTasks); skipped tasks never count,
// e.g. before a guided manual adds a prep to the calendar. Keep the two in sync.
//
//   פרפרט 500: min 28 days between applications
//   פרפרט 501: min 14 days between applications, and not within 7 days after a 500
//   CPP:       min 21 days between applications
//   500 and 501 never on the same day
//
// (The generator's per-season / per-month caps only thin out the calendar's
// suggested windows; they are not applied to user scheduling.)

import type { BiodynamicDay } from '../types/calendar';

export type PrepCode = 'BD500' | 'BD501' | 'CPP';

export const PREP_CODES: readonly PrepCode[] = ['BD500', 'BD501', 'CPP'] as const;

/** Minimum days between two applications of the same prep. */
export const PREP_MIN_INTERVAL_DAYS: Record<PrepCode, number> = {
  BD500: 28,
  BD501: 14,
  CPP: 21,
};

/** פרפרט 501 is blocked for this many days after a 500 (day 0 = the 500 day). */
export const BD501_BUFFER_AFTER_500_DAYS = 7;

export const PREP_LABELS: Record<PrepCode, { he: string; en: string }> = {
  BD500: { he: 'פרפרט 500', en: 'BD 500 (horn manure)' },
  BD501: { he: 'פרפרט 501', en: 'BD 501 (horn silica)' },
  CPP:   { he: 'CPP',        en: 'CPP (cow pat pit)' },
};

/** The names CPP goes by in free text. "קומפוסט בחבית" (composting in a barrel) is not one. */
export const CPP_NAMES = ['cpp', 'cow pat', 'barrel compost', 'בור פרה', 'קומפוסט חבית'] as const;
const CPP_NAME = /cpp|cow\s*pat|barrel\s+compost|בור\s+פרה|קומפוסט\s+חבית/;

/** Free-text prep names ("500", "bd500", "פרפרט 501", "cpp") → PrepCode, or null. */
export function normalizePrepCode(name: string | null | undefined): PrepCode | null {
  if (!name) return null;
  const s = String(name).toLowerCase();
  if (/501/.test(s)) return 'BD501';
  if (/500/.test(s)) return 'BD500';
  if (CPP_NAME.test(s)) return 'CPP';
  return null;
}

export interface PrepEvent {
  prepCode: PrepCode;
  /** "YYYY-MM-DD" (garden-local date). */
  date: string;
  /** 'applied' = logged in the garden timeline or a task marked done; 'scheduled' = a pending task (planning mode only). */
  source: 'applied' | 'scheduled';
}

export type PrepConflictRule = 'interval' | 'same_day_500_501' | 'buffer_after_500';

export interface PrepConflict {
  rule: PrepConflictRule;
  other: PrepEvent;
  minDays: number;
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86_400_000);
}

function addDays(dateISO: string, n: number): string {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/**
 * Which tasks count, by purpose:
 *   'planning' — can a prep be PLANNED on a date? (scheduling, the timing
 *                check, the day check, Chupchu's task inserts, rescheduling):
 *                done AND pending tasks count, so two planned 500s can't sit
 *                10 days apart. The task being edited / rescheduled is left
 *                out (excludeTaskId), so it never blocks itself.
 *   'history'  — what was actually APPLIED ("last application"): done only.
 * "skipped" never counts.
 */
export type PrepCountMode = 'planning' | 'history';

export const PREP_COUNTED_STATUSES: Record<PrepCountMode, readonly string[]> = {
  planning: ['done', 'pending'],
  history: ['done'],
};

/**
 * garden_tasks rows → spacing events for `mode`. done → 'applied', pending →
 * 'scheduled' (planning only). `prepOf` names the row's prep, or null.
 */
export function prepEventsFromTasks<T extends { id?: string; date: string | null; status: string }>(
  rows: T[],
  prepOf: (row: T) => PrepCode | null,
  mode: PrepCountMode,
  opts: { excludeTaskId?: string | null } = {},
): PrepEvent[] {
  const counted = PREP_COUNTED_STATUSES[mode];
  const out: PrepEvent[] = [];
  for (const row of rows) {
    if (!row.date || !counted.includes(row.status)) continue;
    if (opts.excludeTaskId && row.id === opts.excludeTaskId) continue;
    const code = prepOf(row);
    if (code) out.push({ prepCode: code, date: String(row.date).slice(0, 10), source: row.status === 'done' ? 'applied' : 'scheduled' });
  }
  return out;
}

/** The first rule `prep` on `date` breaks against `history`, or null when it is allowed. */
export function findPrepConflict(prep: PrepCode, date: string, history: PrepEvent[]): PrepConflict | null {
  // Most informative first: same prep, then 500/501 interplay.
  const sorted = [...history].sort((x, y) => Math.abs(dayDiff(date, x.date)) - Math.abs(dayDiff(date, y.date)));
  for (const ev of sorted) {
    const diff = dayDiff(date, ev.date); // >0: candidate after the event
    if (ev.prepCode === prep) {
      const min = PREP_MIN_INTERVAL_DAYS[prep];
      if (Math.abs(diff) < min) return { rule: 'interval', other: ev, minDays: min };
    }
  }
  for (const ev of sorted) {
    const diff = dayDiff(date, ev.date);
    const pair = new Set([prep, ev.prepCode]);
    if (pair.has('BD500') && pair.has('BD501')) {
      if (diff === 0) return { rule: 'same_day_500_501', other: ev, minDays: 1 };
      // 501 must be ≥ 7 days after a 500 — in both directions of scheduling.
      const days501After500 = prep === 'BD501' ? diff : -diff;
      if (days501After500 > 0 && days501After500 < BD501_BUFFER_AFTER_500_DAYS) {
        return { rule: 'buffer_after_500', other: ev, minDays: BD501_BUFFER_AFTER_500_DAYS };
      }
    }
  }
  return null;
}

/** First date ≥ `from` with no conflict (searches `horizonDays`), or null. */
export function earliestAllowedPrepDate(
  prep: PrepCode,
  from: string,
  history: PrepEvent[],
  horizonDays = 400,
): string | null {
  for (let i = 0; i <= horizonDays; i++) {
    const d = addDays(from, i);
    if (!findPrepConflict(prep, d, history)) return d;
  }
  return null;
}

function fmtDate(iso: string, lang: 'he' | 'en'): string {
  const [y, m, d] = iso.split('-').map(Number);
  return lang === 'he' ? `${d}.${m}.${y}` : `${d}/${m}/${y}`;
}

/** Friendly bilingual explanation of a conflict. */
export function describePrepConflict(prep: PrepCode, c: PrepConflict): { he: string; en: string } {
  const o = c.other;
  const verbHe = o.source === 'applied' ? 'יושם' : 'כבר מתוכנן';
  const verbEn = o.source === 'applied' ? 'was applied' : 'is already scheduled';
  const oHe = PREP_LABELS[o.prepCode].he;
  const oEn = PREP_LABELS[o.prepCode].en;
  switch (c.rule) {
    case 'interval':
      return {
        he: `${oHe} ${verbHe} ב-${fmtDate(o.date, 'he')}. בין שני יישומים של ${PREP_LABELS[prep].he} צריכים לעבור לפחות ${c.minDays} ימים.`,
        en: `${oEn} ${verbEn} on ${fmtDate(o.date, 'en')}. Leave at least ${c.minDays} days between two applications of ${PREP_LABELS[prep].en}.`,
      };
    case 'same_day_500_501':
      return {
        he: `${oHe} ${verbHe} באותו יום. פרפרט 500 ופרפרט 501 לא מיישמים באותו יום.`,
        en: `${oEn} ${verbEn} on the same day. BD 500 and BD 501 are never applied on the same day.`,
      };
    case 'buffer_after_500':
      return {
        he: `${oHe} ${verbHe} ב-${fmtDate(o.date, 'he')}. אחרי פרפרט 500 מחכים לפחות ${c.minDays} ימים לפני פרפרט 501.`,
        en: `${oEn} ${verbEn} on ${fmtDate(o.date, 'en')}. Wait at least ${c.minDays} days after BD 500 before BD 501.`,
      };
  }
}

export type PrepDayLike = Pick<BiodynamicDay, 'ascendingDescending' | 'nodeActive' | 'prep500Recommended' | 'prep501Recommended'>
  & Partial<Pick<BiodynamicDay, 'perigeeActive' | 'cppRecommended'>> & {
  nodeBlackoutToday?: boolean;
};

/**
 * The raw astronomical condition for a prep (prep_recommendations() in the
 * generator): 500 / CPP on a descending moon, 501 on an ascending moon (or a
 * day the calendar marks for 501), never on a node day; 501 also never at perigee.
 */
export function isPrepAstroWindow(prep: PrepCode, day: PrepDayLike): boolean {
  const node = day.nodeBlackoutToday ?? day.nodeActive;
  if (node) return false;
  if (prep === 'BD501') return !day.perigeeActive && (day.ascendingDescending === 'ascending' || day.prep501Recommended);
  return day.ascendingDescending === 'descending';
}

/** The calendar's own spaced window flag for a prep, on a day that suits it. */
export function isPrepCalendarRecommended(prep: PrepCode, day: PrepDayLike): boolean {
  if (prep === 'BD500') return day.prep500Recommended;
  if (prep === 'BD501') return day.prep501Recommended && !day.perigeeActive;
  return isPrepAstroWindow(prep, day) && day.cppRecommended === true;
}

import { addDaysISO } from './calendarVariant';
import { CPP_APPLY_SLUG } from './contentMatch';
import { normalizePrepCode, findPrepConflict, type PrepCode, type PrepConflict, type PrepEvent } from '../constants/bdPrepRules';

// ── Old overdue tasks ────────────────────────────────────────────────────────
//
// Biodynamic tasks are tied to a calendar day: once that day is more than a
// week gone, the task can't be done "late" any more, so it is skipped
// automatically (skip_reason 'auto_overdue', skipped_at set). Custom and
// maintenance tasks are never auto-skipped; the calendar asks the user about
// them instead (GET /api/tasks/overdue, POST /api/tasks/bulk-status).

/** A pending biodynamic task dated more than this many days ago is auto-skipped. */
export const AUTO_SKIP_AFTER_DAYS = 7;
export const AUTO_SKIP_REASON = 'auto_overdue';
/** A skip the user chose (single or bulk). */
export const USER_SKIP_REASON = 'user';

export type TaskSkipReason = typeof AUTO_SKIP_REASON | typeof USER_SKIP_REASON;

/** Tasks dated BEFORE this date (today − 7) are auto-skip candidates. */
export function autoSkipCutoff(today: string): string {
  return addDaysISO(today, -AUTO_SKIP_AFTER_DAYS);
}

/** The auto-skip rule for one task: biodynamic, pending, dated more than 7 days before today. */
export function shouldAutoSkip(task: { type: string; status: string; date: string }, today: string): boolean {
  return task.type === 'biodynamic' && task.status === 'pending' && task.date < autoSkipCutoff(today);
}

/** Overdue tasks the user is asked about: pending custom / maintenance tasks dated before today. */
export function isAskableOverdue(task: { type: string; status: string; date: string }, today: string): boolean {
  return task.status === 'pending' && task.type !== 'biodynamic' && task.date < today;
}

// ── Don't recreate what the user skipped or deleted ──────────────────────────

/** A prep task the user skipped or deleted on a date (garden_task_dismissals + skipped tasks). */
export interface PrepDismissal {
  date: string;
  prepCode: PrepCode;
}

/** The prep a task is about, from its source ("prep500", "manual:bd500") or title. */
export function prepCodeOfTask(task: { title?: string | null; source_action?: string | null }): PrepCode | null {
  const src = task.source_action ?? '';
  if (src.startsWith('manual:')) return normalizePrepCode(src.slice('manual:'.length));
  return normalizePrepCode(src) ?? normalizePrepCode(task.title ?? '');
}

/**
 * The prep a task counts as for the SPACING history. CPP counts only as a real
 * application: a booking from the cpp-apply manual (a biodynamic task), never a
 * task that merely mentions CPP ("buy CPP"). Logged applications in
 * garden_timeline count separately.
 */
export function countedPrepCodeOfTask(task: { title?: string | null; source_action?: string | null; type?: string | null }): PrepCode | null {
  const prep = prepCodeOfTask(task);
  if (prep !== 'CPP') return prep;
  const booked = task.source_action === `manual:${CPP_APPLY_SLUG}` && (!task.type || task.type === 'biodynamic');
  return booked ? prep : null;
}

/**
 * Drops candidate tasks that would recreate a prep task the user already
 * skipped or deleted for the same date and prep. Non-prep tasks pass through.
 */
export function dropRecreatedPrepTasks<T extends { date: string; title?: string | null; source_action?: string | null }>(
  candidates: T[],
  dismissed: PrepDismissal[],
): { keep: T[]; dropped: T[] } {
  const keys = new Set(dismissed.map(d => `${d.date}|${d.prepCode}`));
  const keep: T[] = [];
  const dropped: T[] = [];
  for (const c of candidates) {
    const prep = prepCodeOfTask(c);
    if (prep && keys.has(`${c.date}|${prep}`)) dropped.push(c);
    else keep.push(c);
  }
  return { keep, dropped };
}

// ── Planning check for new / moved prep tasks ────────────────────────────────

export interface BlockedPrepTask<T> {
  task: T;
  conflict: PrepConflict;
}

/**
 * Splits candidate tasks into those that may be PLANNED and those that break
 * a spacing rule against `history` (planning mode: done + pending tasks and
 * logged applications). Candidates are taken in date order and each accepted
 * prep task joins the history, so two in the same batch can't clash either.
 * Non-prep tasks always pass.
 */
export function filterPlannablePrepTasks<T extends { date: string; title?: string | null; source_action?: string | null }>(
  candidates: T[],
  history: PrepEvent[],
): { keep: T[]; blocked: Array<BlockedPrepTask<T>> } {
  const events = [...history];
  const keep: T[] = [];
  const blocked: Array<BlockedPrepTask<T>> = [];
  const ordered = candidates.map((task, i) => ({ task, i })).sort((a, b) => a.task.date.localeCompare(b.task.date) || a.i - b.i);
  const keptIdx = new Set<number>();
  for (const { task, i } of ordered) {
    const prep = prepCodeOfTask(task);
    if (!prep) { keptIdx.add(i); continue; }
    const conflict = findPrepConflict(prep, task.date, events);
    if (conflict) { blocked.push({ task, conflict }); continue; }
    if (countedPrepCodeOfTask(task)) events.push({ prepCode: prep, date: task.date, source: 'scheduled' });
    keptIdx.add(i);
  }
  candidates.forEach((t, i) => { if (keptIdx.has(i)) keep.push(t); });
  return { keep, blocked };
}

import { addDaysISO } from './calendarVariant';
import { normalizePrepCode, type PrepCode } from '../constants/bdPrepRules';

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

import {
  AUTO_SKIP_REASON,
  USER_SKIP_REASON,
  autoSkipCutoff,
  prepCodeOfTask,
  type PrepDismissal,
  type PrepCode,
} from '@gina-haya/shared';

// ── Old overdue tasks (server side) ──────────────────────────────────────────
//
// Rules in shared/utils/taskHygiene.ts. Everything here is scoped to ONE user
// (every query filters user_id) and idempotent. The query builder is passed in
// so the tests can run these on rows in memory. Columns skipped_at /
// skip_reason and the garden_task_dismissals table come from migration 048;
// until it has run, writes retry without them and the table reads as empty.

export interface HygieneDb {
  from(table: 'garden_tasks' | 'garden_task_dismissals'): any;
}

export type TaskStatus = 'pending' | 'done' | 'skipped';

/** PostgREST / Postgres "no such column / table" (migration 048 not run yet). */
function isMissingSchema(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return err.code === '42703' || err.code === 'PGRST204' || err.code === '42P01' || err.code === 'PGRST205'
    || /skipped_at|skip_reason|garden_task_dismissals/.test(err.message ?? '');
}

// ── Auto-skip ────────────────────────────────────────────────────────────────

/**
 * Pending BIODYNAMIC tasks of this user dated more than 7 days before `today`
 * → status 'skipped', skip_reason 'auto_overdue'. One UPDATE; returns the ids
 * it changed (none on a repeat call). Custom / maintenance tasks are never
 * touched. Never throws: a failure only logs (reads must not break on it).
 */
export async function autoSkipOverdueBiodynamic(db: HygieneDb, userId: string, today: string): Promise<string[]> {
  const cutoff = autoSkipCutoff(today);
  const run = (values: Record<string, unknown>) => db.from('garden_tasks')
    .update(values)
    .eq('user_id', userId)
    .eq('type', 'biodynamic')
    .eq('status', 'pending')
    .lt('date', cutoff)
    .select('id');
  try {
    let { data, error } = await run({ status: 'skipped', skipped_at: new Date().toISOString(), skip_reason: AUTO_SKIP_REASON });
    if (error && isMissingSchema(error)) ({ data, error } = await run({ status: 'skipped' }));
    if (error) {
      console.warn('[taskHygiene] auto-skip failed:', error.message);
      return [];
    }
    const ids = ((data ?? []) as Array<{ id: string }>).map(r => r.id);
    if (ids.length) console.log(`[taskHygiene] auto-skipped ${ids.length} biodynamic task(s) for ${userId}`);
    return ids;
  } catch (err: any) {
    console.warn('[taskHygiene] auto-skip threw:', err?.message);
    return [];
  }
}

// ── Overdue list for the calendar banner ─────────────────────────────────────

const TASK_FIELDS = 'id, title, date, type, category, status, source_action, notes, priority';
/** Auto-skips newer than this are reported to the user (once, client side). */
export const AUTO_SKIP_REPORT_DAYS = 14;
const OVERDUE_MAX = 200;

export interface OverdueResult {
  /** Pending custom / maintenance tasks dated before today, oldest first. */
  overdue: any[];
  /** Biodynamic tasks auto-skipped in the last 14 days (newest skip first). */
  autoSkipped: any[];
}

export async function getOverdueTasks(db: HygieneDb, userId: string, today: string): Promise<OverdueResult> {
  await autoSkipOverdueBiodynamic(db, userId, today);
  const [overdue, autoSkipped] = await Promise.all([
    db.from('garden_tasks')
      .select(TASK_FIELDS)
      .eq('user_id', userId)
      .eq('status', 'pending')
      .in('type', ['custom', 'maintenance'])
      .lt('date', today)
      .order('date', { ascending: true })
      .limit(OVERDUE_MAX),
    db.from('garden_tasks')
      .select(`${TASK_FIELDS}, skipped_at, skip_reason`)
      .eq('user_id', userId)
      .eq('status', 'skipped')
      .eq('skip_reason', AUTO_SKIP_REASON)
      .gte('skipped_at', new Date(Date.now() - AUTO_SKIP_REPORT_DAYS * 86_400_000).toISOString())
      .order('skipped_at', { ascending: false })
      .limit(OVERDUE_MAX),
  ]);
  if (overdue.error) throw overdue.error;
  if (autoSkipped.error && !isMissingSchema(autoSkipped.error)) throw autoSkipped.error;
  return { overdue: overdue.data ?? [], autoSkipped: autoSkipped.error ? [] : (autoSkipped.data ?? []) };
}

// ── Bulk status ──────────────────────────────────────────────────────────────

export const BULK_STATUS_MAX = 200;

export interface BulkStatusResult {
  updated: Array<{ id: string; status: TaskStatus; date: string; title: string; type: string; source_action: string | null }>;
  /** Ids that are not this user's (or don't exist): untouched. */
  notFound: string[];
}

/**
 * Sets `status` on the user's tasks among `taskIds` (owner check: the UPDATE
 * is filtered by user_id, so other users' ids are simply not matched).
 * done → completed_at now; skipped → skipped_at now, skip_reason 'user';
 * pending → both cleared. Skipped prep tasks are remembered as dismissals.
 */
export async function bulkSetTaskStatus(
  db: HygieneDb, userId: string, taskIds: string[], status: TaskStatus,
): Promise<BulkStatusResult> {
  const ids = [...new Set(taskIds)].slice(0, BULK_STATUS_MAX);
  if (ids.length === 0) return { updated: [], notFound: [] };
  const now = new Date().toISOString();
  const base: Record<string, unknown> = { status, completed_at: status === 'done' ? now : null };
  const extra: Record<string, unknown> = status === 'skipped'
    ? { skipped_at: now, skip_reason: USER_SKIP_REASON }
    : { skipped_at: null, skip_reason: null };
  const run = (values: Record<string, unknown>) => db.from('garden_tasks')
    .update(values)
    .eq('user_id', userId)
    .in('id', ids)
    .select('id, status, date, title, type, source_action');
  let { data, error } = await run({ ...base, ...extra });
  if (error && isMissingSchema(error)) ({ data, error } = await run(base));
  if (error) throw error;
  const updated = (data ?? []) as BulkStatusResult['updated'];
  const got = new Set(updated.map(r => r.id));
  if (status === 'skipped') await recordPrepDismissals(db, userId, updated, 'skipped');
  return { updated, notFound: ids.filter(id => !got.has(id)) };
}

// ── Dismissed prep tasks (never recreated automatically) ─────────────────────

/** Remembers skipped / deleted PREP tasks (500 / 501 / CPP) by date. Never throws. */
export async function recordPrepDismissals(
  db: HygieneDb,
  userId: string,
  tasks: Array<{ date: string; title?: string | null; source_action?: string | null; type?: string | null }>,
  reason: 'skipped' | 'deleted',
): Promise<void> {
  const rows = tasks
    .map(t => ({ t, prep: prepCodeOfTask(t) }))
    .filter((x): x is { t: typeof x.t; prep: PrepCode } => !!x.prep && !!x.t.date)
    .map(x => ({ user_id: userId, date: String(x.t.date).slice(0, 10), prep_code: x.prep, reason }));
  if (rows.length === 0) return;
  try {
    const { error } = await db.from('garden_task_dismissals')
      .upsert(rows, { onConflict: 'user_id,date,prep_code', ignoreDuplicates: true });
    if (error && !isMissingSchema(error)) console.warn('[taskHygiene] dismissal insert failed:', error.message);
  } catch (err: any) {
    console.warn('[taskHygiene] dismissal insert threw:', err?.message);
  }
}

/** Prep tasks the user skipped or deleted between `from` and `to` (dismissals + skipped tasks). */
export async function loadPrepDismissals(db: HygieneDb, userId: string, from: string, to: string): Promise<PrepDismissal[]> {
  const [dismissals, skipped] = await Promise.all([
    db.from('garden_task_dismissals')
      .select('date, prep_code')
      .eq('user_id', userId)
      .gte('date', from)
      .lte('date', to),
    db.from('garden_tasks')
      .select('date, title, source_action')
      .eq('user_id', userId)
      .eq('status', 'skipped')
      .gte('date', from)
      .lte('date', to),
  ]);
  const out: PrepDismissal[] = [];
  if (!dismissals.error) {
    for (const r of (dismissals.data ?? []) as Array<{ date: string; prep_code: PrepCode }>) {
      out.push({ date: String(r.date).slice(0, 10), prepCode: r.prep_code });
    }
  } else if (!isMissingSchema(dismissals.error)) {
    console.warn('[taskHygiene] dismissals read failed:', dismissals.error.message);
  }
  if (!skipped.error) {
    for (const r of (skipped.data ?? []) as Array<{ date: string; title: string; source_action: string | null }>) {
      const prep = prepCodeOfTask(r);
      if (prep) out.push({ date: String(r.date).slice(0, 10), prepCode: prep });
    }
  }
  return out;
}

/**
 * After a single-task status change (PATCH /api/tasks/:id): skip metadata and,
 * for a skipped prep task, the dismissal. Best effort, never throws.
 */
export async function markSkipMetadata(
  db: HygieneDb, userId: string, task: { id: string; date: string; title?: string | null; source_action?: string | null }, status: TaskStatus,
): Promise<void> {
  try {
    const values = status === 'skipped'
      ? { skipped_at: new Date().toISOString(), skip_reason: USER_SKIP_REASON }
      : { skipped_at: null, skip_reason: null };
    const { error } = await db.from('garden_tasks').update(values).eq('user_id', userId).eq('id', task.id);
    if (error && !isMissingSchema(error)) console.warn('[taskHygiene] skip metadata failed:', error.message);
    if (status === 'skipped') await recordPrepDismissals(db, userId, [task], 'skipped');
  } catch (err: any) {
    console.warn('[taskHygiene] skip metadata threw:', err?.message);
  }
}

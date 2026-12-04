import { Router, type IRouter } from 'express';
import { verifyToken } from '../middleware/auth';
import { todayIn, addDaysISO, dropRecreatedPrepTasks, prepCodeOfTask } from '@gina-haya/shared';
import { getUserHomeZone } from '../utils/zone';
import {
  getTasksForWeek, getTasksForRange, updateTaskStatus, updateTask,
  createCustomTask, deleteTask,
} from '../db/queries/tasks';
import { db } from '../db/client';
import { resolveGardenId } from '../utils/garden';
import { checkPrepPlanning } from '../services/prepPlanning';
import {
  autoSkipOverdueBiodynamic, getOverdueTasks, bulkSetTaskStatus, markSkipMetadata,
  recordPrepDismissals, loadPrepDismissals, BULK_STATUS_MAX, type TaskStatus,
} from '../services/taskHygiene';

const TASK_STATUSES: readonly TaskStatus[] = ['pending', 'done', 'skipped'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The user's "today" (home zone) — tasks are per user, across gardens. */
async function userToday(req: any): Promise<string> {
  return todayIn((await getUserHomeZone(req.user!.id, req)).timezone);
}

export const tasksRouter: IRouter = Router();
tasksRouter.use(verifyToken);


// GET /api/tasks/week — get this week's tasks
// ?include_archived=true — include tasks linked to archived plants (for Passport view)
tasksRouter.get('/week', async (req, res) => {
  try {
    // The user's tasks across gardens: "today" in their home zone.
    const today = todayIn((await getUserHomeZone(req.user!.id, req)).timezone);
    await autoSkipOverdueBiodynamic(db, req.user!.id, today);
    const includeArchived = req.query.include_archived === 'true';
    const tasks = await getTasksForWeek(req.user!.id, today, addDaysISO(today, 6), includeArchived);
    res.json(tasks);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/tasks/range — get tasks for a date range
// ?include_archived=true — include tasks linked to archived plants (for Passport view)
tasksRouter.get('/range', async (req, res) => {
  try {
    const { from, to, include_archived } = req.query as { from?: string; to?: string; include_archived?: string };
    if (!from || !to) return res.status(400).json({ error: 'from and to required' });
    const includeArchived = include_archived === 'true';
    // Lazy, idempotent: old pending biodynamic tasks → skipped (auto_overdue)
    await autoSkipOverdueBiodynamic(db, req.user!.id, await userToday(req));
    const tasks = await getTasksForRange(req.user!.id, from, to, includeArchived);
    res.json(tasks);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/tasks — create custom task
tasksRouter.post('/', async (req, res) => {
  try {
    const { date, title, notes, source_action, plant_name, garden_plants_id } = req.body;
    if (!date || !title) return res.status(400).json({ error: 'date and title required' });
    const task = await createCustomTask(req.user!.id, date, title, notes, source_action, plant_name, garden_plants_id);
    res.json(task);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/tasks/:id — update task (status, notes, date, title, plant_name)
// GET /api/tasks/overdue — pending custom / maintenance tasks dated before
// today (the calendar asks the user about them), plus biodynamic tasks
// auto-skipped in the last 14 days (reported once by the client).
tasksRouter.get('/overdue', async (req, res) => {
  try {
    const today = await userToday(req);
    const { overdue, autoSkipped } = await getOverdueTasks(db, req.user!.id, today);
    res.json({ today, overdue, autoSkipped });
  } catch (err: any) {
    console.error('[GET /api/tasks/overdue]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

// POST /api/tasks/bulk-status { taskIds: string[], status } — owner-checked:
// ids that aren't the caller's are reported in notFound and never touched.
tasksRouter.post('/bulk-status', async (req, res) => {
  const { taskIds, status } = (req.body ?? {}) as { taskIds?: unknown; status?: unknown };
  if (!Array.isArray(taskIds) || taskIds.length === 0 || taskIds.length > BULK_STATUS_MAX
      || !taskIds.every(id => typeof id === 'string' && UUID.test(id))) {
    return res.status(400).json({ error: 'invalid_task_ids', max: BULK_STATUS_MAX });
  }
  if (typeof status !== 'string' || !TASK_STATUSES.includes(status as TaskStatus)) {
    return res.status(400).json({ error: 'invalid_status' });
  }
  try {
    const result = await bulkSetTaskStatus(db, req.user!.id, taskIds as string[], status as TaskStatus);
    res.json({ ok: true, ...result });
  } catch (err: any) {
    console.error('[POST /api/tasks/bulk-status]', err?.message);
    res.status(500).json({ error: 'internal_error' });
  }
});

tasksRouter.patch('/:id', async (req, res) => {
  try {
    const { status, notes, date, title, plant_name } = req.body;
    if (status || date || title !== undefined || plant_name !== undefined) {
      // Moving a prep task: planning spacing check, the task itself left out
      if (date) {
        const { data: current } = await db.from('garden_tasks')
          .select('id, date, title, source_action, status')
          .eq('id', req.params.id)
          .eq('user_id', req.user!.id)
          .maybeSingle();
        const nextStatus = status ?? current?.status;
        const moved = { date: String(date).slice(0, 10), title: title ?? current?.title, source_action: current?.source_action ?? null };
        if (current && moved.date !== current.date && nextStatus !== 'skipped' && prepCodeOfTask(moved)) {
          const { gardenId: planGardenId } = await resolveGardenId(req.user!.id, (req.body?.gardenId as string | undefined) ?? null);
          const planned = await checkPrepPlanning(req.user!.id, planGardenId ?? null, [moved], { excludeTaskId: current.id });
          const block = planned.blocked[0];
          if (block) {
            return res.status(409).json({
              error: 'prep_cooldown',
              reason: block.reason,
              earliestAllowedDate: block.earliestAllowedDate,
            });
          }
        }
      }
      const task = await updateTask(req.params.id, req.user!.id, { status, notes: notes ?? undefined, date, title, plant_name });
      if (task && status && TASK_STATUSES.includes(status)) {
        await markSkipMetadata(db, req.user!.id, task as any, status);
      }
      return res.json(task);
    }
    return res.status(400).json({ error: 'at least one field required' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/tasks/:id
tasksRouter.delete('/:id', async (req, res) => {
  try {
    // Remember a deleted prep task so nothing automatic recreates it for that date
    const { data: gone } = await db.from('garden_tasks')
      .select('date, title, source_action, type')
      .eq('id', req.params.id)
      .eq('user_id', req.user!.id)
      .maybeSingle();
    await deleteTask(req.params.id, req.user!.id);
    if (gone) await recordPrepDismissals(db, req.user!.id, [gone], 'deleted');
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/tasks/bulk — create multiple tasks (from Chupchu proposals)
//
// Optional body field: source_timeline_id (UUID)
//   When provided:
//   • Written on every inserted row — links tasks back to the diagnosis entry.
//   • Migration 032 adds a partial unique index (user_id, source_timeline_id, title)
//     so the same diagnosis cannot produce duplicate rows even on retries.
//   • On DB unique-violation (23505): falls back to per-row inserts; conflicting
//     rows counted as skipped_existing rather than erroring.
//   • After any successful insert(s): sets plant_timeline.content.tasks_added = true
//     on the source entry (ownership-checked, non-fatal on failure).
//
// Requests without source_timeline_id behave exactly as before.
tasksRouter.post('/bulk', async (req, res) => {
  try {
    const { tasks, source_timeline_id: bodySourceId } = req.body as {
      tasks: Array<{
        title: string;
        notes: string;
        date: string;
        category: string;
        priority: string;
        // Flutter sends source_timeline_id inside each task object rather than
        // at the top level — accept it in both locations.
        source_timeline_id?: string;
        [key: string]: any;
      }>;
      source_timeline_id?: string;
    };

    if (!Array.isArray(tasks) || tasks.length === 0) {
      return res.status(400).json({ error: 'tasks array required' });
    }

    const userId = req.user!.id;

    // ── Resolve source_timeline_id tolerantly ────────────────────────────────
    // Priority: top-level body field → first task's field → null.
    // Flutter call sites embed the id inside each task object; top-level is the
    // documented API contract.  Both are accepted so neither side needs a change.
    // If tasks carry differing ids (not a designed use-case), first wins + warn.
    const firstTaskSourceId: string | undefined = (tasks[0] as any)?.source_timeline_id;
    if (firstTaskSourceId && !bodySourceId) {
      const allSame = tasks.every((t: any) => t.source_timeline_id === firstTaskSourceId);
      if (!allSame) {
        console.warn('[POST /api/tasks/bulk] tasks carry differing source_timeline_ids — using first task\'s value');
      }
    }
    const rawSourceId = bodySourceId ?? firstTaskSourceId ?? null;
    const sourceId: string | null =
      rawSourceId && typeof rawSourceId === 'string'
        ? rawSourceId.trim() || null
        : null;

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    const rows = tasks.map(t => {
      // Destructure out source_timeline_id so it is never forwarded as a column
      // value from the task object — the resolved sourceId is used instead.
      const { source_timeline_id: _perTaskId, ...taskFields } = t as any;

      // Strip time part; fall back to tomorrow if date is missing or invalid
      let date = (taskFields.date ?? '').toString().split('T')[0].split(' ')[0];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) date = tomorrowStr;
      return {
        user_id:            userId,
        plan_id:            null,
        date,
        title:              taskFields.title,
        type:               'custom' as const,
        status:             'pending' as const,
        notes:              taskFields.notes || null,
        plant_name:         taskFields.plant_name || null,
        garden_plants_id:   taskFields.garden_plants_id || null,
        category:           taskFields.category || 'general',
        priority:           taskFields.priority || 'medium',
        source_action:      'chupchu',
        source_timeline_id: sourceId,  // null for requests without a source
      };
    });

    // ── Don't recreate a prep task the user skipped or deleted that day ─────
    let candidateRows = rows;
    let skippedDismissed = 0;
    if (rows.length > 0) {
      const dates = rows.map(r => r.date).sort();
      const dismissed = await loadPrepDismissals(db, userId, dates[0], dates[dates.length - 1]);
      const { keep, dropped } = dropRecreatedPrepTasks(rows, dismissed);
      candidateRows = keep;
      skippedDismissed = dropped.length;
    }

    // ── Prep spacing (planning: done + pending count) ────────────────────────
    let skippedCooldown: Array<{ title: string; date: string; reason: { he: string; en: string }; earliestAllowedDate: string | null }> = [];
    if (candidateRows.some(r => prepCodeOfTask(r))) {
      const { gardenId: planGardenId } = await resolveGardenId(userId, (req.body?.gardenId as string | undefined) ?? null);
      const planned = await checkPrepPlanning(userId, planGardenId ?? null, candidateRows);
      candidateRows = planned.keep;
      skippedCooldown = planned.blocked.map(b => ({
        title: b.task.title, date: b.task.date, reason: b.reason, earliestAllowedDate: b.earliestAllowedDate,
      }));
    }

    // ── Pre-insert dedup guard ───────────────────────────────────────────────
    // Mirrors the pattern in garden.ts starter-tasks endpoint (line ~549).
    // Only status='pending' rows block re-add — completed/skipped tasks leave
    // the pending set and can legitimately be re-added (e.g. recurring care).
    // Match key:
    //   • row has garden_plants_id set  → (user_id, garden_plants_id, title)
    //   • row has null garden_plants_id → (user_id, title, date)  [fallback]
    // On guard-query failure: log and fall through to insert (availability > dedup).
    let existingRows: Array<{ title: string; garden_plants_id: string | null; date: string }> = [];
    try {
      const { data: existing, error: guardError } = await db
        .from('garden_tasks')
        .select('title, garden_plants_id, date')
        .eq('user_id', userId)
        .eq('status', 'pending');
      if (guardError) {
        console.error('[POST /api/tasks/bulk] dedup guard query failed, inserting without dedup:', guardError.message);
      } else {
        existingRows = existing ?? [];
      }
    } catch (guardErr: any) {
      console.error('[POST /api/tasks/bulk] dedup guard threw, inserting without dedup:', guardErr.message);
    }

    // Build lookup sets for O(1) matching
    const pendingWithPlant  = new Set(
      existingRows
        .filter(r => r.garden_plants_id != null)
        .map(r => `${r.garden_plants_id}::${r.title}`)
    );
    const pendingWithoutPlant = new Set(
      existingRows
        .filter(r => r.garden_plants_id == null)
        .map(r => `${r.title}::${r.date}`)
    );

    const existingMatched: typeof existingRows = [];
    const newRows = candidateRows.filter(r => {
      if (r.garden_plants_id != null) {
        const key = `${r.garden_plants_id}::${r.title}`;
        if (pendingWithPlant.has(key)) { existingMatched.push(r); return false; }
      } else {
        const key = `${r.title}::${r.date}`;
        if (pendingWithoutPlant.has(key)) { existingMatched.push(r); return false; }
      }
      return true;
    });

    // All-duplicates: valid — return 200 with zero inserts
    if (newRows.length === 0) {
      return res.json({
        ok:               true,
        count:            0,
        tasks:            [],
        skipped_existing: existingMatched.length,
        skipped_dismissed: skippedDismissed,
        skipped_cooldown: skippedCooldown,
      });
    }

    // ── Batch insert ──────────────────────────────────────────────────────────
    let insertedTasks: any[] = [];
    let dbSkipped = 0;

    const { data, error } = await db
      .from('garden_tasks')
      .insert(newRows)
      .select();

    if (error) {
      // Unique-violation from the partial index (uq_garden_tasks_source, migration 032):
      // the source_timeline_id + title pair already exists for this user.  Fall back to
      // per-row inserts so we can separate successes from conflicts without a 500.
      if (error.code === '23505') {
        console.log('[POST /api/tasks/bulk] unique violation on batch — falling back to per-row inserts');
        for (const row of newRows) {
          const { data: singleData, error: singleErr } = await db
            .from('garden_tasks')
            .insert(row)
            .select()
            .single();
          if (singleErr) {
            if (singleErr.code === '23505') {
              dbSkipped++;
            } else {
              // Unexpected error on a single row — propagate as 500
              console.error('[POST /api/tasks/bulk] per-row insert failed:', singleErr.message);
              throw singleErr;
            }
          } else if (singleData) {
            insertedTasks.push(singleData);
          }
        }
      } else {
        throw error;
      }
    } else {
      insertedTasks = data ?? [];
    }

    // ── Set tasks_added flag on the source timeline entry ─────────────────────
    // Chosen variant: bulk endpoint sets the flag — one round-trip, no separate
    // PATCH endpoint needed, and the client already owns the source_timeline_id.
    // Only runs when we have a source and actually inserted at least one task.
    // Ownership enforced via user_id filter on both read and write.
    // Non-fatal: a failure here does not roll back the task inserts.
    if (sourceId && insertedTasks.length > 0) {
      try {
        const { data: entry, error: readErr } = await db
          .from('plant_timeline')
          .select('content')
          .eq('id', sourceId)
          .eq('user_id', userId)
          .single();

        if (readErr || !entry) {
          console.warn('[POST /api/tasks/bulk] tasks_added flag: source entry not found or not owned, skipping');
        } else {
          const updatedContent = { ...(entry.content ?? {}), tasks_added: true };
          const { error: flagErr } = await db
            .from('plant_timeline')
            .update({ content: updatedContent })
            .eq('id', sourceId)
            .eq('user_id', userId);  // belt-and-braces ownership check on write

          if (flagErr) {
            console.error('[POST /api/tasks/bulk] tasks_added flag update failed:', flagErr.message);
          }
        }
      } catch (flagEx: any) {
        console.error('[POST /api/tasks/bulk] tasks_added flag threw:', flagEx.message);
      }
    }

    res.json({
      ok:               true,
      count:            insertedTasks.length,
      tasks:            insertedTasks,
      skipped_existing: existingMatched.length + dbSkipped,
      skipped_dismissed: skippedDismissed,
      skipped_cooldown: skippedCooldown,
    });
  } catch (err: any) {
    console.error('[POST /api/tasks/bulk]', err.message);
    res.status(500).json({ error: err.message });
  }
});

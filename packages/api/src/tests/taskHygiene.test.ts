/**
 * Old overdue tasks, server side: auto-skip (only biodynamic, only > 7 days
 * overdue, only this user, idempotent), bulk status owner check, the overdue
 * list, dismissals, and the "don't recreate" guard over real dismissal reads.
 * Runs the real service code on tables in memory (a fake supabase-js chain).
 * Run with: npx tsx packages/api/src/tests/taskHygiene.test.ts
 */
import assert from 'assert';
import { addDaysISO, dropRecreatedPrepTasks } from '@gina-haya/shared';
import {
  autoSkipOverdueBiodynamic,
  bulkSetTaskStatus,
  getOverdueTasks,
  loadPrepDismissals,
  recordPrepDismissals,
  type HygieneDb,
} from '../services/taskHygiene';

type Row = Record<string, any>;

/** select / eq / in / gte / lte / lt / order / limit / update / upsert / maybeSingle — awaitable. */
class FakeQuery {
  private filters: Array<(r: Row) => boolean> = [];
  private sort: { col: string; asc: boolean } | null = null;
  private max = Infinity;
  private patch: Row | null = null;
  private upsertRows: Row[] | null = null;
  private single = false;
  constructor(private table: Row[], private opts: { missingColumns?: string[] } = {}) {}
  select() { return this; }
  update(values: Row) { this.patch = values; return this; }
  upsert(rows: Row[]) { this.upsertRows = rows; return this; }
  eq(col: string, v: unknown) { this.filters.push(r => r[col] === v); return this; }
  in(col: string, vs: unknown[]) { this.filters.push(r => vs.includes(r[col])); return this; }
  gte(col: string, v: string) { this.filters.push(r => r[col] != null && r[col] >= v); return this; }
  lte(col: string, v: string) { this.filters.push(r => r[col] != null && r[col] <= v); return this; }
  lt(col: string, v: string) { this.filters.push(r => r[col] != null && r[col] < v); return this; }
  order(col: string, o: { ascending: boolean }) { this.sort = { col, asc: o.ascending }; return this; }
  limit(n: number) { this.max = n; return this; }
  maybeSingle() { this.single = true; return this; }
  private run(): { data: any; error: any } {
    if (this.upsertRows) {
      for (const r of this.upsertRows) {
        if (!this.table.some(x => x.user_id === r.user_id && x.date === r.date && x.prep_code === r.prep_code)) this.table.push({ ...r });
      }
      return { data: null, error: null };
    }
    if (this.patch) {
      const bad = Object.keys(this.patch).find(k => this.opts.missingColumns?.includes(k));
      if (bad) return { data: null, error: { code: '42703', message: `column "${bad}" does not exist` } };
    }
    let out = this.table.filter(r => this.filters.every(f => f(r)));
    if (this.patch) for (const r of out) Object.assign(r, this.patch);
    if (this.sort) {
      const { col, asc } = this.sort;
      out = [...out].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (asc ? 1 : -1));
    }
    out = out.slice(0, this.max).map(r => ({ ...r }));
    return { data: this.single ? out[0] ?? null : out, error: null };
  }
  then<T>(ok: (v: { data: any; error: any }) => T, fail?: (e: unknown) => T) {
    return Promise.resolve(this.run()).then(ok, fail);
  }
}

function makeDb(tables: Record<string, Row[]>, opts: { missingColumns?: string[] } = {}): HygieneDb {
  return { from: (name: string) => new FakeQuery((tables[name] ??= []), opts) } as HygieneDb;
}

const ME = 'user-me';
const OTHER = 'user-other';
const TODAY = '2026-12-10';
let n = 0;
const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
const task = (over: Row): Row => ({
  id: id(), user_id: ME, title: 'משימה', date: TODAY, type: 'custom', status: 'pending',
  source_action: null, notes: null, priority: 'medium', category: 'general', skipped_at: null, skip_reason: null, ...over,
});

(async () => {
  // ── Auto-skip ──────────────────────────────────────────────────────────────
  {
    const old500 = task({ title: 'פרפרט 500', type: 'biodynamic', date: addDaysISO(TODAY, -8), source_action: 'prep500' });
    const sevenDays = task({ title: 'פרפרט 501', type: 'biodynamic', date: addDaysISO(TODAY, -7) });
    const recentBio = task({ title: 'יום שורש', type: 'biodynamic', date: addDaysISO(TODAY, -2) });
    const oldDoneBio = task({ title: 'פרפרט 500', type: 'biodynamic', date: addDaysISO(TODAY, -40), status: 'done' });
    const oldCustom = task({ title: 'השקיה', type: 'custom', date: addDaysISO(TODAY, -60) });
    const oldMaint = task({ title: 'דישון', type: 'maintenance', date: addDaysISO(TODAY, -60) });
    const otherUsers = task({ user_id: OTHER, title: 'פרפרט 500', type: 'biodynamic', date: addDaysISO(TODAY, -30) });
    const rows = [old500, sevenDays, recentBio, oldDoneBio, oldCustom, oldMaint, otherUsers];
    const db = makeDb({ garden_tasks: rows });

    const ids = await autoSkipOverdueBiodynamic(db, ME, TODAY);
    assert.deepEqual(ids, [old500.id], 'only the biodynamic task more than 7 days overdue');
    const by = (r: Row) => rows.find(x => x.id === r.id)!;
    assert.equal(by(old500).status, 'skipped');
    assert.equal(by(old500).skip_reason, 'auto_overdue');
    assert.ok(by(old500).skipped_at, 'skipped_at stored');
    assert.equal(by(sevenDays).status, 'pending', 'exactly 7 days: not yet');
    assert.equal(by(recentBio).status, 'pending');
    assert.equal(by(oldDoneBio).status, 'done', 'done stays done');
    assert.equal(by(oldCustom).status, 'pending', 'custom never auto-skipped');
    assert.equal(by(oldMaint).status, 'pending', 'maintenance never auto-skipped');
    assert.equal(by(otherUsers).status, 'pending', "another user's task is untouched");
    assert.deepEqual(await autoSkipOverdueBiodynamic(db, ME, TODAY), [], 'idempotent: nothing on a repeat call');

    // Before migration 048: retries without the new columns, still skips
    const legacyRows = [task({ type: 'biodynamic', date: addDaysISO(TODAY, -20) })];
    const legacyIds = await autoSkipOverdueBiodynamic(makeDb({ garden_tasks: legacyRows }, { missingColumns: ['skipped_at', 'skip_reason'] }), ME, TODAY);
    assert.equal(legacyIds.length, 1);
    assert.equal(legacyRows[0].status, 'skipped');

    // ── Overdue list ─────────────────────────────────────────────────────────
    const { overdue, autoSkipped } = await getOverdueTasks(db, ME, TODAY);
    assert.deepEqual(overdue.map((t: Row) => t.id).sort(), [oldCustom.id, oldMaint.id].sort(), 'pending custom + maintenance before today');
    assert.deepEqual(autoSkipped.map((t: Row) => t.id), [old500.id], 'recent auto-skips reported');
  }

  // ── Bulk status: owner check ───────────────────────────────────────────────
  {
    const mine1 = task({ title: 'א', date: addDaysISO(TODAY, -3) });
    const mine2 = task({ title: 'ב', date: addDaysISO(TODAY, -2) });
    const theirs = task({ user_id: OTHER, title: 'ג', date: addDaysISO(TODAY, -2) });
    const rows = [mine1, mine2, theirs];
    const db = makeDb({ garden_tasks: rows });

    const r = await bulkSetTaskStatus(db, ME, [mine1.id, mine2.id, theirs.id, 'not-a-task'], 'done');
    assert.deepEqual(r.updated.map(x => x.id).sort(), [mine1.id, mine2.id].sort());
    assert.deepEqual(r.notFound.sort(), [theirs.id, 'not-a-task'].sort(), "other user's id reported, not touched");
    assert.equal(theirs.status, 'pending', "other user's task unchanged");
    assert.equal(mine1.status, 'done');
    assert.ok(mine1.completed_at, 'completed_at set on done');

    // skip, then undo back to pending
    await bulkSetTaskStatus(db, ME, [mine1.id], 'skipped');
    assert.equal(mine1.status, 'skipped');
    assert.equal(mine1.skip_reason, 'user');
    await bulkSetTaskStatus(db, ME, [mine1.id], 'pending');
    assert.equal(mine1.status, 'pending');
    assert.equal(mine1.skip_reason, null, 'skip metadata cleared');
    assert.equal(mine1.completed_at, null);
  }

  // ── Dismissals + the guard: skipped / deleted preps are not recreated ─────
  {
    const skipped500 = task({ title: 'יישום פרפרט 500', type: 'biodynamic', date: '2026-12-14', source_action: 'manual:bd500' });
    const tables = { garden_tasks: [skipped500], garden_task_dismissals: [] as Row[] };
    const db = makeDb(tables);
    await bulkSetTaskStatus(db, ME, [skipped500.id], 'skipped');
    // a deleted 501 on another day
    await recordPrepDismissals(db, ME, [{ date: '2026-12-20', title: 'פרפרט 501', source_action: 'prep501' }], 'deleted');
    // non-prep deletions are not remembered
    await recordPrepDismissals(db, ME, [{ date: '2026-12-20', title: 'השקיה' }], 'deleted');
    assert.equal(tables.garden_task_dismissals.length, 2);
    // another user's dismissal must not affect me
    tables.garden_task_dismissals.push({ user_id: OTHER, date: '2026-12-16', prep_code: 'BD500', reason: 'deleted' });

    const dismissed = await loadPrepDismissals(db, ME, '2026-12-01', '2026-12-31');
    const { keep, dropped } = dropRecreatedPrepTasks([
      { date: '2026-12-14', title: 'פרפרט 500' },   // skipped that day → not recreated
      { date: '2026-12-20', title: 'פרפרט 501' },   // deleted that day → not recreated
      { date: '2026-12-16', title: 'פרפרט 500' },   // only the OTHER user dismissed it → kept
      { date: '2026-12-21', title: 'פרפרט 501' },   // another day → kept
    ], dismissed);
    assert.deepEqual(dropped.map(d => d.date), ['2026-12-14', '2026-12-20']);
    assert.deepEqual(keep.map(d => d.date), ['2026-12-16', '2026-12-21']);

    // Before migration 048 the dismissals table is missing: reads as empty, skipped tasks still count
    const noTable: HygieneDb = {
      from: (name: string) => name === 'garden_task_dismissals'
        ? { select: () => ({ eq: () => ({ gte: () => ({ lte: () => Promise.resolve({ data: null, error: { code: '42P01', message: 'relation "garden_task_dismissals" does not exist' } }) }) }) }) }
        : new FakeQuery([{ ...skipped500, status: 'skipped' }]),
    } as HygieneDb;
    const fallback = await loadPrepDismissals(noTable, ME, '2026-12-01', '2026-12-31');
    assert.deepEqual(fallback, [{ date: '2026-12-14', prepCode: 'BD500' }]);
  }

  console.log('taskHygiene (api): all assertions passed');
})().catch(err => { console.error(err); process.exit(1); });

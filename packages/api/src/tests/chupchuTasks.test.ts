/**
 * Chupchu's task view: the prompt's pending-task block, the find_tasks tool and
 * the per-turn task section ("ask Chupchu about this task"). Runs the real
 * query code against rows in memory (a fake of the supabase-js chain).
 * Run with: npx tsx packages/api/src/tests/chupchuTasks.test.ts
 */
import assert from 'assert';
import { addDaysISO, type PrepDayVerdict } from '@gina-haya/shared';
import {
  fetchPendingTasksForPrompt,
  findTasks,
  buildTaskTurnSection,
  PROMPT_TASK_LIMIT,
  type TaskDb,
} from '../services/chupchuTasks';

type Row = Record<string, any>;

/** Just enough of supabase-js: select / eq / gte / lte / lt / order / limit, awaitable. */
class FakeQuery {
  private filters: Array<(r: Row) => boolean> = [];
  private sort: { col: string; asc: boolean } | null = null;
  private max = Infinity;
  constructor(private rows: Row[]) {}
  select() { return this; }
  eq(col: string, v: unknown) { this.filters.push(r => r[col] === v); return this; }
  gte(col: string, v: string) { this.filters.push(r => r[col] >= v); return this; }
  lte(col: string, v: string) { this.filters.push(r => r[col] <= v); return this; }
  lt(col: string, v: string) { this.filters.push(r => r[col] < v); return this; }
  order(col: string, o: { ascending: boolean }) { this.sort = { col, asc: o.ascending }; return this; }
  limit(n: number) { this.max = n; return this; }
  then<T>(ok: (v: { data: Row[]; error: null }) => T, fail?: (e: unknown) => T) {
    let out = this.rows.filter(r => this.filters.every(f => f(r)));
    if (this.sort) {
      const { col, asc } = this.sort;
      out = [...out].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (asc ? 1 : -1));
    }
    return Promise.resolve({ data: out.slice(0, this.max), error: null }).then(ok, fail);
  }
}
const fakeDb = (rows: Row[]): TaskDb => ({ from: () => new FakeQuery(rows) });

const USER = 'user-1';
const TODAY = '2026-12-04';
let n = 0;
const task = (over: Partial<Row>): Row => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  user_id: USER, title: 'משימה', date: TODAY, type: 'maintenance', category: 'general',
  status: 'pending', priority: 'medium', source_action: null, notes: null, updated_at: '2026-12-01T00:00:00Z',
  ...over,
});

// The garden as in the bug report: plenty of old pending tasks (starter /
// weekly-plan tasks never ticked off), plus the new personal task 5 days ahead.
const rows: Row[] = [
  ...Array.from({ length: 20 }, (_, i) => task({ title: `משימה ישנה ${i + 1}`, date: addDaysISO(TODAY, -90 + i), type: 'maintenance' })),
  ...Array.from({ length: 4 }, (_, i) => task({ title: `השקיה ${i + 1}`, date: addDaysISO(TODAY, i), type: 'biodynamic', category: 'watering' })),
  task({ title: 'גיזום הוורדים', date: addDaysISO(TODAY, -3), status: 'done', type: 'custom' }),
  task({ title: 'משימה של משתמש אחר', user_id: 'user-2', date: addDaysISO(TODAY, 5), type: 'custom' }),
];
const potTask = task({
  title: 'השקיה של העציצים בבית', date: addDaysISO(TODAY, 5), type: 'custom', category: 'general', notes: 'פעם בשבוע',
});
rows.push(potTask);
const db = fakeDb(rows);

(async () => {
  // ── Reproduce the bug: the old prompt query never sees the new task ────────
  {
    const { data } = await (db.from('garden_tasks') as any)
      .select('id, title, date, priority, category, status, updated_at')
      .eq('user_id', USER).eq('status', 'pending')
      .order('date', { ascending: true }).limit(15);
    assert.equal(data.length, 15);
    assert.ok(!data.some((r: Row) => r.id === potTask.id), 'old query: 15 overdue tasks hide the new one (the bug)');
  }

  // ── Prompt block: fixed ────────────────────────────────────────────────────
  {
    const p = await fetchPendingTasksForPrompt(db, USER, TODAY);
    assert.equal(p.from, addDaysISO(TODAY, -7));
    assert.equal(p.to, addDaysISO(TODAY, 60));
    assert.ok(p.tasks.some(t => t.id === potTask.id && t.type === 'custom'), 'custom task 5 days ahead is in the prompt');
    assert.ok(p.tasks.every(t => t.date >= p.from && t.date <= p.to), 'only the range');
    assert.ok(p.tasks.every(t => t.status === 'pending'));
    assert.ok(!p.tasks.some(t => t.title.includes('משתמש אחר')), 'only this user');
    assert.deepEqual(p.tasks.map(t => t.date), [...p.tasks.map(t => t.date)].sort(), 'by date');
    assert.equal(p.olderPendingCount, 20, 'the overdue ones are counted, not listed');
    assert.equal(p.truncated, false);
  }
  // Limit: more than PROMPT_TASK_LIMIT in range → truncated flag
  {
    const many = Array.from({ length: PROMPT_TASK_LIMIT + 5 }, (_, i) => task({ date: addDaysISO(TODAY, i % 50) }));
    const p = await fetchPendingTasksForPrompt(fakeDb(many), USER, TODAY);
    assert.equal(p.tasks.length, PROMPT_TASK_LIMIT);
    assert.equal(p.truncated, true);
  }

  // ── find_tasks ─────────────────────────────────────────────────────────────
  {
    // default listing: every type and status in today−7 … today+60
    const all = await findTasks(db, USER, {}, TODAY);
    assert.ok(all.tasks.some(t => t.id === potTask.id), 'listed by default');
    assert.ok(all.tasks.some(t => t.status === 'done'), 'done tasks too (status default all)');
    assert.ok(new Set(all.tasks.map(t => t.type)).size >= 2, 'every type');
    const shape = all.tasks.find(t => t.id === potTask.id)!;
    assert.deepEqual(
      { title: shape.title, date: shape.date, type: shape.type, category: shape.category, status: shape.status, source: shape.source, description: shape.description },
      { title: 'השקיה של העציצים בבית', date: addDaysISO(TODAY, 5), type: 'custom', category: 'general', status: 'pending', source: null, description: 'פעם בשבוע' },
    );

    // by title: exact, partial, with prefixes / without
    for (const q of ['השקיה של העציצים בבית', 'עציצים', 'העציצים', 'השקיית עציצים', 'עציצ']) {
      const r = await findTasks(db, USER, { query: q }, TODAY);
      assert.equal(r.tasks[0]?.id, potTask.id, `title lookup "${q}"`);
    }
    // status / type filters
    const pendingCustom = await findTasks(db, USER, { status: 'pending', type: 'custom' }, TODAY);
    assert.deepEqual(pendingCustom.tasks.map(t => t.id), [potTask.id]);
    // by id; another user's id is not found
    const byId = await findTasks(db, USER, { id: potTask.id }, TODAY);
    assert.equal(byId.tasks[0]?.title, 'השקיה של העציצים בבית');
    const other = rows.find(r => r.user_id === 'user-2')!;
    assert.equal((await findTasks(db, USER, { id: other.id }, TODAY)).count, 0, 'owner-checked');
    // nothing matches
    assert.equal((await findTasks(db, USER, { query: 'קטיף זיתים' }, TODAY)).count, 0);
    // a title search reaches beyond the default window
    const far = task({ title: 'גיזום עצי הזית', date: addDaysISO(TODAY, 200) });
    const r = await findTasks(fakeDb([...rows, far]), USER, { query: 'גיזום זית' }, TODAY);
    assert.equal(r.tasks[0]?.id, far.id, 'title search looks a year ahead');
  }

  // ── Asked from the task card: the turn section ─────────────────────────────
  {
    const verdict: PrepDayVerdict = {
      date: '2026-12-11', good: true, astroOk: true, calendarRecommended: true, cooldownOk: true, conflict: null,
      reasons: [{ he: 'הירח יורד ביום הזה ✓', en: 'The moon is descending on this day ✓' }],
    };
    const section = buildTaskTurnSection({
      task: {
        id: potTask.id, title: potTask.title, date: potTask.date, type: 'custom', category: 'general',
        status: 'pending', source: null, description: 'פעם בשבוע',
      },
      lang: 'he',
      day: { dayType: 'עלה', moonPhase: 'ירח מתמלא', direction: 'יורד', node: false, plantingScore: 7 },
      prep: null,
      related: [{
        type: 'article', slug: 'watering-pots', title: { he: 'השקיית עציצים — המדריך המקצועי', en: 'Watering pots' },
        summary: { he: '', en: '' }, tags: ['watering'], url: '/articles/watering-pots', image: null,
      }],
      baseUrl: 'https://www.gina-haya.com',
    });
    assert.ok(section.includes('השקיה של העציצים בבית'));
    assert.ok(section.includes(addDaysISO(TODAY, 5)));
    assert.ok(section.includes(`id: ${potTask.id}`));
    assert.ok(section.includes('אל תחפש אותה'), 'tells Chupchu not to search for it');
    assert.ok(section.includes('[השקיית עציצים — המדריך המקצועי](https://www.gina-haya.com/articles/watering-pots)'), 'links the guide');
    assert.ok(section.includes('יום עלה'), 'the calendar day');

    const prepSection = buildTaskTurnSection({
      task: { id: 'x', title: 'יישום פרפרט 500', date: '2026-12-11', type: 'biodynamic', category: 'bd_prep', status: 'pending', source: 'manual:bd500', description: null },
      lang: 'he',
      day: null,
      prep: {
        label: 'פרפרט 500', verdict,
        hours: { date: '2026-12-11', timezone: 'Asia/Jerusalem', sunrise: '06:35', sunset: '16:40',
          afternoon: { start: '14:10', end: '16:40', stirFrom: '14:10', stirBy: '15:10' }, morning: { start: '06:35', end: '08:35' } },
      },
      related: [],
      baseUrl: 'https://www.gina-haya.com',
    });
    assert.ok(prepSection.includes('יום מתאים ✓'));
    assert.ok(prepSection.includes('14:10–16:40'));
    assert.ok(prepSection.includes('ענה מהידע שלך'), 'no related → answer from knowledge');
  }

  console.log('chupchuTasks: all assertions passed');
})().catch(err => { console.error(err); process.exit(1); });

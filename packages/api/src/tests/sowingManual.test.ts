export {};

/**
 * The sowing manual through the manuals router: SOWING needs a crop, the next
 * windows follow the crop's element, and scheduling books both tasks.
 * No DB or server: db.from is stubbed and the route handlers are called directly.
 *
 * Run with:
 *   cd packages/api && npx tsx src/tests/sowingManual.test.ts
 */

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.ADMIN_EMAIL = 'admin@example.com';

import assert from 'assert';

const DAY_TYPES = ['root', 'leaf', 'flower', 'fruit'] as const;
const dayIndex = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
/** Two days of each element in turn; the moon ascends on even days. */
const dayTypeOf = (iso: string) => DAY_TYPES[Math.floor(dayIndex(iso) / 2) % 4];

function calendarRow(date: string) {
  return {
    date,
    ascending_descending: dayIndex(date) % 2 === 0 ? 'ascending' : 'descending',
    node_active: false,
    perigee_active: false,
    prep_500_recommended: false,
    prep_501_recommended: false,
    day_type: dayTypeOf(date),
    transitions: [],
    node_exact_utc: null,
    utc_offset_hours: 2,
    hemisphere: 'north',
  };
}

const inserted: any[][] = [];

function query(table: string) {
  let from = '';
  let to = '';
  let rows: any[] | null = null;
  const result = () => {
    if (rows) return { data: rows, error: null };
    if (table === 'biodynamic_calendar_variants') {
      const out = [];
      for (let t = dayIndex(from); t <= dayIndex(to); t++) out.push(calendarRow(new Date(t * 86_400_000).toISOString().slice(0, 10)));
      return { data: out, error: null };
    }
    return { data: [], error: null };
  };
  const q: any = {
    select: () => q, eq: () => q, in: () => q, is: () => q, order: () => q,
    gte: (_c: string, v: string) => { from = v; return q; },
    lte: (_c: string, v: string) => { to = v; return q; },
    insert: (r: any[]) => { inserted.push(r); rows = r.map((x, i) => ({ id: `t${i}`, ...x })); return q; },
    maybeSingle: async () => ({
      data: table === 'gardens' ? { id: 'g1', timezone: 'Asia/Jerusalem', latitude: 32, longitude: 35, location_region: null, location_name: 'Test' } : null,
      error: null,
    }),
    single: async () => ({ data: null, error: null }),
    then: (ok: any, fail: any) => Promise.resolve(result()).then(ok, fail),
  };
  return q;
}

async function main() {
  const { db } = await import('../db/client');
  (db as any).from = query;
  const { manualsRouter } = await import('../routes/manuals');
  const { calendarTarget, findManual } = await import('../services/manuals');
  const { visibleManuals } = await import('../services/content');
  const { addDaysISO, localTodayISO, relatedContentForTask } = await import('@gina-haya/shared');

  async function call(method: 'get' | 'post', path: string, req: { query?: any; body?: any }) {
    const layer = (manualsRouter as any).stack.find((l: any) => l.route?.path === path && l.route.methods[method]);
    const handler = layer.route.stack[layer.route.stack.length - 1].handle;
    let status = 200;
    let body: any;
    const res: any = { status: (s: number) => { status = s; return res; }, json: (b: any) => { body = b; return res; } };
    await handler({ params: { slug: 'sowing-calendar' }, query: {}, body: {}, user: { id: 'u1', email: 'admin@example.com' }, ...req }, res);
    return { status, body };
  }

  const target = calendarTarget(findManual('sowing-calendar')!);
  assert.equal(target.activity, 'SOWING');
  assert.equal(target.plan, null);
  assert.equal(target.cropTasks?.length, 2);
  assert.equal(calendarTarget(findManual('garlic-spray')!).cropTasks, undefined);

  const today = localTodayISO('Asia/Jerusalem');
  const later = Array.from({ length: 40 }, (_, i) => addDaysISO(today, i + 1));
  const good = later.find(d => dayTypeOf(d) === 'root')!;
  const bad = later.find(d => dayTypeOf(d) !== 'root')!;
  const q = { for: 'calendar', gardenId: 'g1' };

  assert.deepEqual(await call('get', '/:slug/timing', { query: q }), { status: 400, body: { error: 'crop_required' } });
  assert.deepEqual(await call('get', '/:slug/timing', { query: { ...q, crop: 'nope' } }), { status: 400, body: { error: 'unknown_crop' } });

  const timing = await call('get', '/:slug/timing', { query: { ...q, crop: 'carrot' } });
  assert.equal(timing.status, 200);
  assert.equal(timing.body.activity, 'SOWING');
  assert.equal(timing.body.windows.length, 3);
  for (const w of timing.body.windows) {
    assert.equal(dayTypeOf(w.start), 'root', 'carrot windows are root days');
    assert.ok(w.recommendedDates.every((d: string) => dayIndex(d) % 2 === 0), 'recommended = ascending days only');
    assert.equal(w.calendarRecommended, w.recommendedDates.length > 0);
  }
  assert.equal(timing.body.suggestedDate, timing.body.windows[0].start);
  const tomato = await call('get', '/:slug/timing', { query: { ...q, crop: 'tomato' } });
  assert.equal(dayTypeOf(tomato.body.windows[0].start), 'fruit');

  const check = await call('get', '/:slug/day', { query: { date: good, gardenId: 'g1', crop: 'carrot' } });
  assert.equal(check.body.good, true);
  assert.equal((await call('get', '/:slug/day', { query: { date: good, gardenId: 'g1' } })).status, 400);

  assert.equal((await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: good } })).body.error, 'crop_required');
  const refused = await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: bad, crop: 'carrot' } });
  assert.equal(refused.body.saved, false);
  assert.ok(refused.body.suggestedDates.length > 0 && refused.body.suggestedDates.every((d: string) => dayTypeOf(d) === 'root'));
  assert.equal(inserted.length, 0);

  const saved = await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: good, crop: 'carrot', lang: 'he' } });
  assert.equal(saved.status, 201);
  assert.equal(saved.body.task.date, good);
  assert.deepEqual(inserted[0].map(r => [r.title, r.date, r.category, r.source_action]), [
    ['זריעת גזר', good, 'planting', 'manual:sowing-calendar'],
    ['בדיקת נביטה: גזר', addDaysISO(good, 7), 'planting', 'manual:sowing-calendar'],
  ]);
  assert.equal(saved.body.warning, null);

  const forced = await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: bad, crop: 'carrot', force: true } });
  assert.equal(forced.status, 201);
  assert.ok(forced.body.warning.he.includes('לזריעה'));

  // The content service gives the sowing guide the crop names
  const manuals = visibleManuals('admin@example.com');
  assert.ok(manuals.find(m => m.slug === 'sowing-calendar')?.sowingTerms?.length);
  assert.equal(relatedContentForTask({ title: 'לזרוע שום' }, [], manuals)[0]?.slug, 'sowing-calendar');
  // Planting out now has its own guide
  assert.equal(relatedContentForTask({ title: 'לשתול שום' }, [], manuals)[0]?.slug, 'transplanting');
  assert.ok(!visibleManuals(null).some(m => m.slug === 'sowing-calendar'), 'a draft: admin only');

  console.log('sowingManual (api): all assertions passed');
}

main().catch(err => { console.error(err); process.exit(1); });

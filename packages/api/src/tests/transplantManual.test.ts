export {};

/**
 * The transplanting manual through the manuals router: TRANSPLANT needs a crop,
 * windows follow the descending moon (the crop's element recommended), the
 * afternoon hours come from the manual JSON, and scheduling books both tasks.
 * No DB or server: db.from is stubbed and the route handlers are called directly.
 *
 * Run with:
 *   cd packages/api && npx tsx src/tests/transplantManual.test.ts
 */

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.ADMIN_EMAIL = 'admin@example.com';

import assert from 'assert';

const DAY_TYPES = ['root', 'leaf', 'flower', 'fruit'] as const;
const dayIndex = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
/** Two days of each element in turn; the moon descends for five days, then ascends for five. */
const dayTypeOf = (iso: string) => DAY_TYPES[Math.floor(dayIndex(iso) / 2) % 4];
const descendingOn = (iso: string) => Math.floor(dayIndex(iso) / 5) % 2 === 0;

function calendarRow(date: string) {
  return {
    date,
    ascending_descending: descendingOn(date) ? 'descending' : 'ascending',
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
  const { calendarTarget, timingActivity, workHoursRule, findManual } = await import('../services/manuals');
  const { visibleManuals } = await import('../services/content');
  const { addDaysISO, localTodayISO, relatedContentForTask } = await import('@gina-haya/shared');

  async function call(method: 'get' | 'post', path: string, req: { query?: any; body?: any }) {
    const layer = (manualsRouter as any).stack.find((l: any) => l.route?.path === path && l.route.methods[method]);
    const handler = layer.route.stack[layer.route.stack.length - 1].handle;
    let status = 200;
    let body: any;
    const res: any = { status: (s: number) => { status = s; return res; }, json: (b: any) => { body = b; return res; } };
    await handler({ params: { slug: 'transplanting' }, query: {}, body: {}, user: { id: 'u1', email: 'admin@example.com' }, ...req }, res);
    return { status, body };
  }

  const manual = findManual('transplanting')!;
  assert.equal(timingActivity(manual), 'TRANSPLANT');
  assert.equal(calendarTarget(manual).activity, 'TRANSPLANT');
  assert.equal(calendarTarget(manual).cropTasks?.length, 2);
  assert.equal(workHoursRule(manual, 'TRANSPLANT')?.afternoonStartMinutesBeforeSunset, 150);
  assert.equal(workHoursRule(findManual('sowing-calendar')!, 'SOWING'), null);

  const today = localTodayISO('Asia/Jerusalem');
  const later = Array.from({ length: 40 }, (_, i) => addDaysISO(today, i + 1));
  const good = later.find(d => descendingOn(d))!;
  const bad = later.find(d => !descendingOn(d))!;

  for (const query of [{ gardenId: 'g1' }, { gardenId: 'g1', for: 'calendar' }]) {
    assert.deepEqual(await call('get', '/:slug/timing', { query }), { status: 400, body: { error: 'crop_required' } });
    const timing = await call('get', '/:slug/timing', { query: { ...query, crop: 'tomato' } });
    assert.equal(timing.status, 200);
    assert.equal(timing.body.activity, 'TRANSPLANT');
    assert.equal(timing.body.prepCode, null);
    assert.equal(timing.body.today.hours, null, 'no prep hours');
    assert.match(timing.body.today.afternoon.start, /^\d\d:\d\d$/);
    assert.ok(timing.body.windows.length > 0);
    for (const w of timing.body.windows) {
      assert.ok(descendingOn(w.start) && descendingOn(w.end), 'windows are descending days');
      assert.ok(w.recommendedDates.every((d: string) => dayTypeOf(d) === 'fruit'), 'recommended = the crop element');
      assert.ok(w.afternoon.start < w.afternoon.end);
    }
    if ('for' in query) assert.equal(timing.body.suggestedDate, timing.body.windows[0].start);
  }

  const check = await call('get', '/:slug/day', { query: { date: good, gardenId: 'g1', crop: 'tomato' } });
  assert.equal(check.body.good, true);
  assert.ok(check.body.afternoon.end);

  const refused = await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: bad, crop: 'tomato' } });
  assert.equal(refused.body.saved, false);
  assert.ok(refused.body.suggestedDates.length > 0 && refused.body.suggestedDates.every((d: string) => descendingOn(d)));
  assert.equal(inserted.length, 0);

  const saved = await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: good, crop: 'tomato', lang: 'he' } });
  assert.equal(saved.status, 201);
  assert.deepEqual(inserted[0].map(r => [r.title, r.date, r.category, r.source_action]), [
    ['שתילת עגבנייה', good, 'planting', 'manual:transplanting'],
    ['בדיקת שתילים חדשים', addDaysISO(good, 3), 'planting', 'manual:transplanting'],
  ]);
  assert.match(inserted[0][0].notes, /^אחר הצהריים \d\d:\d\d–\d\d:\d\d\.\n\/manuals\/transplanting$/);
  assert.equal(inserted[0][1].notes, '/manuals/transplanting');

  // The sowing manual's tasks get no hours line
  const manuals = visibleManuals('admin@example.com');
  assert.equal(relatedContentForTask({ title: 'לשתול עגבניות' }, [], manuals)[0]?.slug, 'transplanting');
  assert.equal(relatedContentForTask({ title: 'לזרוע עגבניות' }, [], manuals)[0]?.slug, 'sowing-calendar');
  assert.ok(!visibleManuals(null).some(m => m.slug === 'transplanting'), 'a draft: admin only');

  console.log('transplantManual (api): all assertions passed');
}

main().catch(err => { console.error(err); process.exit(1); });

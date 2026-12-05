export {};

/**
 * The green-manure manual through the manuals router: SOWING with a fixed leaf
 * day (no crop), and scheduling books the sowing task and the flowering check,
 * dated by body.season.
 * No DB or server: db.from is stubbed and the route handlers are called directly.
 *
 * Run with:
 *   cd packages/api && npx tsx src/tests/greenManureManual.test.ts
 */

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.ADMIN_EMAIL = 'admin@example.com';

import assert from 'assert';

const DAY_TYPES = ['root', 'leaf', 'flower', 'fruit'] as const;
const dayIndex = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
const dayTypeOf = (iso: string) => DAY_TYPES[Math.floor(dayIndex(iso) / 2) % 4];

function calendarRow(date: string) {
  return {
    date,
    ascending_descending: Math.floor(dayIndex(date) / 5) % 2 === 0 ? 'descending' : 'ascending',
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
  let wanted: string[] | null = null;
  let rows: any[] | null = null;
  const result = () => {
    if (rows) return { data: rows, error: null };
    if (table === 'biodynamic_calendar_variants') {
      if (wanted) return { data: wanted.map(calendarRow), error: null };
      const out = [];
      for (let t = dayIndex(from); t <= dayIndex(to); t++) out.push(calendarRow(new Date(t * 86_400_000).toISOString().slice(0, 10)));
      return { data: out, error: null };
    }
    return { data: [], error: null };
  };
  const q: any = {
    select: () => q, eq: () => q, is: () => q, order: () => q,
    in: (c: string, v: string[]) => { if (c === 'date') wanted = v; return q; },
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
  const { calendarTarget, timingActivity, timingElement, seasonOptions, findManual, resolveManual } = await import('../services/manuals');
  const { visibleManuals, visibleArticles } = await import('../services/content');
  const { addDaysISO, localTodayISO, relatedContentForTask } = await import('@gina-haya/shared');

  async function call(method: 'get' | 'post', path: string, req: { query?: any; body?: any }) {
    const layer = (manualsRouter as any).stack.find((l: any) => l.route?.path === path && l.route.methods[method]);
    const handler = layer.route.stack[layer.route.stack.length - 1].handle;
    let status = 200;
    let body: any;
    const res: any = { status: (s: number) => { status = s; return res; }, json: (b: any) => { body = b; return res; } };
    await handler({ params: { slug: 'green-manure' }, query: {}, body: {}, user: { id: 'u1', email: 'admin@example.com' }, ...req }, res);
    return { status, body };
  }

  const manual = findManual('green-manure')!;
  assert.equal(timingActivity(manual), 'SOWING');
  assert.equal(timingElement(manual, 'SOWING'), 'leaf');
  assert.equal(timingElement(findManual('sowing-calendar')!, 'SOWING'), undefined);
  assert.equal(calendarTarget(manual).activity, 'SOWING');
  assert.equal(calendarTarget(manual).element, 'leaf');
  assert.equal(calendarTarget(manual).cropTasks?.length, 2);
  assert.deepEqual(seasonOptions(manual).map(o => o.id), ['winter', 'summer']);

  const resolved = resolveManual(manual);
  assert.ok(resolved.ambience!.musicUrls.length > 0);
  assert.ok(resolved.steps.every(s => s.sound!.layerUrls.length > 0 && s.clipUrl.split('?')[0].endsWith(`clips/${s.clip}.mp4`)));
  assert.ok(resolved.steps.at(-1)!.sound!.oneShotUrl);

  const today = localTodayISO('Asia/Jerusalem');
  const later = Array.from({ length: 40 }, (_, i) => addDaysISO(today, i + 1));
  const good = later.find(d => dayTypeOf(d) === 'leaf')!;
  const bad = later.find(d => dayTypeOf(d) !== 'leaf')!;

  // No crop needed: the windows are leaf days
  for (const query of [{ gardenId: 'g1' }, { gardenId: 'g1', for: 'calendar' }]) {
    const timing = await call('get', '/:slug/timing', { query });
    assert.equal(timing.status, 200);
    assert.equal(timing.body.activity, 'SOWING');
    assert.ok(timing.body.windows.length > 0);
    assert.ok(timing.body.windows.every((w: any) => dayTypeOf(w.start) === 'leaf' && dayTypeOf(w.end) === 'leaf'));
    if ('for' in query) assert.equal(timing.body.suggestedDate, timing.body.windows[0].start);
  }

  assert.equal((await call('get', '/:slug/day', { query: { date: good, gardenId: 'g1' } })).body.good, true);
  assert.equal((await call('get', '/:slug/day', { query: { date: bad, gardenId: 'g1' } })).body.good, false);

  assert.deepEqual(await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: good } }), { status: 400, body: { error: 'season_required' } });
  assert.deepEqual(await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: good, season: 'monsoon' } }), { status: 400, body: { error: 'unknown_season' } });

  const refused = await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: bad, season: 'winter' } });
  assert.equal(refused.body.saved, false);
  assert.ok(refused.body.suggestedDates.length > 0 && refused.body.suggestedDates.every((d: string) => dayTypeOf(d) === 'leaf'));
  assert.equal(inserted.length, 0);

  for (const [season, days] of [['winter', 90], ['summer', 45]] as const) {
    const saved = await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: good, season, lang: 'he' } });
    assert.equal(saved.status, 201);
    assert.equal(saved.body.task.date, good);
    assert.deepEqual(inserted.at(-1)!.map(r => [r.title, r.date, r.type, r.category, r.source_action, r.notes]), [
      ['זריעת זבל ירוק', good, 'maintenance', 'planting', 'manual:green-manure', '/manuals/green-manure'],
      ['בדיקה: האם הזבל הירוק מתחיל לפרוח?', addDaysISO(good, days), 'maintenance', 'planting', 'manual:green-manure', '/manuals/green-manure'],
    ]);
  }

  const manuals = visibleManuals('admin@example.com');
  for (const title of ['זבל ירוק', 'גידול כיסוי', 'בקיה']) {
    assert.deepEqual(
      relatedContentForTask({ title }, visibleArticles('he'), manuals).slice(0, 2).map(x => x.url),
      ['/manuals/green-manure', '/articles/green-manure'],
      title,
    );
  }
  assert.ok(!visibleManuals(null).some(m => m.slug === 'green-manure'), 'a draft: admin only');

  console.log('greenManureManual (api): all assertions passed');
}

main().catch(err => { console.error(err); process.exit(1); });

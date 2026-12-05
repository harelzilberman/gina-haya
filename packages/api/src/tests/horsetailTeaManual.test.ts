/**
 * The horsetail-tea manual through the manuals router: the morning hours (no
 * day rule), the next-spray task and related content.
 * No DB or server: db.from is stubbed and the route handlers are called directly.
 *
 * Run with:
 *   cd packages/api && npx tsx src/tests/horsetailTeaManual.test.ts
 */

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.ADMIN_EMAIL = 'admin@example.com';

import assert from 'assert';

const inserted: any[] = [];

function query(table: string) {
  let row: any = null;
  const q: any = {
    select: () => q, eq: () => q, is: () => q, order: () => q, in: () => q, gte: () => q, lte: () => q,
    insert: (r: any) => { inserted.push(r); row = { id: `t${inserted.length}`, ...r }; return q; },
    maybeSingle: async () => ({
      data: table === 'gardens' ? { id: 'g1', timezone: 'Asia/Jerusalem', latitude: 32, longitude: 35, location_region: null, location_name: 'Test' } : null,
      error: null,
    }),
    single: async () => ({ data: row, error: null }),
    then: (ok: any, fail: any) => Promise.resolve({ data: [], error: null }).then(ok, fail),
  };
  return q;
}

async function main() {
  const { db } = await import('../db/client');
  (db as any).from = query;
  const { manualsRouter } = await import('../routes/manuals');
  const { calendarTarget, timingActivity, findManual, resolveManual, listManualsFor } = await import('../services/manuals');
  const { visibleManuals, visibleArticles } = await import('../services/content');
  const { addDaysISO, localTodayISO, relatedContentForTask, sunriseWindow } = await import('@gina-haya/shared');

  async function call(method: 'get' | 'post', route: string, input: any, slug = 'horsetail-tea', email = 'admin@example.com') {
    const layer = (manualsRouter as any).stack.find((l: any) => l.route?.path === route && l.route.methods[method]);
    const handler = layer.route.stack[layer.route.stack.length - 1].handle;
    let status = 200;
    let out: any;
    const res: any = { status: (s: number) => { status = s; return res; }, json: (b: any) => { out = b; return res; } };
    await handler({ params: { slug }, query: method === 'get' ? input : {}, body: method === 'post' ? input : {}, user: { id: 'u1', email } }, res);
    return { status, body: out };
  }

  const manual = findManual('horsetail-tea')!;
  assert.equal(timingActivity(manual), null, 'no day rule');
  assert.equal(calendarTarget(manual).activity, null);
  assert.equal(calendarTarget(manual).template?.offsetDays, 7);

  const resolved = resolveManual(manual);
  assert.ok(resolved.ambience!.musicUrls.length > 0);
  assert.ok(resolved.steps.every(s => s.sound!.layerUrls.length > 0 && s.clipUrl.split('?')[0].endsWith(`clips/${s.clip}.mp4`)));
  assert.ok(resolved.steps.at(-1)!.sound!.oneShotUrl);
  assert.equal(listManualsFor('admin@example.com').find(m => m.slug === 'horsetail-tea')!.category, 'bd-preps');

  // ── Morning hours: today and tomorrow, no verdict ──
  const today = localTodayISO('Asia/Jerusalem');
  const hours = await call('get', '/:slug/morning', { gardenId: 'g1' });
  assert.equal(hours.status, 200);
  assert.deepEqual(hours.body.days.map((d: any) => d.date), [today, addDaysISO(today, 1)]);
  assert.deepEqual(hours.body.days[0].window, sunriseWindow({ morningMinutesAfterSunrise: 90 }, today, 32, 35, 'Asia/Jerusalem'));
  assert.equal(hours.body.locationName, 'Test');
  assert.deepEqual(await call('get', '/:slug/morning', {}, 'bd501'), { status: 400, body: { error: 'manual_has_no_hours' } });
  assert.equal((await call('get', '/:slug/morning', {}, 'horsetail-tea', 'someone@example.com')).status, 404, 'a draft: admin only');
  assert.deepEqual(await call('get', '/:slug/timing', {}), { status: 400, body: { error: 'manual_has_no_timing' } });

  // ── The next spray: any day ──
  const date = addDaysISO(today, 7);
  const next = await call('post', '/:slug/schedule', { gardenId: 'g1', date, lang: 'he' });
  assert.equal(next.status, 201);
  assert.deepEqual(
    [inserted[0].title, inserted[0].date, inserted[0].type, inserted[0].category, inserted[0].status, inserted[0].user_id, inserted[0].source_action],
    ['ריסוס תה שבטבט', date, 'maintenance', 'pest_control', 'pending', 'u1', 'manual:horsetail-tea'],
  );
  assert.ok(inserted[0].notes.endsWith('/manuals/horsetail-tea'));
  assert.equal(inserted.length, 1);

  // ── Related content, with every manual visible ──
  const manuals = visibleManuals('admin@example.com');
  const first = (title: string) => relatedContentForTask({ title }, visibleArticles('he'), manuals)[0].url;
  for (const title of ['שבטבט', '508', 'טחב', 'מחלה פטרייתית', 'קימחון 508', 'קימחון ושבטבט']) {
    assert.equal(first(title), '/manuals/horsetail-tea', title);
  }
  assert.equal(first('קימחון'), '/manuals/garlic-spray');
  assert.ok(!visibleManuals(null).some(m => m.slug === 'horsetail-tea'), 'a draft: admin only');

  console.log('horsetailTeaManual (api): all assertions passed');
}

main().catch(err => { console.error(err); process.exit(1); });

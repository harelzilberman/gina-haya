export {};

/**
 * The compost-tea manual through the manuals router: the "tea is ready"
 * reminder, the next brew (+14 days, any day) and related content.
 * No DB or server: db.from is stubbed and the route handlers are called directly.
 *
 * Run with:
 *   cd packages/api && npx tsx src/tests/compostTeaManual.test.ts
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
  const { calendarTarget, timingActivity, findManual, resolveManual } = await import('../services/manuals');
  const { visibleManuals, visibleArticles } = await import('../services/content');
  const { addDaysISO, localTodayISO, relatedContentForTask } = await import('@gina-haya/shared');

  async function call(path: string, body: any, slug = 'compost-tea', email = 'admin@example.com') {
    const layer = (manualsRouter as any).stack.find((l: any) => l.route?.path === path && l.route.methods.post);
    const handler = layer.route.stack[layer.route.stack.length - 1].handle;
    let status = 200;
    let out: any;
    const res: any = { status: (s: number) => { status = s; return res; }, json: (b: any) => { out = b; return res; } };
    await handler({ params: { slug }, query: {}, body, user: { id: 'u1', email } }, res);
    return { status, body: out };
  }

  const manual = findManual('compost-tea')!;
  assert.equal(timingActivity(manual), null);
  assert.equal(calendarTarget(manual).activity, null);
  assert.equal(calendarTarget(manual).template?.offsetDays, 14);

  const resolved = resolveManual(manual);
  assert.ok(resolved.ambience!.musicUrls.length > 0);
  assert.ok(resolved.steps.every(s => s.sound!.layerUrls.length > 0 && s.clipUrl.split('?')[0].endsWith(`clips/${s.clip}.mp4`)));
  assert.ok(resolved.steps.at(-1)!.sound!.oneShotUrl);

  // ── The reminder: one task on the day the brew ends ──
  const endsAt = new Date(Date.now() + 24 * 3600_000);
  const saved = await call('/:slug/reminder', { gardenId: 'g1', endsAt: endsAt.toISOString(), lang: 'he' });
  assert.equal(saved.status, 201);
  assert.equal(saved.body.saved, true);
  assert.equal(inserted.length, 1);
  const task = inserted[0];
  assert.deepEqual(
    [task.title, task.date, task.type, task.category, task.status, task.user_id, task.source_action],
    ['תה הקומפוסט מוכן', localTodayISO('Asia/Jerusalem', endsAt), 'maintenance', 'fertilizing', 'pending', 'u1', 'manual:compost-tea'],
  );
  assert.ok(/^מוכן בסביבות השעה \d\d:\d\d\./.test(task.notes) && task.notes.endsWith('/manuals/compost-tea'));

  for (const bad of [undefined, 'tomorrow', 12345, new Date(Date.now() - 3600_000).toISOString(), new Date(Date.now() + 30 * 3600_000).toISOString()]) {
    assert.deepEqual(await call('/:slug/reminder', { gardenId: 'g1', endsAt: bad }), { status: 400, body: { error: 'invalid_ends_at' } }, String(bad));
  }
  assert.deepEqual(
    await call('/:slug/reminder', { endsAt: endsAt.toISOString() }, 'garlic-spray'),
    { status: 400, body: { error: 'manual_has_no_reminder' } },
  );
  assert.equal((await call('/:slug/reminder', { endsAt: endsAt.toISOString() }, 'compost-tea', 'someone@example.com')).status, 404, 'a draft: admin only');
  assert.equal(inserted.length, 1);

  // ── The next brew: any day ──
  const date = addDaysISO(localTodayISO('Asia/Jerusalem'), 14);
  const next = await call('/:slug/schedule', { gardenId: 'g1', date, lang: 'he' });
  assert.equal(next.status, 201);
  assert.deepEqual(
    [inserted[1].title, inserted[1].date, inserted[1].type, inserted[1].category, inserted[1].notes, inserted[1].source_action],
    ['הכנת תה קומפוסט', date, 'maintenance', 'fertilizing', '/manuals/compost-tea', 'manual:compost-tea'],
  );

  const manuals = visibleManuals('admin@example.com');
  for (const title of ['תה קומפוסט', 'תשרית קומפוסט']) {
    assert.deepEqual(
      relatedContentForTask({ title }, visibleArticles('he'), manuals).slice(0, 2).map(x => x.url),
      ['/manuals/compost-tea', '/articles/compost-tea'],
      title,
    );
  }
  // With every manual visible, pest tasks still lead to the garlic spray
  assert.equal(
    relatedContentForTask({ title: 'כנימות על הוורדים', category: 'pest_control' }, visibleArticles('he'), manuals)[0].url,
    '/manuals/garlic-spray',
  );
  assert.ok(!visibleManuals(null).some(m => m.slug === 'compost-tea'), 'a draft: admin only');

  console.log('compostTeaManual (api): all assertions passed');
}

main().catch(err => { console.error(err); process.exit(1); });

export {};

/**
 * The nettle-ferment manual through the manuals router: the "is it ready?"
 * check of a started ferment, the done step's task and related content.
 * No DB or server: db.from is stubbed and the route handlers are called directly.
 *
 * Run with:
 *   cd packages/api && npx tsx src/tests/nettleFermentManual.test.ts
 */

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.ADMIN_EMAIL = 'admin@example.com';

import assert from 'assert';

const inserted: any[] = [];
let latitude: number | null = 32;

function query(table: string) {
  let row: any = null;
  const q: any = {
    select: () => q, eq: () => q, is: () => q, order: () => q, in: () => q, gte: () => q, lte: () => q,
    insert: (r: any) => { inserted.push(r); row = { id: `t${inserted.length}`, ...r }; return q; },
    maybeSingle: async () => ({
      data: table === 'gardens' ? { id: 'g1', timezone: 'Asia/Jerusalem', latitude, longitude: 35, location_region: null, location_name: 'Test' } : null,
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
  const { addDaysISO, localTodayISO, relatedContentForTask, searchContent, seasonOnDate } = await import('@gina-haya/shared');

  async function call(path: string, body: any, slug = 'nettle-ferment', email = 'admin@example.com') {
    const layer = (manualsRouter as any).stack.find((l: any) => l.route?.path === path && l.route.methods.post);
    const handler = layer.route.stack[layer.route.stack.length - 1].handle;
    let status = 200;
    let out: any;
    const res: any = { status: (s: number) => { status = s; return res; }, json: (b: any) => { out = b; return res; } };
    await handler({ params: { slug }, query: {}, body, user: { id: 'u1', email } }, res);
    return { status, body: out };
  }

  const manual = findManual('nettle-ferment')!;
  assert.equal(timingActivity(manual), null);
  assert.equal(calendarTarget(manual).activity, null);
  assert.equal(calendarTarget(manual).template?.offsetDays, 10);

  const resolved = resolveManual(manual);
  assert.ok(resolved.ambience!.musicUrls.length > 0);
  assert.ok(resolved.steps.every(s => s.sound!.layerUrls.length > 0 && s.clipUrl.split('?')[0].endsWith(`clips/${s.clip}.mp4`)));
  assert.ok(resolved.steps.at(-1)!.sound!.oneShotUrl);
  assert.equal(listManualsFor('admin@example.com').find(m => m.slug === 'nettle-ferment')!.extraTime!.he, '+1–3 שבועות תסיסה');

  // ── The check of a started ferment: the first day of the season's range ──
  const today = localTodayISO('Asia/Jerusalem');
  const first = seasonOnDate(32, today) === 'winter' ? 14 : 10;
  const saved = await call('/:slug/ferment-check', { gardenId: 'g1', startDate: today, lang: 'he' });
  assert.equal(saved.status, 201);
  assert.equal(saved.body.saved, true);
  assert.deepEqual(
    [inserted[0].title, inserted[0].date, inserted[0].type, inserted[0].category, inserted[0].status, inserted[0].user_id, inserted[0].source_action],
    ['בדיקת דשן הסרפד', addDaysISO(today, first), 'maintenance', 'fertilizing', 'pending', 'u1', 'manual:nettle-ferment'],
  );
  assert.ok(inserted[0].notes.endsWith('/manuals/nettle-ferment'));

  latitude = null;
  await call('/:slug/ferment-check', { gardenId: 'g1', startDate: today, lang: 'en' });
  assert.deepEqual([inserted[1].date, inserted[1].title], [addDaysISO(today, 10), 'Check the nettle brew'], 'no location: the earliest check');
  latitude = 32;

  for (const bad of [undefined, 'today', 5, addDaysISO(today, 3), addDaysISO(today, -200)]) {
    assert.deepEqual(await call('/:slug/ferment-check', { gardenId: 'g1', startDate: bad }), { status: 400, body: { error: 'invalid_start_date' } }, String(bad));
  }
  assert.deepEqual(
    await call('/:slug/ferment-check', { startDate: today }, 'compost-tea'),
    { status: 400, body: { error: 'manual_has_no_ferment' } },
  );
  assert.equal((await call('/:slug/ferment-check', { startDate: today }, 'nettle-ferment', 'someone@example.com')).status, 404, 'a draft: admin only');
  assert.equal(inserted.length, 2);

  // ── The done step's check: any day ──
  const date = addDaysISO(today, 10);
  const next = await call('/:slug/schedule', { gardenId: 'g1', date, lang: 'he' });
  assert.equal(next.status, 201);
  assert.deepEqual(
    [inserted[2].title, inserted[2].date, inserted[2].type, inserted[2].category, inserted[2].source_action],
    ['בדיקת דשן הסרפד', date, 'maintenance', 'fertilizing', 'manual:nettle-ferment'],
  );
  assert.ok(inserted[2].notes.endsWith('/manuals/nettle-ferment'));

  // ── Related content, with every manual visible ──
  const manuals = visibleManuals('admin@example.com');
  for (const title of ['סרפד', 'קומפרי', 'דשן נוזלי', 'תשרית סרפד', 'תשרית']) {
    assert.equal(relatedContentForTask({ title }, visibleArticles('he'), manuals)[0].url, '/manuals/nettle-ferment', title);
  }
  for (const title of ['תשרית קומפוסט', 'תה קומפוסט']) {
    assert.equal(relatedContentForTask({ title }, visibleArticles('he'), manuals)[0].url, '/manuals/compost-tea', title);
  }
  // the index keywords reach search
  assert.equal(searchContent('קומפרי', [...manuals, ...visibleArticles('he')])[0].url, '/manuals/nettle-ferment');
  assert.ok(!visibleManuals(null).some(m => m.slug === 'nettle-ferment'), 'a draft: admin only');

  console.log('nettleFermentManual (api): all assertions passed');
}

main().catch(err => { console.error(err); process.exit(1); });

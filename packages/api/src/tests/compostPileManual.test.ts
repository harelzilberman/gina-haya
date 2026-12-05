export {};

/**
 * The compost-pile manual through the manuals router: no day rule, and
 * scheduling books the three checks (+7, +21, +120 days) from the start date.
 * No DB or server: db.from is stubbed and the route handlers are called directly.
 *
 * Run with:
 *   cd packages/api && npx tsx src/tests/compostPileManual.test.ts
 */

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.ADMIN_EMAIL = 'admin@example.com';

import assert from 'assert';

const inserted: any[][] = [];

function query(table: string) {
  let rows: any[] | null = null;
  const q: any = {
    select: () => q, eq: () => q, in: () => q, is: () => q, order: () => q, gte: () => q, lte: () => q,
    insert: (r: any[]) => { inserted.push(r); rows = r.map((x, i) => ({ id: `t${i}`, ...x })); return q; },
    maybeSingle: async () => ({
      data: table === 'gardens' ? { id: 'g1', timezone: 'Asia/Jerusalem', latitude: 32, longitude: 35, location_region: null, location_name: 'Test' } : null,
      error: null,
    }),
    single: async () => ({ data: null, error: null }),
    then: (ok: any, fail: any) => Promise.resolve({ data: rows ?? [], error: null }).then(ok, fail),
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

  async function call(method: 'get' | 'post', path: string, req: { query?: any; body?: any }) {
    const layer = (manualsRouter as any).stack.find((l: any) => l.route?.path === path && l.route.methods[method]);
    const handler = layer.route.stack[layer.route.stack.length - 1].handle;
    let status = 200;
    let body: any;
    const res: any = { status: (s: number) => { status = s; return res; }, json: (b: any) => { body = b; return res; } };
    await handler({ params: { slug: 'compost-pile' }, query: {}, body: {}, user: { id: 'u1', email: 'admin@example.com' }, ...req }, res);
    return { status, body };
  }

  const manual = findManual('compost-pile')!;
  assert.equal(timingActivity(manual), null);
  assert.equal(calendarTarget(manual).activity, null);
  assert.equal(calendarTarget(manual).plan?.tasks.length, 3);

  const resolved = resolveManual(manual);
  assert.ok(resolved.ambience!.musicUrls.length > 0);
  assert.ok(resolved.steps.every(s => s.sound!.layerUrls.length > 0 && s.clipUrl.split('?')[0].endsWith(`clips/${s.clip}.mp4`)));
  assert.ok(resolved.steps.at(-1)!.sound!.oneShotUrl);

  const today = localTodayISO('Asia/Jerusalem');
  const start = addDaysISO(today, 1);
  const saved = await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: start, lang: 'he' } });
  assert.equal(saved.status, 201);
  assert.equal(saved.body.tasks.length, 3);
  assert.deepEqual(inserted[0].map(r => [r.title, r.date, r.type, r.category, r.source_action, r.notes]), [
    ['בדיקת חום ולחות בערימה', addDaysISO(start, 7), 'maintenance', 'composting', 'manual:compost-pile', '/manuals/compost-pile'],
    ['בדיקת חום ולחות בערימה', addDaysISO(start, 21), 'maintenance', 'composting', 'manual:compost-pile', '/manuals/compost-pile'],
    ['בדיקה: האם הקומפוסט מוכן?', addDaysISO(start, 120), 'maintenance', 'composting', 'manual:compost-pile', '/manuals/compost-pile'],
  ]);

  const past = await call('post', '/:slug/schedule', { body: { gardenId: 'g1', date: addDaysISO(today, -1) } });
  assert.equal(past.status, 400);
  assert.equal(inserted.length, 1);

  const manuals = visibleManuals('admin@example.com');
  for (const title of ['ערימת קומפוסט', 'לבנות קומפוסט', '502', '507', 'פרפרטי קומפוסט']) {
    assert.equal(relatedContentForTask({ title }, visibleArticles('he'), manuals)[0]?.url, '/manuals/compost-pile', title);
  }
  assert.ok(!visibleManuals(null).some(m => m.slug === 'compost-pile'), 'a draft: admin only');

  console.log('compostPileManual (api): all assertions passed');
}

main().catch(err => { console.error(err); process.exit(1); });

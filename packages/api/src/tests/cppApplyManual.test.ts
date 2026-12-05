/**
 * The cpp-apply manual through the manuals router: the CPP timing, the day
 * check, the 21-day spacing, the calendar task and related content.
 * No DB or server: db.from is stubbed and the route handlers are called directly.
 *
 * Run with:
 *   cd packages/api && npx tsx src/tests/cppApplyManual.test.ts
 */

process.env.SUPABASE_URL = 'http://127.0.0.1:9';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';
process.env.ADMIN_EMAIL = 'admin@example.com';

import assert from 'assert';

const inserted: any[] = [];
let prepTasks: any[] = [];

let prepFilter = '';

function query(table: string) {
  let row: any = null;
  const q: any = {
    select: () => q, eq: () => q, or: (f: string) => { prepFilter = f; return q; }, is: () => q, order: () => q, in: () => q, gte: () => q, lte: () => q,
    insert: (r: any) => { inserted.push(r); row = { id: `t${inserted.length}`, ...r }; return q; },
    maybeSingle: async () => ({
      data: table === 'gardens' ? { id: 'g1', timezone: 'Asia/Jerusalem', latitude: 32, longitude: 35, location_region: null, location_name: 'Test' } : null,
      error: null,
    }),
    single: async () => ({ data: row, error: null }),
    then: (ok: any, fail: any) => Promise.resolve({ data: table === 'garden_tasks' ? prepTasks : [], error: null }).then(ok, fail),
  };
  return q;
}

async function main() {
  const { db } = await import('../db/client');
  (db as any).from = query;
  const { manualsRouter } = await import('../routes/manuals');
  const { calendarTarget, timingActivity, findManual, resolveManual, listManualsFor } = await import('../services/manuals');
  const { visibleManuals, visibleArticles } = await import('../services/content');
  const { addDaysISO, localTodayISO, relatedContentForTask } = await import('@gina-haya/shared');

  async function call(method: 'get' | 'post', route: string, input: any, email = 'admin@example.com') {
    const layer = (manualsRouter as any).stack.find((l: any) => l.route?.path === route && l.route.methods[method]);
    const handler = layer.route.stack[layer.route.stack.length - 1].handle;
    let status = 200;
    let out: any;
    const res: any = { status: (s: number) => { status = s; return res; }, json: (b: any) => { out = b; return res; } };
    await handler({ params: { slug: 'cpp-apply' }, query: method === 'get' ? input : {}, body: method === 'post' ? input : {}, user: { id: 'u1', email } }, res);
    return { status, body: out };
  }

  const manual = findManual('cpp-apply')!;
  assert.equal(timingActivity(manual), 'CPP');
  assert.equal(calendarTarget(manual).activity, 'CPP');
  assert.equal(calendarTarget(manual).template, null);

  const resolved = resolveManual(manual);
  assert.ok(resolved.ambience!.musicUrls.length > 0);
  assert.ok(resolved.steps.every(s => s.sound!.layerUrls.length > 0 && s.clipUrl.split('?')[0].endsWith(`clips/${s.clip}.mp4`)));
  assert.ok(resolved.steps.at(-1)!.sound!.oneShotUrl);
  assert.equal(listManualsFor('admin@example.com').find(m => m.slug === 'cpp-apply')!.prepCode, 'CPP');

  // ── Timing: CPP, with the day's hours ──
  const today = localTodayISO('Asia/Jerusalem');
  const timing = await call('get', '/:slug/timing', { gardenId: 'g1' });
  assert.equal(timing.status, 200);
  assert.equal(timing.body.prepCode, 'CPP');
  assert.ok(timing.body.today.hours.afternoon, 'afternoon hours');
  assert.equal((await call('get', '/:slug/timing', {}, 'someone@example.com')).status, 404, 'a draft: admin only');

  // ── The calendar task: a BD prep, with the hours in its notes ──
  const date = addDaysISO(today, 3);
  const saved = await call('post', '/:slug/schedule', { gardenId: 'g1', date, lang: 'he', force: true });
  assert.equal(saved.status, 201);
  assert.deepEqual(
    [inserted[0].title, inserted[0].date, inserted[0].type, inserted[0].category, inserted[0].source_action],
    ['יישום קומפוסט בור פרה (CPP)', date, 'biodynamic', 'bd_prep', 'manual:cpp-apply'],
  );
  assert.ok(inserted[0].notes.startsWith('מומלץ אחר הצהריים'));
  assert.ok(inserted[0].notes.endsWith('/manuals/cpp-apply'));

  // ── 21 days between CPPs: planning mode, never overridable ──
  prepTasks = [{ id: 'p1', title: 'יישום קומפוסט בור פרה (CPP)', date: addDaysISO(date, -20), source_action: 'manual:cpp-apply', status: 'pending' }];
  const blocked = await call('post', '/:slug/schedule', { gardenId: 'g1', date, lang: 'he', force: true });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.error, 'prep_cooldown');
  assert.equal(blocked.body.earliestAllowedDate, addDaysISO(date, 1));
  assert.equal(inserted.length, 1);
  // CPP tasks of any type count (Chupchu's are "custom"); other custom tasks don't
  assert.ok(prepFilter.includes('type.eq.biodynamic') && prepFilter.includes('title.ilike.%בור פרה%') && prepFilter.includes('source_action.eq.manual:cpp-apply'));
  prepTasks = [{ id: 'p2', title: 'קומפוסט חבית בערוגות', date: addDaysISO(date, -5), type: 'custom', source_action: null, status: 'pending' }];
  assert.equal((await call('post', '/:slug/schedule', { gardenId: 'g1', date, lang: 'he', force: true })).body.error, 'prep_cooldown');
  prepTasks = [{ id: 'p3', title: 'להזמין פרפרט 500', date: addDaysISO(date, -1), type: 'custom', source_action: null, status: 'pending' }];
  assert.equal((await call('post', '/:slug/schedule', { gardenId: 'g1', date, lang: 'he', force: true })).status, 201);
  prepTasks = [];

  // ── Related content, with every manual visible ──
  const manuals = visibleManuals('admin@example.com');
  for (const title of ['CPP', 'בור פרה', 'קומפוסט חבית']) {
    for (const lang of ['he', 'en'] as const) {
      assert.equal(relatedContentForTask({ title }, visibleArticles(lang), manuals)[0].url, '/manuals/cpp-apply', title);
    }
  }
  assert.ok(!visibleManuals(null).some(m => m.slug === 'cpp-apply'), 'a draft: admin only');

  console.log('cppApplyManual (api): all assertions passed');
}

main().catch(err => { console.error(err); process.exit(1); });

/**
 * The compost-pile manual: the real JSON, computeCompostRatio, the prep
 * positions, the pile-check rules, the calendar tasks and related content.
 * Run with: npx tsx packages/shared/__tests__/compostPile.test.ts
 */
import assert from 'assert';
import manualJson from '../data/manuals/compost-pile.json';
import manualsIndex from '../data/manuals/index.json';
import sounds from '../data/manuals/sounds.json';
import bd500 from '../data/manuals/bd500.json';
import bedPrep from '../data/manuals/bed-prep.json';
import garlicSpray from '../data/manuals/garlic-spray.json';
import bd501 from '../data/manuals/bd501.json';
import sowing from '../data/manuals/sowing-calendar.json';
import transplanting from '../data/manuals/transplanting.json';
import articlesData from '../data/articles.json';
import cropJson from '../data/crops.json';
import { computeCompostRatio, clampCompostRatio } from '../src/utils/compostRatio';
import { evaluateSoilTest, soilTestRuleMatches } from '../src/utils/soilTest';
import { buildTreatmentPlan, treatmentPlanRows } from '../src/utils/treatmentPlan';
import { manualWidgetsOfType, stepWidgets } from '../src/utils/manualWidgets';
import { isContentTag } from '../src/constants/contentTags';
import { articleToContentItem, manualToContentItem, relatedContentForTask, searchContent, type ArticleSource } from '../src/utils/contentMatch';
import { cropMatchTerms, type CropData } from '../src/utils/crops';
import type {
  Manual, ManualCompostDiagnoseWidget, ManualCompostRatioCalculatorWidget, ManualPrepPlacementWidget,
} from '../src/types/manual';

const manual = manualJson as unknown as Manual;
const ratio = manualWidgetsOfType(manual, 'calculator')[0] as ManualCompostRatioCalculatorWidget;
const placement: ManualPrepPlacementWidget = manualWidgetsOfType(manual, 'prepPlacement')[0];
const check: ManualCompostDiagnoseWidget = manualWidgetsOfType(manual, 'compostDiagnose')[0];

// ── The manual ──────────────────────────────────────────────────────────────
const IDS = ['gather', 'place', 'ratio', 'layers', 'preps', 'cover', 'check', 'done'];
assert.deepEqual(manual.steps.map(s => s.id), IDS);
assert.deepEqual(manual.steps.map(s => s.clip), IDS.map(id => `compost-${id}`));
assert.equal(manual.needsReview, true);
assert.equal(manual.category, 'compost');
assert.equal(manual.estimatedMinutes, 180);
assert.equal(manual.prepCode, undefined, 'no cooldown, no moon rule');
assert.deepEqual(manual.tags, ['compost', 'soil']);
assert.ok(manual.tags.every(isContentTag));
assert.equal(manual.title.he, 'בניית ערימת קומפוסט ביודינמית');
assert.ok(manual.review!.notes.includes('VALUES TO REVIEW') && manual.review!.sources.length > 0);

const entry = manualsIndex.find(m => m.slug === 'compost-pile')!;
assert.deepEqual(entry.tags, manual.tags);
assert.deepEqual(entry.title, manual.title);
assert.equal(entry.category, manual.category);
assert.equal(entry.stepCount, manual.steps.length);
assert.equal(entry.estimatedMinutes, manual.estimatedMinutes);
assert.equal(new Set(manualsIndex.map(m => m.order)).size, manualsIndex.length, 'unique order');

assert.equal(manual.ambience!.music, 'music-bed');
assert.deepEqual(manual.steps.map(s => s.sound!.layer), [
  'birds-morning', 'birds-morning', 'compost-fork', 'compost-fork', 'water-stir', 'straw-rustle', 'birds-morning', 'bees-garden',
]);
assert.ok(manual.steps.every(s => Object.keys(sounds).includes(s.sound!.layer!)));
assert.deepEqual(manual.steps.map(s => s.sound!.oneShot ?? null), [null, null, null, null, null, null, null, 'chime']);

for (const s of manual.steps) {
  for (const text of [s.title, s.chupchuLine, ...(s.body ? [s.body] : [])]) assert.ok(text.he && text.en, s.id);
}
assert.ok(!/ץ'ופ|צופצו|צ׳ופצ׳ו/.test(JSON.stringify(manual)), "Chupchu spelled צ'ופצ'ו (medial צ)");
assert.ok(manual.steps.at(-1)!.chupchuLine.he.endsWith("צ'יפ ✦"));
const equipment = manualWidgetsOfType(manual, 'equipment')[0].items;
assert.equal(equipment.length, 10);
for (const he of ['דלי עם ליטר מים פושרים לערבוב 507', 'מרסס ידני או מטאטא קטן לפיזור 507']) assert.ok(equipment.some(i => i.text.he === he), he);

// The standard sprayer warning (garlic-spray's wording) where 507 is sprayed
const standard = (garlicSpray as unknown as Manual).steps.find(s => s.id === 'spray')!.warning;
assert.deepEqual(manual.steps.find(s => s.id === 'preps')!.warning, standard);
// No synthetic chemicals recommended anywhere outside that warning
const advice = JSON.stringify(manual.steps.map(s => [s.title, s.chupchuLine, s.body, stepWidgets(s)]));
for (const bad of ['דשן כימי', 'קוטל', 'herbicide', 'insecticide', 'pesticide', 'NPK']) assert.ok(!advice.includes(bad), bad);

// ── Widgets per step ────────────────────────────────────────────────────────
const widgetsOf = (id: string) => stepWidgets(manual.steps.find(s => s.id === id)!).map(w => w.type);
assert.deepEqual(widgetsOf('preps'), ['prepPlacement', 'timer']);
assert.deepEqual(widgetsOf('check'), ['compostDiagnose', 'articleLink']);
assert.deepEqual(widgetsOf('done'), ['addToCalendar']);
const timer = manualWidgetsOfType(manual, 'timer')[0];
assert.equal(timer.durationSec, 900);
assert.equal(timer.alternateEverySec, undefined, 'no direction alternation');
assert.equal(timer.label!.he, 'ערבוב 507');
assert.ok(timer.doneText, "not the default 'a full hour' message");
const link = manualWidgetsOfType(manual, 'articleLink')[0];
assert.equal(link.slug, 'compost-dont');
assert.ok(articlesData.some(a => a.id === link.slug));

// ── computeCompostRatio ─────────────────────────────────────────────────────
{
  const p = ratio.params;
  assert.equal(ratio.kind, 'compost-ratio');
  assert.deepEqual([p.minRatio, p.maxRatio, p.defaultRatio, p.wheelbarrowLiters, p.litersPerM3], [2, 3, 2.5, 80, 1000]);
  assert.ok(p.notes);
  assert.equal((p.maxRatio - p.minRatio) % p.ratioStep, 0, 'the slider reaches both ends');

  const cube = { lengthM: 1, widthM: 1, heightM: 1 };
  assert.deepEqual(computeCompostRatio(cube, 2.5, p), {
    totalLiters: 1000, greenLiters: 286, brownLiters: 714, greenWheelbarrows: 4, brownWheelbarrows: 9, brownPerGreen: 2.5, belowMinimum: false,
  });
  assert.deepEqual([computeCompostRatio(cube, 2, p).greenLiters, computeCompostRatio(cube, 2, p).brownLiters], [333, 667]);
  assert.deepEqual([computeCompostRatio(cube, 3, p).greenLiters, computeCompostRatio(cube, 3, p).brownLiters], [250, 750]);
  const big = computeCompostRatio({ lengthM: 2, widthM: 1.5, heightM: 1.2 }, 2.5, p);
  assert.deepEqual([big.totalLiters, big.greenLiters, big.brownLiters, big.greenWheelbarrows, big.brownWheelbarrows], [3600, 1029, 2571, 13, 33]);
  // exact multiples don't add a wheelbarrow: 960 L at 1:2 → 320 + 640 L = 4 + 8
  const exact = computeCompostRatio({ lengthM: 1.2, widthM: 1, heightM: 0.8 }, 2, p);
  assert.deepEqual([exact.greenWheelbarrows, exact.brownWheelbarrows], [4, 8]);

  // the ratio is clamped to 1:2–1:3; missing → 1:2.5
  assert.equal(computeCompostRatio(cube, 10, p).brownPerGreen, 3);
  assert.equal(computeCompostRatio(cube, 1, p).brownPerGreen, 2);
  assert.equal(computeCompostRatio(cube, null, p).brownPerGreen, 2.5);
  assert.equal(clampCompostRatio(NaN, p), 2.5);

  // below 1 × 1 m or about 1 m high: still calculated, but flagged
  for (const small of [{ ...cube, lengthM: 0.8 }, { ...cube, widthM: 0.9 }, { ...cube, heightM: 0.5 }]) {
    const r = computeCompostRatio(small, 2.5, p);
    assert.ok(r.belowMinimum && r.totalLiters > 0, JSON.stringify(small));
  }
  assert.equal(computeCompostRatio({ lengthM: 3, widthM: 2, heightM: 1.5 }, 2.5, p).belowMinimum, false);
  // nothing entered → nothing to bring, no warning
  for (const empty of [{}, { lengthM: 1, widthM: 1 }, { ...cube, lengthM: -2 }, { ...cube, widthM: NaN }]) {
    const r = computeCompostRatio(empty, 2.5, p);
    assert.deepEqual([r.totalLiters, r.greenWheelbarrows, r.brownWheelbarrows, r.belowMinimum], [0, 0, 0, false]);
  }
}

// ── Prep positions ──────────────────────────────────────────────────────────
assert.deepEqual(placement.items.map(i => [i.code, i.name.he, i.method]), [
  ['502', 'אכילאה', 'hole'], ['503', 'קמומיל', 'hole'], ['504', 'סרפד', 'hole'],
  ['505', 'קליפת אלון', 'hole'], ['506', 'שן הארי', 'hole'], ['507', 'ולריאנה', 'spray'],
]);
for (const a of placement.items) {
  assert.ok(a.name.en && a.x > 0 && a.x < 100 && a.y > 0 && a.y < 100, a.code);
  // in the diagram's 100 × 68 view, markers (radius 8) must not overlap
  for (const b of placement.items) {
    if (a !== b) assert.ok(Math.hypot(a.x - b.x, (a.y - b.y) * 0.68) > 16, `${a.code} / ${b.code}`);
  }
}
assert.ok(placement.methodNotes.hole.he && placement.methodNotes.spray.he && placement.notes);

// ── Pile check ──────────────────────────────────────────────────────────────
assert.deepEqual(check.questions.map(q => [q.id, q.options.map(o => o.label.he)]), [
  ['temperature', ['חם מאוד בפנים', 'פושר', 'קר']],
  ['smell', ['ריח יער', 'ריח רקוב או אמוניה']],
  ['moisture', ['כמו ספוג סחוט', 'יבש', 'רטוב ונוטף']],
]);
const run = (temperature: string, smell: string, moisture: string) => evaluateSoilTest(check, { temperature, smell, moisture });
const matched = (t: string, s: string, m: string) => run(t, s, m).matched.map(r => r.id);
assert.equal(evaluateSoilTest(check, { temperature: 'cold' }).complete, false);
assert.deepEqual(run('hot', 'forest', 'sponge').advice.map(a => a.he), ['הערימה בריאה. תנו לה זמן.']);
assert.deepEqual(matched('warm', 'forest', 'sponge'), []);
assert.deepEqual(run('cold', 'forest', 'sponge').advice.map(a => a.he), ['חסר חומר ירוק או מים: הוסיפו ירוק והרטיבו']);
assert.deepEqual(run('hot', 'rotten', 'sponge').advice.map(a => a.he), ['יותר מדי ירוק או מים: הוסיפו חומר חום ופתחו לאוורור']);
assert.deepEqual(matched('hot', 'forest', 'dripping'), ['too-wet']);
assert.deepEqual(matched('hot', 'rotten', 'dripping'), ['too-wet'], 'smell and dripping: one piece of advice');
assert.deepEqual(run('hot', 'forest', 'dry').advice.map(a => a.he), ['הרטיבו בהדרגה בזמן שאתם מוסיפים שכבות']);
assert.deepEqual(matched('cold', 'forest', 'dry'), ['cold', 'dry']);
assert.deepEqual(matched('warm', 'rotten', 'dry'), ['too-wet', 'dry']);
// a cold pile that is wet or smells rotten is never told to add green and water
for (const smell of ['forest', 'rotten']) assert.ok(!matched('cold', smell, 'dripping').includes('cold'));
assert.ok(!matched('cold', 'rotten', 'sponge').includes('cold'));
// every combination gets some advice
for (const t of check.questions[0].options) for (const s of check.questions[1].options) for (const m of check.questions[2].options) {
  assert.ok(run(t.id, s.id, m.id).advice.length > 0);
}
// match: 'any' needs one condition; the default needs all
assert.ok(soilTestRuleMatches({ id: 'x', match: 'any', when: { a: ['1'], b: ['2'] }, advice: { he: 'א', en: 'a' } }, { b: '2' }));
assert.ok(!soilTestRuleMatches({ id: 'x', when: { a: ['1'], b: ['2'] }, advice: { he: 'א', en: 'a' } }, { b: '2' }));
assert.ok(!soilTestRuleMatches({ id: 'x', match: 'any', when: {}, advice: { he: 'א', en: 'a' } }, { b: '2' }));

// ── Calendar tasks: +7, +21 and +120 days ───────────────────────────────────
{
  const calendar = manualWidgetsOfType(manual, 'addToCalendar')[0];
  assert.ok(!calendar.prepCode && !calendar.task && !calendar.cropActivity);
  assert.deepEqual(buildTreatmentPlan(calendar.tasks!, '2026-12-05').map(e => [e.date, e.template.title.he]), [
    ['2026-12-12', 'בדיקת חום ולחות בערימה'],
    ['2026-12-26', 'בדיקת חום ולחות בערימה'],
    ['2027-04-04', 'בדיקה: האם הקומפוסט מוכן?'],
  ]);
  const rows = treatmentPlanRows(calendar.tasks!, '2026-12-05', 'he', { link: '/manuals/compost-pile' });
  assert.ok(rows.every(r => r.category === 'composting' && r.type === 'maintenance' && r.notes === '/manuals/compost-pile'));
}

// ── Related content ─────────────────────────────────────────────────────────
const articles = (articlesData as Array<ArticleSource & { comingSoon?: boolean }>).filter(a => !a.comingSoon).map(articleToContentItem);
const terms = cropMatchTerms((cropJson as unknown as CropData).crops);
const manuals = [bd500, bedPrep, garlicSpray, bd501, sowing, transplanting, manualJson]
  .map(m => manualToContentItem(m as unknown as Manual, null, terms));
const related = (title: string, extra: Record<string, string> = {}) =>
  relatedContentForTask({ title, type: 'custom', category: 'general', ...extra }, articles, manuals);
const top = (title: string, extra: Record<string, string> = {}) => { const r = related(title, extra)[0]; return r ? `${r.type}:${r.slug}` : 'nothing'; };
const dbg = (title: string) => `${title}: ${related(title).map(x => `${x.slug}:${x.score}`).join(', ')}`;

for (const title of [
  'ערימת קומפוסט', 'לבנות קומפוסט', '502', '507', 'פרפרטי קומפוסט',
  'לבנות ערימת קומפוסט', 'להכניס את 507 לערימה', 'פרפרט 505', 'Build a compost pile',
]) {
  assert.equal(top(title), 'manual:compost-pile', dbg(title));
}
assert.equal(top('ערימת קומפוסט', { category: 'composting' }), 'manual:compost-pile');
assert.equal(top('בדיקת חום ולחות בערימה', { category: 'composting', source_action: 'manual:compost-pile' }), 'manual:compost-pile');
assert.equal(searchContent('פרפרטי קומפוסט', [...manuals, ...articles])[0]?.slug, 'compost-pile');
// Other guides keep their tasks
assert.equal(top('להכין ערוגה חדשה'), 'manual:bed-prep');
assert.equal(top('פרפרט 500', { category: 'bd_prep', type: 'biodynamic', source_action: 'prep500' }), 'manual:bd500');
assert.equal(top('פרפרט 501', { category: 'bd_prep', type: 'biodynamic', source_action: 'prep501' }), 'manual:bd501');
assert.equal(top('תרסיס שום'), 'manual:garlic-spray');
// A viewer who cannot see the draft gets the article of the same topic
assert.equal(
  relatedContentForTask({ title: 'ערימת קומפוסט' }, articles, manuals.filter(m => m.slug !== 'compost-pile'))[0]?.slug,
  'compost-pile',
);

console.log('compostPile: all assertions passed');

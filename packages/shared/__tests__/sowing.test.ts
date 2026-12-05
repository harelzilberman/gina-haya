/**
 * Sowing manual: the crop list, crop search, the SOWING day check, the crop's
 * calendar tasks and related content.
 * Run with: npx tsx packages/shared/__tests__/sowing.test.ts
 */
import assert from 'assert';
import cropJson from '../data/crops.json';
import manualsIndex from '../data/manuals/index.json';
import sounds from '../data/manuals/sounds.json';
import sowing from '../data/manuals/sowing-calendar.json';
import bd500 from '../data/manuals/bd500.json';
import bedPrep from '../data/manuals/bed-prep.json';
import garlicSpray from '../data/manuals/garlic-spray.json';
import bd501 from '../data/manuals/bd501.json';
import articlesData from '../data/articles.json';
import { PLANT_TABLE } from '../../web/src/data/plantTable';
import {
  cropMatchTerms, cropSowingMonths, findCrop, fmtRange, isCropInSeason, resolveCropTasks, searchCrops,
  type CropData,
} from '../src/utils/crops';
import {
  decideManualSchedule, evaluatePrepDay, isActivityAstroWindow, isSowingDay, suggestPrepDates, templateDefaultDate,
  type PrepDayInput,
} from '../src/utils/prepDayCheck';
import { activityNeedsCrop, isManualActivityCode, isPrepCode, MANUAL_ACTIVITY_LABELS } from '../src/constants/manualActivities';
import { treatmentPlanRows } from '../src/utils/treatmentPlan';
import { manualWidgetsOfType, stepWidgets } from '../src/utils/manualWidgets';
import { articleToContentItem, manualToContentItem, relatedContentForTask, type ArticleSource } from '../src/utils/contentMatch';
import type { Manual } from '../src/types/manual';

const data = cropJson as unknown as CropData;
const crops = data.crops;
const manual = sowing as unknown as Manual;
const crop = (id: string) => { const c = findCrop(crops, id); assert.ok(c, `crop ${id}`); return c!; };

// ── crops.json ──────────────────────────────────────────────────────────────
assert.equal(data.needsReview, true);
assert.ok(data.notes.includes('VALUES TO REVIEW') && data.sources.length > 0);
assert.ok(crops.length >= 30, `at least 30 crops, got ${crops.length}`);
assert.equal(new Set(crops.map(c => c.id)).size, crops.length, 'unique ids');
for (const c of crops) {
  assert.ok(c.name.he && c.name.en, c.id);
  assert.ok(['root', 'leaf', 'flower', 'fruit'].includes(c.element), c.id);
  assert.ok(c.depthCm.min >= 0 && c.depthCm.max >= c.depthCm.min && c.depthCm.max > 0, `${c.id} depth`);
  assert.ok(c.spacingCm.inRow > 0 && c.spacingCm.betweenRows > 0, `${c.id} spacing`);
  assert.ok(c.germinationDays.min >= 1 && c.germinationDays.max >= c.germinationDays.min, `${c.id} germination`);
  assert.ok(['direct', 'transplant', 'both'].includes(c.method), `${c.id} method`);
  assert.ok(c.sowingMonths.length > 0 && c.sowingMonths.every(m => Number.isInteger(m) && m >= 1 && m <= 12), `${c.id} months`);
}
// The examples named in the manual's first step have the element it says
for (const [element, ids] of Object.entries({
  root: ['carrot', 'beetroot', 'daikon', 'onion', 'potato'],
  leaf: ['lettuce', 'spinach', 'cabbage', 'parsley', 'basil'],
  flower: ['sunflower', 'broccoli', 'cauliflower'],
  fruit: ['tomato', 'cucumber', 'bell-pepper', 'zucchini', 'beans', 'strawberry'],
})) {
  for (const id of ids) assert.equal(crop(id).element, element, id);
}

// Linked to the app's plant table: the copied values stay equal
const MONTHS_HE = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
const ESTIMATED_GERMINATION = ['sweet-potato', 'strawberry', 'artichoke'];
const ELEMENT_DIFFERS = ['basil', 'broccoli', 'cauliflower'];
assert.ok(crops.filter(c => c.plantTable).length >= 30, 'most crops link to the plant table');
for (const c of crops.filter(x => x.plantTable)) {
  const p = PLANT_TABLE.find(t => t.nameEn === c.plantTable);
  assert.ok(p, `${c.id}: plant table entry ${c.plantTable}`);
  assert.deepEqual(c.spacingCm, { inRow: p!.spacingCm, betweenRows: p!.rowSpacingCm }, `${c.id} spacing`);
  assert.deepEqual(c.sowingMonths, p!.plantingMonths.map(m => MONTHS_HE.indexOf(m) + 1).sort((a, b) => a - b), `${c.id} months`);
  if (!ESTIMATED_GERMINATION.includes(c.id)) {
    const g = p!.germinationDays!.split('-').map(Number);
    assert.deepEqual(c.germinationDays, { min: g[0], max: g[g.length - 1] }, `${c.id} germination`);
  }
  if (!ELEMENT_DIFFERS.includes(c.id)) assert.equal(c.element, p!.bdDayType, `${c.id} element`);
}

// ── Search ──────────────────────────────────────────────────────────────────
const first = (q: string) => searchCrops(crops, q)[0]?.id;
assert.equal(searchCrops(crops, '').length, crops.length);
assert.equal(first('עגבנייה'), 'tomato');
assert.equal(first('עגבניה'), 'tomato', 'one yod or two');
assert.equal(first('עַגְבָנִיָּה'), 'tomato', 'niqqud');
assert.equal(first('העגבניה'), 'tomato', 'leading ה');
assert.equal(first('עגבנ'), 'tomato', 'half-typed');
assert.equal(first('שעו'), 'beans', 'a word starting with a prefix letter is not stripped');
assert.equal(first('שום'), 'garlic', 'final mem');
assert.equal(first('TOMA'), 'tomato');
assert.equal(first('cilantro'), 'coriander', 'alias');
assert.ok(searchCrops(crops, 'פלפל').map(c => c.id).includes('hot-pepper'));
assert.deepEqual(searchCrops(crops, 'זזזז'), []);

// ── Season (hemisphere-aware) and formatting ────────────────────────────────
assert.deepEqual(cropSowingMonths({ sowingMonths: [3, 4, 9] }, 'south'), [3, 9, 10]);
assert.deepEqual(cropSowingMonths({ sowingMonths: [7, 12] }, 'south'), [1, 6]);
assert.ok(isCropInSeason(crop('tomato'), '2027-04-10'));
assert.ok(!isCropInSeason(crop('tomato'), '2026-12-10'));
assert.ok(isCropInSeason(crop('tomato'), '2026-10-10', 'south'));
assert.equal(fmtRange({ min: 5, max: 6 }), '5–6');
assert.equal(fmtRange({ min: 7, max: 7 }), '7');

// ── SOWING day check ────────────────────────────────────────────────────────
assert.ok(isManualActivityCode('SOWING') && !isPrepCode('SOWING') && activityNeedsCrop('SOWING'));
assert.ok(!activityNeedsCrop('SOIL_WORK') && !activityNeedsCrop('BD500'));
assert.equal(MANUAL_ACTIVITY_LABELS.SOWING.he, 'זריעה');

const day = (date: string, over: Partial<PrepDayInput> = {}): PrepDayInput => ({
  date, dayType: 'root', ascendingDescending: 'ascending', nodeActive: false, perigeeActive: false,
  prep500Recommended: false, prep501Recommended: false, ...over,
});
assert.ok(isSowingDay(day('2026-12-10'), 'root'));
assert.ok(isSowingDay(day('2026-12-10', { ascendingDescending: 'descending' }), 'root'), 'descending is allowed');
assert.ok(!isSowingDay(day('2026-12-10'), 'fruit'), 'another element');
assert.ok(!isSowingDay(day('2026-12-10', { nodeActive: true }), 'root'), 'node');
assert.ok(!isSowingDay(day('2026-12-10', { nodeBlackoutToday: true }), 'root'), 'node window spilling into the day');
assert.ok(!isSowingDay(day('2026-12-10', { perigeeActive: true }), 'root'), 'perigee');
assert.ok(!isSowingDay(day('2026-12-10'), undefined), 'no crop');
assert.ok(!isActivityAstroWindow('SOWING', day('2026-12-10')), 'no context');

{
  const up = evaluatePrepDay('SOWING', '2026-12-10', day('2026-12-10'), [], 'today', { element: 'root' });
  assert.ok(up.good && up.calendarRecommended && up.cooldownOk);
  assert.ok(up.reasons.every(r => r.he.endsWith('✓')));
  assert.ok(up.reasons.some(r => r.he.includes('מומלץ')));
  const down = evaluatePrepDay('SOWING', '2026-12-10', day('2026-12-10', { ascendingDescending: 'descending' }), [], 'date', { element: 'root' });
  assert.ok(down.good && !down.calendarRecommended);
  assert.ok(down.reasons.every(r => r.he.endsWith('✓')), 'descending is not a problem');
  const wrong = evaluatePrepDay('SOWING', '2026-12-10', day('2026-12-10', { dayType: 'leaf' }), [], 'date', { element: 'fruit' });
  assert.ok(!wrong.good && !wrong.calendarRecommended);
  assert.equal(wrong.reasons[0].he, 'זה יום עלה — הגידול הזה מחכה ליום פרי.');
  assert.ok(!evaluatePrepDay('SOWING', '2026-12-10', undefined, [], 'date', { element: 'root' }).good, 'no calendar data');
  // A BD 500 history never blocks sowing
  assert.ok(evaluatePrepDay('SOWING', '2026-12-10', day('2026-12-10'), [{ prepCode: 'BD500', date: '2026-12-10', source: 'applied' }], 'date', { element: 'root' }).good);
}

const week: PrepDayInput[] = [
  day('2026-12-05', { dayType: 'leaf' }),
  day('2026-12-06', { nodeActive: true }),
  day('2026-12-07', { perigeeActive: true }),
  day('2026-12-08', { ascendingDescending: 'descending' }),
  day('2026-12-09', { dayType: 'fruit' }),
  day('2026-12-10'),
];
assert.equal(templateDefaultDate({ offsetDays: 0, activityCode: 'SOWING' }, '2026-12-05', week, [], { element: 'root' }), '2026-12-08');
assert.equal(templateDefaultDate({ offsetDays: 0, activityCode: 'SOWING' }, '2026-12-05', week, [], { element: 'fruit' }), '2026-12-09');
assert.deepEqual(suggestPrepDates('SOWING', '2026-12-06', '2026-12-05', week, [], 3, { element: 'root' }), ['2026-12-08', '2026-12-10']);
{
  const bad = decideManualSchedule({ prep: 'SOWING', date: '2026-12-05', today: '2026-12-05', days: week, history: [], element: 'root' });
  assert.equal(bad.kind, 'notGoodDay');
  if (bad.kind === 'notGoodDay') {
    assert.ok(bad.warning.he.includes('לזריעה'));
    assert.deepEqual(bad.suggestedDates, ['2026-12-08', '2026-12-10']);
    assert.ok(bad.reasons.length > 0 && bad.reasons.every(r => !r.he.endsWith('✓')));
  }
  assert.equal(decideManualSchedule({ prep: 'SOWING', date: '2026-12-10', today: '2026-12-05', days: week, history: [], element: 'root' }).kind, 'ok');
  assert.deepEqual(decideManualSchedule({ prep: 'SOWING', date: '2026-12-05', today: '2026-12-05', days: week, history: [], element: 'root', force: true }), { kind: 'ok', forced: true });
}

// ── The manual ──────────────────────────────────────────────────────────────
assert.deepEqual(manual.steps.map(s => s.id), ['days', 'choose', 'seeds', 'depth', 'sow', 'done']);
assert.deepEqual(manual.steps.map(s => s.clip), manual.steps.map(s => `sowing-${s.id}`));
assert.equal(manual.needsReview, true);
assert.equal(manual.category, 'sowing');
assert.equal(manual.estimatedMinutes, 45);
const entry = manualsIndex.find(m => m.slug === 'sowing-calendar')!;
assert.deepEqual(entry.tags, manual.tags);
assert.deepEqual(entry.title, manual.title);
assert.equal(entry.stepCount, manual.steps.length);
const soundNames = Object.keys(sounds);
assert.ok(soundNames.includes(manual.ambience!.music));
assert.deepEqual(manual.steps.map(s => s.sound!.layer), ['birds-morning', 'birds-morning', 'birds-morning', 'seeds-sowing', 'seeds-sowing', 'bees-garden']);
assert.ok(manual.steps.every(s => soundNames.includes(s.sound!.layer!)));
assert.equal(manual.steps[5].sound!.oneShot, 'chime');
assert.deepEqual(manualWidgetsOfType(manual, 'cropPicker').map(w => w.mode ?? 'pick'), ['pick', 'summary']);
assert.equal(manualWidgetsOfType(manual, 'manualLink')[0].slug, 'bed-prep');
assert.ok(stepWidgets(manual.steps[2]).length === 0);
const calendar = manualWidgetsOfType(manual, 'addToCalendar')[0];
assert.equal(calendar.cropActivity, 'SOWING');

// ── The crop's tasks: sow, then check after the longest germination time ────
{
  const parsley = crop('parsley');
  const tasks = resolveCropTasks(calendar.tasks!, parsley);
  const rows = treatmentPlanRows(tasks, '2026-12-28', 'he', { link: '/manuals/sowing-calendar' });
  assert.deepEqual(rows.map(r => r.title), ['זריעת פטרוזיליה', 'בדיקת נביטה: פטרוזיליה']);
  assert.deepEqual(rows.map(r => r.date), ['2026-12-28', '2027-01-17'], '20 days later, across the year');
  assert.ok(rows.every(r => r.category === 'planting' && r.type === 'maintenance' && r.notes.endsWith('/manuals/sowing-calendar')));
  const en = treatmentPlanRows(tasks, '2026-12-28', 'en', { link: '/x' });
  assert.deepEqual(en.map(r => r.title), ['Sow parsley', 'Germination check: parsley']);
  assert.ok(!JSON.stringify(tasks).includes('{crop}') && !JSON.stringify(tasks).includes('offsetFromCrop'));
  assert.equal(calendar.tasks![1].offsetFromCrop, 'germinationMaxDays', 'the templates are not changed');
}

// ── Related content ─────────────────────────────────────────────────────────
const articles = (articlesData as Array<ArticleSource & { comingSoon?: boolean }>).filter(a => !a.comingSoon).map(articleToContentItem);
const terms = cropMatchTerms(crops);
const manuals = [bd500, bedPrep, garlicSpray, bd501, sowing].map(m => manualToContentItem(m as unknown as Manual, null, terms));
assert.deepEqual(manuals.filter(m => m.sowingTerms).map(m => m.slug), ['sowing-calendar']);
const related = (title: string, extra: Record<string, string> = {}) => relatedContentForTask({ title, type: 'custom', category: 'general', ...extra }, articles, manuals);
const top = (title: string, extra: Record<string, string> = {}) => { const r = related(title, extra)[0]; return r ? `${r.type}:${r.slug}` : 'nothing'; };

for (const title of [
  'זריעה', 'לזרוע', 'זרעים', 'לקנות זרעים', 'זריעת גזר', 'לזרוע חסה בערוגה', 'זריעת זבל ירוק', 'להזמין את הזרעים',
  'עגבניות', 'לגדל עגבניות', 'מלפפונים לקיץ', 'חסה', 'תפוח אדמה', 'לשתול שום', 'לשתול את השום', 'שתילת בצל', 'זריעת שום',
  'Sow carrots', 'Plant garlic', 'Tomato',
]) {
  assert.equal(top(title), 'manual:sowing-calendar', `${title} → sowing first, got ${related(title).map(x => `${x.slug}:${x.score}`).join(', ')}`);
}
assert.equal(top('לשתול שום', { category: 'planting' }), 'manual:sowing-calendar');
assert.equal(top('חסה', { category: 'planting' }), 'manual:sowing-calendar');
// The booked tasks link back
assert.equal(top('בדיקת נביטה: גזר', { category: 'planting', source_action: 'manual:sowing-calendar' }), 'manual:sowing-calendar');

// Crop names in tasks about something else keep their own guides
for (const title of ['שום', 'תרסיס שום', 'להכין תרסיס שום לוורדים', 'כנימות על העגבניות']) {
  assert.equal(top(title), 'manual:garlic-spray', title);
}
assert.equal(top('להכין ערוגה חדשה לעגבניות'), 'manual:bed-prep');
assert.equal(top('לטפל בעגבניות', { category: 'pest_control' }), 'manual:garlic-spray');
assert.equal(top('הערוגה מוכנה לשתילה', { category: 'planting', source_action: 'manual:bed-prep' }), 'manual:bed-prep');
assert.equal(top('פרפרט 500', { category: 'bd_prep', type: 'biodynamic', source_action: 'prep500' }), 'manual:bd500');
for (const [title, extra] of [
  ['קטיף עגבניות', {}], ['עגבניות', { category: 'harvesting' }], ['השקיית עגבניות', {}], ['להשקות את החסה', {}],
  ['דישון עגבניות', {}], ['עגבניות', { category: 'watering' }], ['לקנות כפפות חדשות', {}], ['בלי שום בעיה', {}],
] as Array<[string, Record<string, string>]>) {
  assert.notEqual(top(title, extra), 'manual:sowing-calendar', `${title} ${JSON.stringify(extra)}`);
}

console.log('sowing: all assertions passed');

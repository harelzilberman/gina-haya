/**
 * The green-manure manual: the real JSON, the season mixes and their default,
 * computeSeedRate, the leaf-day sowing check, the season's calendar tasks and
 * related content.
 * Run with: npx tsx packages/shared/__tests__/greenManure.test.ts
 */
import assert from 'assert';
import manualJson from '../data/manuals/green-manure.json';
import manualsIndex from '../data/manuals/index.json';
import sounds from '../data/manuals/sounds.json';
import bd500 from '../data/manuals/bd500.json';
import bedPrep from '../data/manuals/bed-prep.json';
import garlicSpray from '../data/manuals/garlic-spray.json';
import bd501 from '../data/manuals/bd501.json';
import sowing from '../data/manuals/sowing-calendar.json';
import transplanting from '../data/manuals/transplanting.json';
import compostPile from '../data/manuals/compost-pile.json';
import articlesData from '../data/articles.json';
import cropJson from '../data/crops.json';
import { computeSeedRate, defaultSeasonOption, findSeasonOption, resolveSeasonTasks, tasksNeedSeason } from '../src/utils/seasonMix';
import { evaluatePrepDay, templateDefaultDate, type PrepDayInput } from '../src/utils/prepDayCheck';
import { buildTreatmentPlan, treatmentPlanRows } from '../src/utils/treatmentPlan';
import { manualWidgetsOfType, stepWidgets } from '../src/utils/manualWidgets';
import { isContentTag } from '../src/constants/contentTags';
import { articleToContentItem, manualToContentItem, relatedContentForTask, searchContent, type ArticleSource } from '../src/utils/contentMatch';
import { cropMatchTerms, type CropData } from '../src/utils/crops';
import type { Manual, ManualSeedRateCalculatorWidget } from '../src/types/manual';

const manual = manualJson as unknown as Manual;
const picker = manualWidgetsOfType(manual, 'seasonPicker')[0];
const rate = manualWidgetsOfType(manual, 'calculator')[0] as ManualSeedRateCalculatorWidget;
const calendar = manualWidgetsOfType(manual, 'addToCalendar')[0];
const timing = manualWidgetsOfType(manual, 'timingCheck')[0];

// ── The manual ──────────────────────────────────────────────────────────────
const IDS = ['gather', 'choose', 'sow', 'grow', 'cut', 'done'];
assert.deepEqual(manual.steps.map(s => s.id), IDS);
assert.deepEqual(manual.steps.map(s => s.clip), IDS.map(id => `greenmanure-${id}`));
assert.equal(manual.needsReview, true);
assert.equal(manual.category, 'soil');
assert.equal(manual.estimatedMinutes, 60);
assert.equal(manual.prepCode, undefined);
assert.deepEqual(manual.tags, ['fertilizer', 'soil', 'sowing']);
assert.ok(manual.tags.every(isContentTag));
assert.equal(manual.title.he, 'זריעת זבל ירוק');
assert.ok(manual.review!.notes.includes('VALUES TO REVIEW') && manual.review!.sources.length > 0);

const entry = manualsIndex.find(m => m.slug === 'green-manure')!;
assert.deepEqual(entry.tags, manual.tags);
assert.deepEqual(entry.title, manual.title);
assert.equal(entry.category, manual.category);
assert.equal(entry.stepCount, manual.steps.length);
assert.equal(entry.estimatedMinutes, manual.estimatedMinutes);
assert.equal(new Set(manualsIndex.map(m => m.order)).size, manualsIndex.length, 'unique order');

assert.equal(manual.ambience!.music, 'music-bed');
assert.deepEqual(manual.steps.map(s => s.sound!.layer), [
  'birds-morning', 'rain-light', 'seeds-sowing', 'rain-light', 'bees-garden', 'bees-garden',
]);
assert.ok(manual.steps.every(s => Object.keys(sounds).includes(s.sound!.layer!)));
assert.deepEqual(manual.steps.map(s => s.sound!.oneShot ?? null), [null, null, null, null, null, 'chime']);

for (const s of manual.steps) {
  for (const text of [s.title, s.chupchuLine, ...(s.body ? [s.body] : [])]) assert.ok(text.he && text.en, s.id);
}
assert.ok(!/ץ'ופ|צופצו|צ׳ופצ׳ו/.test(JSON.stringify(manual)), "Chupchu spelled צ'ופצ'ו (medial צ)");
assert.ok(manual.steps.at(-1)!.chupchuLine.he.endsWith("צ'יפ ✦"));
assert.equal(manualWidgetsOfType(manual, 'equipment')[0].items.length, 5);
// No synthetic chemicals anywhere
for (const bad of ['כימי', 'קוטל', 'herbicide', 'insecticide', 'pesticide', 'chemical', 'NPK']) assert.ok(!JSON.stringify(manual).includes(bad), bad);

const widgetsOf = (id: string) => stepWidgets(manual.steps.find(s => s.id === id)!).map(w => w.type);
assert.deepEqual(widgetsOf('choose'), ['seasonPicker']);
assert.deepEqual(widgetsOf('sow'), ['calculator', 'timingCheck', 'manualLink']);
assert.deepEqual(widgetsOf('cut'), ['articleLink']);
assert.deepEqual(widgetsOf('done'), ['addToCalendar']);
assert.equal(manualWidgetsOfType(manual, 'manualLink')[0].slug, 'bed-prep');
const articleLink = manualWidgetsOfType(manual, 'articleLink')[0];
assert.equal(articleLink.slug, 'green-manure');
assert.ok(articlesData.some(a => a.id === articleLink.slug));

// ── Season mixes ────────────────────────────────────────────────────────────
assert.deepEqual(picker.options.map(o => [o.id, o.label.he, o.mix.map(m => m.he), o.daysToFlowering]), [
  ['winter', 'חורף-אביב', ['בקיה', 'שיבולת שועל', 'אפונה', 'פול'], { min: 90, max: 120 }],
  ['summer', 'קיץ', ['לוביה', 'כוסמת', 'סורגום'], { min: 45, max: 60 }],
]);
assert.ok(picker.options.every(o => o.label.en && o.mix.every(m => m.en)) && picker.notes);
// every garden season has exactly one default
for (const season of ['winter', 'spring', 'summer', 'autumn'] as const) {
  assert.equal(picker.options.filter(o => o.defaultInSeasons.includes(season)).length, 1, season);
}
const defaultOn = (lat: number | null, iso: string, tz = 'Asia/Jerusalem') => defaultSeasonOption(picker.options, lat, new Date(iso), tz)!.id;
assert.equal(defaultOn(32, '2026-12-05T10:00:00Z'), 'winter');
assert.equal(defaultOn(32, '2026-10-15T10:00:00Z'), 'winter', 'autumn: the winter mix');
// by month, northern: Sep–Feb winter–spring, Mar–Aug summer; mirrored in the south
for (let month = 1; month <= 12; month++) {
  const iso = `2026-${String(month).padStart(2, '0')}-15T10:00:00Z`;
  const northern = month >= 3 && month <= 8 ? 'summer' : 'winter';
  assert.equal(defaultOn(32, iso), northern, `north, month ${month}`);
  assert.equal(defaultOn(-33, iso, 'Australia/Sydney'), northern === 'summer' ? 'winter' : 'summer', `south, month ${month}`);
}
assert.equal(defaultOn(32, '2026-07-15T10:00:00Z'), 'summer');
assert.equal(defaultOn(-33, '2026-12-05T10:00:00Z', 'Australia/Sydney'), 'summer', 'southern hemisphere');
assert.equal(defaultOn(-33, '2026-07-15T10:00:00Z', 'Australia/Sydney'), 'winter');
assert.equal(defaultOn(null, '2026-07-15T10:00:00Z'), 'summer', 'unknown latitude → northern');
// the garden's LOCAL month decides: 31 May 22:00 UTC is already June in Israel
assert.equal(defaultOn(32, '2026-05-31T22:00:00Z'), 'summer');
assert.equal(findSeasonOption(picker.options, 'summer')!.id, 'summer');
assert.equal(findSeasonOption(picker.options, 'monsoon'), undefined);
assert.equal(findSeasonOption(picker.options, undefined), undefined);

// ── computeSeedRate ─────────────────────────────────────────────────────────
assert.equal(rate.kind, 'seed-rate');
assert.deepEqual(rate.params.gramsPerM2, { winter: 12, summer: 8 });
assert.deepEqual(Object.keys(rate.params.gramsPerM2), picker.options.map(o => o.id), 'a rate for every mix');
assert.ok(rate.params.notes && rate.params.defaultAreaM2 > 0);
assert.equal(computeSeedRate(10, 12), 120);
assert.equal(computeSeedRate(10, 8), 80);
assert.equal(computeSeedRate(2.5, 12), 30);
assert.equal(computeSeedRate(1.1, 12), 14, '13.2 g rounds up');
assert.equal(computeSeedRate(0.1, 8), 1);
assert.equal(computeSeedRate(0.7, 10), 7, 'float noise does not add a gram');
for (const bad of [0, -3, NaN, Infinity, null, undefined]) {
  assert.equal(computeSeedRate(bad, 12), 0);
  assert.equal(computeSeedRate(10, bad), 0);
}

// ── Sowing day: the SOWING rule with a leaf day ─────────────────────────────
assert.deepEqual([timing.activity, timing.element], ['SOWING', 'leaf']);
const day = (date: string, over: Partial<PrepDayInput> = {}): PrepDayInput => ({
  date, dayType: 'leaf', ascendingDescending: 'ascending', nodeActive: false, perigeeActive: false,
  prep500Recommended: false, prep501Recommended: false, ...over,
} as PrepDayInput);
const check = (over: Partial<PrepDayInput>) => evaluatePrepDay('SOWING', '2026-12-10', day('2026-12-10', over), [], 'date', { element: timing.element });
assert.ok(check({}).good && check({}).calendarRecommended);
assert.ok(check({ ascendingDescending: 'descending' }).good, 'descending is allowed');
assert.ok(!check({ dayType: 'root' }).good);
assert.ok(!check({ nodeActive: true }).good);
assert.ok(!check({ perigeeActive: true }).good);

// ── Calendar tasks: sowing + the flowering check ────────────────────────────
assert.deepEqual([calendar.cropActivity, calendar.element], ['SOWING', 'leaf']);
assert.ok(tasksNeedSeason(calendar.tasks!));
assert.deepEqual(calendar.tasks!.map(t => [t.title.he, t.type, t.category, t.activityCode ?? null]), [
  ['זריעת זבל ירוק', 'maintenance', 'planting', 'SOWING'],
  ['בדיקה: האם הזבל הירוק מתחיל לפרוח?', 'maintenance', 'planting', null],
]);
const dates = (season: string, start: string) =>
  buildTreatmentPlan(resolveSeasonTasks(calendar.tasks!, findSeasonOption(picker.options, season)), start).map(e => e.date);
assert.deepEqual(dates('winter', '2026-11-01'), ['2026-11-01', '2027-01-30']); // +90
assert.deepEqual(dates('summer', '2027-05-01'), ['2027-05-01', '2027-06-15']); // +45
assert.equal(calendar.tasks![1].offsetDays, 0, 'resolving does not change the manual');
const rows = treatmentPlanRows(resolveSeasonTasks(calendar.tasks!, picker.options[0]), '2026-11-01', 'he', { link: '/manuals/green-manure' });
assert.ok(rows.every(r => r.notes === '/manuals/green-manure'));
// the sowing task goes on the next good (leaf) day
assert.equal(
  templateDefaultDate(calendar.tasks![0], '2026-12-05', [day('2026-12-05', { dayType: 'root' }), day('2026-12-06', { nodeActive: true }), day('2026-12-07')], [], { element: 'leaf' }),
  '2026-12-07',
);

// ── Related content ─────────────────────────────────────────────────────────
const articles = (articlesData as Array<ArticleSource & { comingSoon?: boolean }>).filter(a => !a.comingSoon).map(articleToContentItem);
const terms = cropMatchTerms((cropJson as unknown as CropData).crops);
const manuals = [bd500, bedPrep, garlicSpray, bd501, sowing, transplanting, compostPile, manualJson]
  .map(m => manualToContentItem(m as unknown as Manual, null, terms));
const related = (title: string, extra: Record<string, string> = {}) =>
  relatedContentForTask({ title, type: 'custom', category: 'general', ...extra }, articles, manuals);
const top2 = (title: string, extra: Record<string, string> = {}) => related(title, extra).slice(0, 2).map(x => `${x.type}:${x.slug}`);
const dbg = (title: string) => `${title}: ${related(title).map(x => `${x.type}:${x.slug}:${x.score}`).join(', ')}`;
const BOTH = ['manual:green-manure', 'article:green-manure'];

for (const title of [
  'זבל ירוק', 'גידול כיסוי', 'בקיה', 'זריעת זבל ירוק', 'לזרוע זבל ירוק בערוגה', 'לקצור את הזבל הירוק', 'לזרוע בקיה',
  'לקנות זרעי בקיה', 'גידולי כיסוי', 'דשן ירוק', 'Sow a green manure', 'cover crop',
]) {
  assert.deepEqual(top2(title), BOTH, dbg(title));
}
for (const category of ['planting', 'fertilizing', 'composting']) assert.deepEqual(top2('זבל ירוק', { category }), BOTH, category);
assert.deepEqual(top2(calendar.tasks![1].title.he, { category: 'planting', type: 'maintenance', source_action: 'manual:green-manure' }), BOTH);
for (const query of ['זבל ירוק', 'גידול כיסוי', 'בקיה']) {
  assert.deepEqual(searchContent(query, [...manuals, ...articles]).slice(0, 2).map(x => `${x.type}:${x.slug}`), BOTH, query);
}
// Other guides keep their tasks
const top = (title: string, extra: Record<string, string> = {}) => top2(title, extra)[0];
assert.equal(top('לזרוע חסה בערוגה'), 'manual:sowing-calendar', dbg('לזרוע חסה בערוגה'));
assert.equal(top('זריעת גזר'), 'manual:sowing-calendar', dbg('זריעת גזר'));
assert.equal(top('לשתול עגבניות'), 'manual:transplanting', dbg('לשתול עגבניות'));
assert.equal(top('להכין ערוגה חדשה'), 'manual:bed-prep', dbg('להכין ערוגה חדשה'));
assert.equal(top('ערימת קומפוסט'), 'manual:compost-pile', dbg('ערימת קומפוסט'));
assert.equal(top('תרסיס שום'), 'manual:garlic-spray', dbg('תרסיס שום'));
assert.equal(top('פרפרט 500', { category: 'bd_prep', type: 'biodynamic', source_action: 'prep500' }), 'manual:bd500');
// A viewer who cannot see the draft gets the article
assert.equal(
  relatedContentForTask({ title: 'זבל ירוק' }, articles, manuals.filter(m => m.slug !== 'green-manure'))[0]?.slug,
  'green-manure',
);

console.log('greenManure: all assertions passed');

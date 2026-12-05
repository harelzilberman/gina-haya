/**
 * The nettle-ferment manual: the real JSON, computePlantFerment,
 * computeDilution, the ferment tracker's ranges / day count / calendar check,
 * the saved start time, the +10 day task and related content.
 * Run with: npx tsx packages/shared/__tests__/nettleFerment.test.ts
 */
import assert from 'assert';
import manualJson from '../data/manuals/nettle-ferment.json';
import manualsIndex from '../data/manuals/index.json';
import sounds from '../data/manuals/sounds.json';
import bd500 from '../data/manuals/bd500.json';
import bedPrep from '../data/manuals/bed-prep.json';
import garlicSpray from '../data/manuals/garlic-spray.json';
import bd501 from '../data/manuals/bd501.json';
import sowing from '../data/manuals/sowing-calendar.json';
import transplanting from '../data/manuals/transplanting.json';
import compostPile from '../data/manuals/compost-pile.json';
import greenManure from '../data/manuals/green-manure.json';
import compostTea from '../data/manuals/compost-tea.json';
import articlesData from '../data/articles.json';
import cropJson from '../data/crops.json';
import { computeDilution } from '../src/utils/dilution';
import {
  bookedFermentCheck, computePlantFerment, dateFromFermentStart, fermentCheckDays, fermentCheckRow, fermentProgress, fermentRangesFor,
  fermentWindow, isValidFermentStart, seasonOnDate,
} from '../src/utils/ferment';
import { IDLE_RUN, parseSavedRun, startRun } from '../src/utils/savedStart';
import { manualWidgetsOfType, stepWidgets } from '../src/utils/manualWidgets';
import { isContentTag, TASK_CATEGORY_TAG } from '../src/constants/contentTags';
import { articleToContentItem, manualToContentItem, relatedContentForTask, searchContent, type ArticleSource } from '../src/utils/contentMatch';
import { cropMatchTerms, type CropData } from '../src/utils/crops';
import type { Manual, ManualDilutionCalculatorWidget, ManualPlantFermentCalculatorWidget } from '../src/types/manual';

const manual = manualJson as unknown as Manual;
const [plants, dilution] = manualWidgetsOfType(manual, 'calculator') as unknown as [ManualPlantFermentCalculatorWidget, ManualDilutionCalculatorWidget];
const tracker = manualWidgetsOfType(manual, 'fermentTracker')[0];
const calendar = manualWidgetsOfType(manual, 'addToCalendar')[0];

// ── The manual ──────────────────────────────────────────────────────────────
const IDS = ['gather', 'cut', 'ferment', 'use', 'done'];
assert.deepEqual(manual.steps.map(s => s.id), IDS);
assert.deepEqual(manual.steps.map(s => s.clip), IDS.map(id => `nettle-${id}`));
assert.equal(manual.needsReview, true);
assert.equal(manual.category, 'fertilizer');
assert.equal(manual.estimatedMinutes, 30);
assert.equal(manual.prepCode, undefined);
assert.deepEqual(manual.tags, ['fertilizer']);
assert.ok(manual.tags.every(isContentTag));
assert.equal(manual.title.he, 'הכנת דשן סרפד נוזלי');
assert.ok(manual.review!.notes.includes('VALUES TO REVIEW') && manual.review!.sources.length > 0);

const entry = manualsIndex.find(m => m.slug === 'nettle-ferment')!;
assert.deepEqual(entry.tags, manual.tags);
assert.deepEqual(entry.title, manual.title);
assert.equal(entry.category, manual.category);
assert.equal(entry.stepCount, manual.steps.length);
assert.equal(entry.estimatedMinutes, manual.estimatedMinutes);
assert.equal((entry as { extraTime?: { he: string } }).extraTime!.he, '+1–3 שבועות תסיסה');
assert.equal(new Set(manualsIndex.map(m => m.order)).size, manualsIndex.length, 'unique order');

assert.equal(manual.ambience!.music, 'music-bed');
assert.deepEqual(manual.steps.map(s => s.sound!.layer), ['birds-morning', 'birds-morning', 'ferment-bubbles', 'water-pour', 'bees-garden']);
assert.ok(manual.steps.every(s => Object.keys(sounds).includes(s.sound!.layer!)));
assert.deepEqual(manual.steps.map(s => s.sound!.oneShot ?? null), [null, null, null, null, 'chime']);

for (const s of manual.steps) {
  for (const text of [s.title, s.chupchuLine, ...(s.body ? [s.body] : []), ...(s.warning ? [s.warning] : [])]) assert.ok(text.he && text.en, s.id);
}
assert.ok(!/ץ'ופ|צופצו|צ׳ופצ׳ו/.test(JSON.stringify(manual)), "Chupchu spelled צ'ופצ'ו (medial צ)");
assert.ok(manual.steps.at(-1)!.chupchuLine.he.endsWith("צ'יפ ✦"));
assert.equal(manualWidgetsOfType(manual, 'equipment')[0].items.length, 6);
assert.ok(manualWidgetsOfType(manual, 'equipment')[0].items.some(i => i.text.he === 'דלי של 15 ליטר עם מכסה'));
assert.deepEqual(manual.steps.map(s => stepWidgets(s).map(w => w.type)), [['equipment'], ['calculator'], ['fermentTracker'], ['calculator'], ['addToCalendar']]);
// The standard sprayer warning, word for word
assert.deepEqual(manual.steps.find(s => s.id === 'use')!.warning, garlicSpray.steps.find(s => s.id === 'spray')!.warning);
// Food safety, in its own box on the same step
assert.deepEqual(manual.steps.find(s => s.id === 'use')!.extraWarnings!.map(w => w.he), ['לא מרססים עלים של ירקות למאכל בשבוע שלפני הקטיף, ושוטפים היטב לפני האכילה.']);
assert.ok(manual.steps.find(s => s.id === 'use')!.extraWarnings![0].en.includes('week before harvest'));
// No synthetic chemicals anywhere (the warning names them only to forbid them)
const withoutWarnings = JSON.stringify(manual.steps.map(({ warning: _w, ...s }) => s));
for (const bad of ['כימי', 'קוטל', 'herbicide', 'insecticide', 'pesticide', 'chemical', 'NPK']) assert.ok(!withoutWarnings.includes(bad), bad);

// ── computePlantFerment ─────────────────────────────────────────────────────
assert.equal(plants.kind, 'plant-ferment');
const p = plants.params;
assert.equal(p.litersPerKg, 10);
assert.ok(p.notes!.includes('VALUES TO REVIEW'));
const water = (kg: number) => computePlantFerment(kg, p).waterLiters;
assert.equal(water(1), 10);
assert.equal(water(0.5), 5);
assert.equal(water(1.5), 15);
assert.equal(water(0.73), 7.5, 'nearest half liter');
assert.equal(water(1.22), 12);
for (const bad of [0, -2, NaN, Infinity, null, undefined]) {
  assert.deepEqual(computePlantFerment(bad, p), { plantsKg: 0, waterLiters: 0 });
}

// ── computeDilution ─────────────────────────────────────────────────────────
assert.equal(dilution.kind, 'dilution');
const d = dilution.params;
assert.ok(d.notes!.includes('VALUES TO REVIEW'));
assert.deepEqual(d.options.map(o => [o.id, o.concentrateParts, o.waterParts]), [['soil', 1, 10], ['leaves', 1, 20]]);
const [soil, leaves] = d.options;
const mix = (liters: number, o = soil) => {
  const r = computeDilution(liters, o, d.roundConcentrateTo);
  return [r.concentrateLiters, r.waterLiters];
};
assert.deepEqual(mix(11), [1, 10], '1:10 is one part brew and ten of water');
assert.deepEqual(mix(10), [0.9, 9.1], 'the brew rounds down');
assert.deepEqual(mix(21, leaves), [1, 20]);
assert.deepEqual(mix(10, leaves), [0.47, 9.53]);
assert.deepEqual(mix(1, leaves), [0.04, 0.96]);
assert.deepEqual(computeDilution(8, { concentrateParts: 1, waterParts: 3 }), { totalLiters: 8, concentrateLiters: 2, waterLiters: 6 });
assert.deepEqual(computeDilution(0.14, { concentrateParts: 1, waterParts: 1 }).concentrateLiters, 0.07, 'no float noise');
for (const liters of [0.5, 3, 7, 10, 33, 100]) {
  for (const o of d.options) {
    const r = computeDilution(liters, o, d.roundConcentrateTo);
    assert.ok(r.concentrateLiters / r.waterLiters <= o.concentrateParts / o.waterParts + 1e-9, 'never stronger than the ratio');
    assert.ok(Math.abs(r.concentrateLiters + r.waterLiters - liters) < 1e-9);
  }
}
const NONE = { totalLiters: 0, concentrateLiters: 0, waterLiters: 0 };
for (const bad of [0, -1, NaN, Infinity, null, undefined]) assert.deepEqual(computeDilution(bad, soil), NONE);
assert.deepEqual(computeDilution(10, undefined), NONE);
assert.deepEqual(computeDilution(10, { concentrateParts: 0, waterParts: 10 }), NONE);

// ── The saved start time (persistent timer + ferment tracker) ───────────────
assert.deepEqual(startRun(1000), { elapsed: 0, startedAt: 1000, finished: false });
assert.deepEqual(parseSavedRun(startRun(1000)), startRun(1000));
assert.deepEqual(parseSavedRun({ elapsed: 90, startedAt: null, finished: false }), { elapsed: 90, startedAt: null, finished: false });
assert.deepEqual(parseSavedRun({ elapsed: 7200, startedAt: null, finished: true }), { elapsed: 7200, startedAt: null, finished: true });
for (const bad of [undefined, null, 5, 'x', {}, { startedAt: 'yesterday', elapsed: -3, finished: 'yes' }]) {
  assert.deepEqual(parseSavedRun(bad), IDLE_RUN);
}

// ── The ferment tracker ─────────────────────────────────────────────────────
assert.deepEqual(tracker.ranges.map(r => [r.id, r.minDays, r.maxDays]), [['warm', 7, 14], ['cool', 14, 21]]);
assert.ok(tracker.notes!.includes('VALUES TO REVIEW'));
assert.equal(tracker.dailyLine.he, 'ערבבו היום');
const allSeasons = tracker.ranges.flatMap(r => r.seasons).sort();
assert.deepEqual(allSeasons, ['autumn', 'spring', 'summer', 'winter'], 'every season has one range');
const ids = (latitude: number | null, date: string) => fermentRangesFor(tracker.ranges, seasonOnDate(latitude, date)).map(r => r.id);
assert.deepEqual(ids(32, '2026-07-15'), ['warm']);
assert.deepEqual(ids(32, '2026-01-15'), ['cool']);
assert.deepEqual(ids(32, '2026-04-15'), ['warm']);
assert.deepEqual(ids(32, '2026-10-15'), ['warm']);
assert.deepEqual(ids(-33, '2026-07-15'), ['cool'], 'southern winter');
assert.deepEqual(ids(-33, '2026-01-15'), ['warm']);
assert.deepEqual(ids(null, '2026-07-15'), ['warm', 'cool'], 'no garden location: both');
assert.deepEqual(fermentWindow(tracker.ranges), { minDays: 7, maxDays: 21 });

const warm = { minDays: 7, maxDays: 14 };
const at = (today: string) => { const r = fermentProgress('2026-07-01', today, warm); return [r.day, r.phase]; };
assert.deepEqual(at('2026-07-01'), [1, 'fermenting']);
assert.deepEqual(at('2026-07-07'), [7, 'fermenting']);
assert.deepEqual(at('2026-07-08'), [8, 'ready']);
assert.deepEqual(at('2026-07-15'), [15, 'ready']);
assert.deepEqual(at('2026-07-16'), [16, 'past']);
assert.deepEqual(at('2026-06-30'), [1, 'fermenting'], 'a clock behind');
assert.deepEqual([fermentProgress('2026-12-28', '2026-12-28', warm).readyFrom, fermentProgress('2026-12-28', '2026-12-28', warm).readyTo], ['2027-01-04', '2027-01-11']);
assert.equal(fermentProgress('2026-03-26', '2026-03-28', warm).day, 3, 'across a DST change');

assert.ok(isValidFermentStart('2026-07-01', '2026-07-01'));
assert.ok(isValidFermentStart('2026-07-02', '2026-07-01'), 'a day ahead: timezones');
assert.ok(isValidFermentStart('2026-06-01', '2026-07-01'));
for (const bad of ['2026-07-03', '2026-01-01', '2026-02-31', 'today', '', 20260701, undefined]) {
  assert.ok(!isValidFermentStart(bad, '2026-07-01'), String(bad));
}

assert.deepEqual([tracker.check.type, tracker.check.category, tracker.check.title.he], ['maintenance', 'fertilizing', 'בדיקת דשן הסרפד']);
const row = (start: string, latitude: number | null, now = `${start}T09:00:00Z`) =>
  fermentCheckRow(tracker, start, { latitude, timezone: 'Asia/Jerusalem' }, 'he', '/manuals/nettle-ferment', new Date(now));
assert.deepEqual(row('2026-07-01', 32), {
  date: '2026-07-11', title: 'בדיקת דשן הסרפד', type: 'maintenance', category: 'fertilizing',
  notes: `${tracker.check.notes!.he}\n/manuals/nettle-ferment`,
});
assert.equal(row('2026-01-01', 32).date, '2026-01-15', 'cool weather: day 14 after the start');
assert.equal(row('2026-01-01', null).date, '2026-01-11', 'no location: the earliest check');
assert.equal(row('2026-07-01', 32, '2026-07-20T09:00:00Z').date, '2026-07-20', 'never in the past');

assert.deepEqual(tracker.ranges.map(r => r.checkAfterDays), [10, 14]);
const checkDays = (latitude: number | null, date: string) => fermentCheckDays(fermentRangesFor(tracker.ranges, seasonOnDate(latitude, date)));
assert.deepEqual([checkDays(32, '2026-07-15'), checkDays(32, '2026-01-15'), checkDays(-33, '2026-07-15'), checkDays(null, '2026-01-15')], [10, 14, 14, 10]);

// ── One check per ferment ───────────────────────────────────────────────────
const booking = { startDate: '2026-07-01', date: '2026-07-11' };
assert.equal(bookedFermentCheck(null, '2026-07-01', '2026-07-01'), null);
assert.equal(bookedFermentCheck(booking, '2026-07-01', '2026-07-20'), booking, 'booked once for this ferment');
assert.equal(bookedFermentCheck(booking, '2026-08-01', '2026-08-01'), null, 'a new ferment may book again');
const early = { startDate: null, date: '2026-07-15' };
assert.equal(bookedFermentCheck(early, null, '2026-07-02'), early, 'booked before starting');
assert.equal(bookedFermentCheck(early, '2026-07-03', '2026-07-03'), early, 'and it covers the ferment then started');
assert.equal(bookedFermentCheck(early, null, '2026-07-16'), null, 'its date has passed');
assert.equal(bookedFermentCheck(early, '2026-08-01', '2026-08-01'), null);

// ── The check 10 days after the start ───────────────────────────────────────
const task = calendar.task!;
assert.deepEqual(
  [task.title.he, task.offsetDays, task.fromFermentStart, task.type, task.category, task.activityCode],
  ['בדיקת דשן הסרפד', 10, true, 'maintenance', 'fertilizing', undefined],
);
assert.equal(TASK_CATEGORY_TAG[task.category], 'fertilizer', 'an existing task category');
assert.equal(dateFromFermentStart('2026-07-01', 10, '2026-07-04'), '2026-07-11');
assert.equal(dateFromFermentStart(null, 10, '2026-07-04'), '2026-07-14');
assert.equal(dateFromFermentStart('2026-06-01', 10, '2026-07-04'), '2026-07-04');

// ── Related content ─────────────────────────────────────────────────────────
const articles = (articlesData as Array<ArticleSource & { comingSoon?: boolean }>).filter(a => !a.comingSoon).map(articleToContentItem);
const terms = cropMatchTerms((cropJson as unknown as CropData).crops);
const manuals = [bd500, bedPrep, garlicSpray, bd501, sowing, transplanting, compostPile, greenManure, compostTea, manualJson]
  .map(m => manualToContentItem(
    { ...(m as unknown as Manual), keywords: (manualsIndex.find(e => e.slug === m.slug) as { keywords?: string[] }).keywords },
    null, terms,
  ));
const related = (title: string, extra: Record<string, string> = {}) =>
  relatedContentForTask({ title, type: 'custom', category: 'general', ...extra }, articles, manuals);
const dbg = (title: string) => `${title}: ${related(title).map(x => `${x.type}:${x.slug}:${x.score}`).join(', ')}`;
const top = (title: string, extra: Record<string, string> = {}) => {
  const first = related(title, extra)[0];
  return first ? `${first.type}:${first.slug}` : 'none';
};
const NETTLE = 'manual:nettle-ferment';

for (const title of [
  'סרפד', 'קומפרי', 'דשן נוזלי', 'תשרית סרפד', 'תשרית', 'להכין תשרית סרפד', 'לערבב את הסרפדים', 'להשקות בדשן הקומפרי',
  'Nettle brew', 'Comfrey liquid fertilizer',
]) {
  assert.equal(top(title), NETTLE, dbg(title));
}
for (const category of ['fertilizing', 'composting', 'watering', 'pest_control']) assert.equal(top('תשרית סרפד', { category }), NETTLE, category);
assert.equal(top(task.title.he, { category: 'fertilizing', type: 'maintenance', source_action: 'manual:nettle-ferment' }), NETTLE);
assert.equal(top('בדיקת דשן הסרפד'), NETTLE);
// Compost tea keeps its own tasks
for (const title of ['תשרית קומפוסט', 'תה קומפוסט', 'להשקות בתשרית קומפוסט']) {
  assert.equal(top(title), 'manual:compost-tea', dbg(title));
  assert.equal(top(title, { category: 'fertilizing' }), 'manual:compost-tea', dbg(title));
}
assert.equal(top('זבל ירוק'), 'manual:green-manure', dbg('זבל ירוק'));
assert.equal(top('דשן ירוק', { category: 'fertilizing' }), 'manual:green-manure', dbg('דשן ירוק'));
assert.equal(top('תרסיס שום'), 'manual:garlic-spray', dbg('תרסיס שום'));
// Nettle as a compost prep, and a brew of something else, are not this manual
for (const title of ['פרפרט 504 סרפד', 'להכניס 504 לערימה', 'תשרית שום']) {
  assert.notEqual(top(title), NETTLE, dbg(title));
}
// Another material gets no boost (the manual may still be listed on shared words alone)
const nettleScore = (title: string) => related(title).find(x => x.slug === 'nettle-ferment')?.score ?? 0;
for (const title of ['תשרית זנב סוס', 'דשן נוזלי מאצות', 'פרפרט 504 סרפד']) assert.ok(nettleScore(title) < 60, dbg(title));
// Search
for (const query of ['סרפד', 'קומפרי', 'תשרית סרפד', 'תשרית']) {
  assert.equal(searchContent(query, [...manuals, ...articles])[0]?.slug, 'nettle-ferment', query);
}
for (const query of ['תה קומפוסט', 'תשרית קומפוסט']) {
  assert.equal(searchContent(query, [...manuals, ...articles])[0]?.slug, 'compost-tea', query);
}
// A viewer who cannot see the draft gets nothing of it
assert.ok(relatedContentForTask({ title: 'תשרית סרפד' }, articles, manuals.filter(m => m.slug !== 'nettle-ferment')).every(x => x.slug !== 'nettle-ferment'));

console.log('nettleFerment: all assertions passed');

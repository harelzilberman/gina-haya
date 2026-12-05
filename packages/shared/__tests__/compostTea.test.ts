/**
 * The compost-tea manual: the real JSON, computeCompostTea, the long timer's
 * clock / words, the "tea is ready" reminder, the +14 day task and related
 * content.
 * Run with: npx tsx packages/shared/__tests__/compostTea.test.ts
 */
import assert from 'assert';
import manualJson from '../data/manuals/compost-tea.json';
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
import articlesData from '../data/articles.json';
import cropJson from '../data/crops.json';
import { computeCompostTea } from '../src/utils/compostTea';
import {
  describeDuration, formatTimerClock, hasReminder, isLongTimer, isValidReminderEnd, timerReminderRow,
} from '../src/utils/manualTimer';
import { treatmentPlanRows } from '../src/utils/treatmentPlan';
import { manualWidgetsOfType, stepWidgets } from '../src/utils/manualWidgets';
import { isContentTag, TASK_CATEGORY_TAG } from '../src/constants/contentTags';
import { articleToContentItem, manualToContentItem, relatedContentForTask, searchContent, type ArticleSource } from '../src/utils/contentMatch';
import { cropMatchTerms, type CropData } from '../src/utils/crops';
import type { Manual, ManualCompostTeaCalculatorWidget } from '../src/types/manual';

const manual = manualJson as unknown as Manual;
const calc = manualWidgetsOfType(manual, 'calculator')[0] as ManualCompostTeaCalculatorWidget;
const timer = manualWidgetsOfType(manual, 'timer')[0];
const calendar = manualWidgetsOfType(manual, 'addToCalendar')[0];

// ── The manual ──────────────────────────────────────────────────────────────
const IDS = ['gather', 'setup', 'brew', 'apply', 'done'];
assert.deepEqual(manual.steps.map(s => s.id), IDS);
assert.deepEqual(manual.steps.map(s => s.clip), IDS.map(id => `tea-${id}`));
assert.equal(manual.needsReview, true);
assert.equal(manual.category, 'fertilizer');
assert.equal(manual.estimatedMinutes, 30);
assert.equal(manual.prepCode, undefined);
assert.deepEqual(manual.tags, ['compost', 'fertilizer', 'soil', 'pests']);
assert.ok(manual.tags.every(isContentTag));
assert.equal(manual.title.he, 'הכנת תה קומפוסט מאוורר');
assert.ok(manual.review!.notes.includes('VALUES TO REVIEW') && manual.review!.sources.length > 0);

const entry = manualsIndex.find(m => m.slug === 'compost-tea')!;
assert.deepEqual(entry.tags, manual.tags);
assert.deepEqual(entry.title, manual.title);
assert.equal(entry.category, manual.category);
assert.equal(entry.stepCount, manual.steps.length);
assert.equal(entry.estimatedMinutes, manual.estimatedMinutes);
assert.equal((entry as { extraTime?: { he: string } }).extraTime!.he, '+24–36 שעות בישול');
assert.equal(new Set(manualsIndex.map(m => m.order)).size, manualsIndex.length, 'unique order');

assert.equal(manual.ambience!.music, 'music-bed');
assert.deepEqual(manual.steps.map(s => s.sound!.layer), ['birds-morning', 'water-pour', 'bubbling-aerator', 'water-pour', 'bees-garden']);
assert.ok(manual.steps.every(s => Object.keys(sounds).includes(s.sound!.layer!)));
assert.deepEqual(manual.steps.map(s => s.sound!.oneShot ?? null), [null, null, null, null, 'chime']);

for (const s of manual.steps) {
  for (const text of [s.title, s.chupchuLine, ...(s.body ? [s.body] : []), ...(s.warning ? [s.warning] : [])]) assert.ok(text.he && text.en, s.id);
}
assert.ok(!/ץ'ופ|צופצו|צ׳ופצ׳ו/.test(JSON.stringify(manual)), "Chupchu spelled צ'ופצ'ו (medial צ)");
assert.ok(manual.steps.at(-1)!.chupchuLine.he.endsWith("צ'יפ ✦"));
assert.equal(manualWidgetsOfType(manual, 'equipment')[0].items.length, 7);
assert.deepEqual(manual.steps.map(s => stepWidgets(s).map(w => w.type)), [['equipment'], ['calculator'], ['timer'], [], ['addToCalendar']]);
// The standard sprayer warning, word for word
assert.deepEqual(manual.steps.find(s => s.id === 'apply')!.warning, garlicSpray.steps.find(s => s.id === 'spray')!.warning);
// Food safety, in its own box on the same step
assert.deepEqual(manual.steps.find(s => s.id === 'apply')!.extraWarnings!.map(w => w.he), ['לא מרססים עלים של ירקות למאכל בשבוע שלפני הקטיף, ושוטפים היטב לפני האכילה.']);
assert.ok(manual.steps.find(s => s.id === 'apply')!.extraWarnings![0].en.includes('week before harvest'));
// No synthetic chemicals anywhere (the warning names them only to forbid them)
const withoutWarnings = JSON.stringify(manual.steps.map(({ warning: _w, ...s }) => s));
for (const bad of ['כימי', 'קוטל', 'herbicide', 'insecticide', 'pesticide', 'chemical', 'NPK']) assert.ok(!withoutWarnings.includes(bad), bad);

// ── computeCompostTea ───────────────────────────────────────────────────────
assert.equal(calc.kind, 'compost-tea');
const p = calc.params;
assert.deepEqual([p.waterLitersPerLiterCompost, p.waterLitersPerTbspMolasses], [10, 10]);
assert.ok(p.notes!.includes('VALUES TO REVIEW') && p.defaultWaterLiters > 0 && p.defaultWaterLiters <= 20);
const tea = (liters: number) => { const t = computeCompostTea(liters, p); return [t.compostLiters, t.molassesTbsp]; };
assert.deepEqual(tea(10), [1, 1]);
assert.deepEqual(tea(15), [1.5, 1.5]);
assert.deepEqual(tea(20), [2, 2]);
assert.deepEqual(tea(7), [0.7, 0.5], 'molasses rounds down; no float noise in the compost');
assert.deepEqual(tea(12.3), [1.3, 1], 'compost rounds up');
assert.deepEqual(tea(3), [0.3, 0], 'too small for half a spoon');
assert.deepEqual(tea(200), [20, 20]);
for (const bad of [0, -5, NaN, Infinity, null, undefined]) {
  assert.deepEqual(computeCompostTea(bad, p), { waterLiters: 0, compostLiters: 0, molassesTbsp: 0 });
}

// ── The brewing timer ───────────────────────────────────────────────────────
assert.deepEqual([timer.durationSec, timer.persistent, timer.alternateEverySec], [86400, true, undefined]);
assert.equal(timer.label!.he, 'זמן בישול');
assert.ok(hasReminder(timer) && timer.doneText!.he);
assert.ok(isLongTimer(timer.durationSec));
assert.ok(!isLongTimer(7200), "garlic's 2-hour steep keeps the old behaviour");
assert.ok(!isLongTimer(3600));

assert.equal(formatTimerClock(86400), '24:00:00');
assert.equal(formatTimerClock(86399.2), '24:00:00');
assert.equal(formatTimerClock(7199), '1:59:59');
assert.equal(formatTimerClock(3600), '60:00');
assert.equal(formatTimerClock(59), '00:59');
assert.equal(formatTimerClock(-4), '00:00');

const he = (sec: number) => describeDuration(sec).he;
assert.equal(he(86400), '24 שעות');
assert.equal(he(23 * 3600 + 12 * 60), '23 שעות ו-12 דקות');
assert.equal(he(3600), 'שעה');
assert.equal(he(7200 + 60), 'שעתיים ודקה');
assert.equal(he(3600 + 120), 'שעה ושתי דקות');
assert.equal(he(300), '5 דקות');
assert.equal(he(30), 'דקה');
assert.equal(he(3599), 'שעה', 'rounds up to a whole minute');
assert.equal(describeDuration(23 * 3600 + 12 * 60).en, '23 h 12 min');
assert.equal(describeDuration(86400).en, '24 h');

// ── The "it's ready" reminder ───────────────────────────────────────────────
const NOW = Date.parse('2026-12-05T12:00:00Z');
const min = 60_000;
assert.ok(isValidReminderEnd(NOW + 86400_000, NOW, 86400));
assert.ok(isValidReminderEnd(NOW + 5 * min, NOW, 86400));
assert.ok(isValidReminderEnd(NOW - 5 * min, NOW, 86400), 'a slow tap');
assert.ok(!isValidReminderEnd(NOW - 60 * min, NOW, 86400), 'long over');
assert.ok(!isValidReminderEnd(NOW + 86400_000 + 60 * min, NOW, 86400), 'later than the timer can end');
assert.ok(!isValidReminderEnd(NaN, NOW, 86400));

const reminder = timer.reminder!;
assert.deepEqual([reminder.type, reminder.category], ['maintenance', 'fertilizing']);
const row = timerReminderRow(reminder, new Date('2026-12-06T12:30:00Z'), 'Asia/Jerusalem', 'he', '/manuals/compost-tea');
assert.deepEqual([row.date, row.title, row.type, row.category], ['2026-12-06', 'תה הקומפוסט מוכן', 'maintenance', 'fertilizing']);
assert.deepEqual(row.notes.split('\n'), ['מוכן בסביבות השעה 14:30.', reminder.notes!.he, '/manuals/compost-tea']);
// the garden's own date and time
const late = timerReminderRow(reminder, new Date('2026-12-06T23:15:00Z'), 'Asia/Jerusalem', 'en', '/x');
assert.equal(late.date, '2026-12-07');
assert.ok(late.notes.startsWith('Ready at about 01:15.'));

// ── The next brew ───────────────────────────────────────────────────────────
assert.deepEqual(
  [calendar.task!.title.he, calendar.task!.offsetDays, calendar.task!.type, calendar.task!.category, calendar.task!.activityCode],
  ['הכנת תה קומפוסט', 14, 'maintenance', 'fertilizing', undefined],
);
assert.equal(TASK_CATEGORY_TAG[calendar.task!.category], 'fertilizer', 'an existing task category');
assert.equal(treatmentPlanRows([calendar.task!], '2026-12-05', 'he', { link: '/x' })[0].date, '2026-12-19');

// ── Related content ─────────────────────────────────────────────────────────
const articles = (articlesData as Array<ArticleSource & { comingSoon?: boolean }>).filter(a => !a.comingSoon).map(articleToContentItem);
const terms = cropMatchTerms((cropJson as unknown as CropData).crops);
const manuals = [bd500, bedPrep, garlicSpray, bd501, sowing, transplanting, compostPile, greenManure, manualJson]
  .map(m => manualToContentItem(m as unknown as Manual, null, terms));
const related = (title: string, extra: Record<string, string> = {}) =>
  relatedContentForTask({ title, type: 'custom', category: 'general', ...extra }, articles, manuals);
const top2 = (title: string, extra: Record<string, string> = {}) => related(title, extra).slice(0, 2).map(x => `${x.type}:${x.slug}`);
const dbg = (title: string) => `${title}: ${related(title).map(x => `${x.type}:${x.slug}:${x.score}`).join(', ')}`;
const BOTH = ['manual:compost-tea', 'article:compost-tea'];

for (const title of [
  'תה קומפוסט', 'תשרית קומפוסט', 'הכנת תה קומפוסט', 'להשקות בתה קומפוסט', 'לרסס תה קומפוסט על העגבניות', 'תה הקומפוסט מוכן',
  'Compost tea',
]) {
  assert.deepEqual(top2(title), BOTH, dbg(title));
}
for (const category of ['fertilizing', 'composting', 'watering', 'pest_control']) assert.deepEqual(top2('תה קומפוסט', { category }), BOTH, category);
assert.deepEqual(top2(calendar.task!.title.he, { category: 'fertilizing', type: 'maintenance', source_action: 'manual:compost-tea' }), BOTH);
for (const query of ['תה קומפוסט', 'תשרית קומפוסט']) {
  assert.deepEqual(searchContent(query, [...manuals, ...articles]).slice(0, 2).map(x => `${x.type}:${x.slug}`), BOTH, query);
}
// Other guides keep their tasks, although this manual is also tagged compost, soil and pests
const top = (title: string, extra: Record<string, string> = {}) => top2(title, extra)[0];
assert.equal(top('תרסיס שום'), 'manual:garlic-spray', dbg('תרסיס שום'));
assert.equal(top('כנימות על הוורדים', { category: 'pest_control' }), 'manual:garlic-spray', dbg('כנימות על הוורדים'));
assert.ok(!top('בדיקת מזיקים', { category: 'pest_control' }).endsWith(':compost-tea'));
assert.equal(top('ערימת קומפוסט'), 'manual:compost-pile', dbg('ערימת קומפוסט'));
assert.equal(top('להכין ערוגה חדשה'), 'manual:bed-prep', dbg('להכין ערוגה חדשה'));
assert.equal(top('זבל ירוק'), 'manual:green-manure', dbg('זבל ירוק'));
// A viewer who cannot see the draft gets the article
assert.equal(
  relatedContentForTask({ title: 'תה קומפוסט' }, articles, manuals.filter(m => m.slug !== 'compost-tea'))[0]?.slug,
  'compost-tea',
);

console.log('compostTea: all assertions passed');

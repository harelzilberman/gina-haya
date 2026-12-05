/**
 * Transplanting manual: the TRANSPLANT day check, its afternoon hours, the
 * crop's calendar tasks, the manual itself and related content.
 * Run with: npx tsx packages/shared/__tests__/transplanting.test.ts
 */
import assert from 'assert';
import cropJson from '../data/crops.json';
import manualsIndex from '../data/manuals/index.json';
import sounds from '../data/manuals/sounds.json';
import transplanting from '../data/manuals/transplanting.json';
import sowing from '../data/manuals/sowing-calendar.json';
import bd500 from '../data/manuals/bd500.json';
import bedPrep from '../data/manuals/bed-prep.json';
import garlicSpray from '../data/manuals/garlic-spray.json';
import bd501 from '../data/manuals/bd501.json';
import compostTea from '../data/manuals/compost-tea.json';
import nettleFerment from '../data/manuals/nettle-ferment.json';
import horsetailTea from '../data/manuals/horsetail-tea.json';
import greenManure from '../data/manuals/green-manure.json';
import articlesData from '../data/articles.json';
import { cropMatchTerms, findCrop, resolveCropTasks, type CropData } from '../src/utils/crops';
import {
  decideManualSchedule, evaluatePrepDay, isTransplantDay, suggestPrepDates, templateDefaultDate,
  type PrepDayInput,
} from '../src/utils/prepDayCheck';
import { activityNeedsCrop, isManualActivityCode, isPrepCode, MANUAL_ACTIVITY_LABELS } from '../src/constants/manualActivities';
import { afternoonWindow, dayHours, describeAfternoonWindow } from '../src/utils/prepHours';
import { treatmentPlanRows } from '../src/utils/treatmentPlan';
import { manualWidgetsOfType, stepWidgets } from '../src/utils/manualWidgets';
import { CONTENT_TAGS, isContentTag } from '../src/constants/contentTags';
import {
  articleToContentItem, manualToContentItem, normalizeForMatch, relatedContentForTask, tagsInText, type ArticleSource,
} from '../src/utils/contentMatch';
import type { Manual } from '../src/types/manual';

const crops = (cropJson as unknown as CropData).crops;
const manual = transplanting as unknown as Manual;

// ── TRANSPLANT day check ────────────────────────────────────────────────────
assert.ok(isManualActivityCode('TRANSPLANT') && !isPrepCode('TRANSPLANT') && activityNeedsCrop('TRANSPLANT'));
assert.equal(MANUAL_ACTIVITY_LABELS.TRANSPLANT.he, 'שתילה');

const day = (date: string, over: Partial<PrepDayInput> = {}): PrepDayInput => ({
  date, dayType: 'fruit', ascendingDescending: 'descending', nodeActive: false, perigeeActive: false,
  prep500Recommended: false, prep501Recommended: false, ...over,
});
assert.ok(isTransplantDay(day('2026-12-10')));
assert.ok(isTransplantDay(day('2026-12-10', { dayType: 'leaf' })), 'the element is only preferred');
assert.ok(!isTransplantDay(day('2026-12-10', { ascendingDescending: 'ascending' })), 'ascending moon');
assert.ok(!isTransplantDay(day('2026-12-10', { nodeActive: true })), 'node');
assert.ok(!isTransplantDay(day('2026-12-10', { nodeBlackoutToday: true })), 'node window spilling into the day');
assert.ok(!isTransplantDay(day('2026-12-10', { perigeeActive: true })), 'perigee');

const ctx = { element: 'fruit' as const };
{
  const match = evaluatePrepDay('TRANSPLANT', '2026-12-10', day('2026-12-10'), [], 'today', ctx);
  assert.ok(match.good && match.calendarRecommended && match.cooldownOk);
  assert.ok(match.reasons.every(r => r.he.endsWith('✓')));
  assert.ok(match.reasons.some(r => r.he === 'היום יום פרי, כמו הגידול — מומלץ ✓'));

  const other = evaluatePrepDay('TRANSPLANT', '2026-12-10', day('2026-12-10', { dayType: 'leaf' }), [], 'date', ctx);
  assert.ok(other.good && !other.calendarRecommended);
  assert.ok(other.reasons.every(r => r.he.endsWith('✓')), 'another element is not a problem');
  assert.ok(other.reasons.some(r => r.he === 'זה יום עלה. לגידול הזה עדיף יום פרי, אבל זה לא חובה ✓'));

  const up = evaluatePrepDay('TRANSPLANT', '2026-12-10', day('2026-12-10', { ascendingDescending: 'ascending' }), [], 'date', ctx);
  assert.ok(!up.good && !up.calendarRecommended);
  assert.equal(up.reasons[0].he, 'הירח עולה ביום הזה — שתילה מחכה לירח יורד.');
  const node = evaluatePrepDay('TRANSPLANT', '2026-12-10', day('2026-12-10', { nodeActive: true }), [], 'today', ctx);
  assert.equal(node.reasons[0].he, 'היום יום צומת — לא שותלים.');
  const peri = evaluatePrepDay('TRANSPLANT', '2026-12-10', day('2026-12-10', { perigeeActive: true }), [], 'date', ctx);
  assert.ok(!peri.good && peri.reasons.some(r => r.he.includes('פריגאה')));
  assert.ok(!evaluatePrepDay('TRANSPLANT', '2026-12-10', undefined, [], 'date', ctx).good, 'no calendar data');
  // A BD 500 history never blocks transplanting
  assert.ok(evaluatePrepDay('TRANSPLANT', '2026-12-10', day('2026-12-10'), [{ prepCode: 'BD500', date: '2026-12-10', source: 'applied' }], 'date', ctx).good);
}

const week: PrepDayInput[] = [
  day('2026-12-05', { ascendingDescending: 'ascending' }),
  day('2026-12-06', { nodeActive: true }),
  day('2026-12-07', { perigeeActive: true }),
  day('2026-12-08', { dayType: 'leaf' }),
  day('2026-12-09'),
];
assert.equal(templateDefaultDate({ offsetDays: 0, activityCode: 'TRANSPLANT' }, '2026-12-05', week, [], ctx), '2026-12-08', 'the next good day');
assert.deepEqual(suggestPrepDates('TRANSPLANT', '2026-12-06', '2026-12-05', week, [], 3, ctx), ['2026-12-08', '2026-12-09']);
{
  const bad = decideManualSchedule({ prep: 'TRANSPLANT', date: '2026-12-05', today: '2026-12-05', days: week, history: [], element: 'fruit' });
  assert.equal(bad.kind, 'notGoodDay');
  if (bad.kind === 'notGoodDay') {
    assert.ok(bad.warning.he.includes('לשתילה'));
    assert.ok(bad.reasons.length > 0 && bad.reasons.every(r => !r.he.endsWith('✓')));
  }
  assert.equal(decideManualSchedule({ prep: 'TRANSPLANT', date: '2026-12-08', today: '2026-12-05', days: week, history: [], element: 'fruit' }).kind, 'ok');
}

// ── The manual ──────────────────────────────────────────────────────────────
assert.deepEqual(manual.steps.map(s => s.id), ['gather', 'timing', 'prepare', 'plant', 'water', 'done']);
assert.deepEqual(manual.steps.map(s => s.clip), manual.steps.map(s => `transplant-${s.id}`));
assert.equal(manual.needsReview, true);
assert.equal(manual.category, 'sowing');
assert.equal(manual.estimatedMinutes, 40);
assert.deepEqual(manual.tags, ['sowing', 'transplanting']);
assert.ok(manual.tags.every(isContentTag));
for (const k of ['שתילה', 'לשתול', 'העברה לגינה']) {
  assert.ok((CONTENT_TAGS.transplanting.keywords as readonly string[]).includes(k), k);
  assert.ok(tagsInText(normalizeForMatch(k)).includes('transplanting'), k);
}
assert.ok(manual.review!.notes.includes('VALUES TO REVIEW') && manual.review!.sources.length > 0);
const entry = manualsIndex.find(m => m.slug === 'transplanting')!;
assert.deepEqual(entry.tags, manual.tags);
assert.deepEqual(entry.title, manual.title);
assert.equal(entry.stepCount, manual.steps.length);
assert.equal(entry.estimatedMinutes, manual.estimatedMinutes);
assert.equal(new Set(manualsIndex.map(m => m.order)).size, manualsIndex.length, 'unique order');
const soundNames = Object.keys(sounds);
assert.equal(manual.ambience!.music, 'music-bed');
assert.deepEqual(manual.steps.map(s => s.sound!.layer), ['evening-crickets', 'evening-crickets', 'soil-dig', 'soil-dig', 'water-pour', 'bees-garden']);
assert.ok(manual.steps.every(s => soundNames.includes(s.sound!.layer!)));
assert.equal(manual.steps[5].sound!.oneShot, 'chime');
for (const s of manual.steps) {
  for (const text of [s.title, s.chupchuLine, ...(s.body ? [s.body] : [])]) assert.ok(text.he && text.en, s.id);
}
assert.equal(manualWidgetsOfType(manual, 'equipment')[0].items.length, 6);
assert.deepEqual(stepWidgets(manual.steps[1]).map(w => w.type), ['cropPicker', 'timingCheck']);
assert.equal(manualWidgetsOfType(manual, 'cropPicker')[0].mode, 'transplant');

// ── Hours: from 2.5 h before sunset to sunset (the BD 500 afternoon) ────────
const check = manualWidgetsOfType(manual, 'timingCheck')[0];
assert.equal(check.activity, 'TRANSPLANT');
assert.equal(check.hours!.afternoonStartMinutesBeforeSunset, 150);
assert.equal(check.hours!.afternoonEndMinutesBeforeSunset, 0);
assert.ok(check.hours!.notes);
{
  const range = afternoonWindow(check.hours!, '2026-12-10', 32.1, 34.8, 'Asia/Jerusalem')!;
  const full = dayHours({ ...check.hours!, morningMinutesAfterSunrise: 0 }, '2026-12-10', 32.1, 34.8, 'Asia/Jerusalem')!;
  assert.equal(range.end, full.sunset);
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  assert.equal(minutes(range.end) - minutes(range.start), 150);
  assert.equal(describeAfternoonWindow(range).he, `אחר הצהריים ${range.start}–${range.end} (מומלץ)`);
  assert.equal(afternoonWindow(check.hours!, '2026-12-10', NaN, 34.8, 'Asia/Jerusalem'), null);
}

// ── The crop's tasks: transplant, then check three days later ───────────────
const calendar = manualWidgetsOfType(manual, 'addToCalendar')[0];
assert.equal(calendar.cropActivity, 'TRANSPLANT');
{
  const tasks = resolveCropTasks(calendar.tasks!, findCrop(crops, 'tomato')!);
  const rows = treatmentPlanRows(tasks, '2026-12-30', 'he', {
    link: '/manuals/transplanting',
    hoursOn: () => ({ afternoon: { start: '14:10', end: '16:40' } }),
  });
  assert.deepEqual(rows.map(r => r.title), ['שתילת עגבנייה', 'בדיקת שתילים חדשים']);
  assert.deepEqual(rows.map(r => r.date), ['2026-12-30', '2027-01-02']);
  assert.ok(rows.every(r => r.category === 'planting' && r.type === 'maintenance'));
  assert.equal(rows[0].notes, 'אחר הצהריים 14:10–16:40.\n/manuals/transplanting');
  assert.equal(rows[1].notes, '/manuals/transplanting', 'the check has no hours line');
  // No location: no hours line, nothing "undefined"
  const bare = treatmentPlanRows(tasks, '2026-12-30', 'he', { link: '/x', hoursOn: () => null });
  assert.equal(bare[0].notes, '/x');
}

// ── Related content ─────────────────────────────────────────────────────────
const articles = (articlesData as Array<ArticleSource & { comingSoon?: boolean }>).filter(a => !a.comingSoon).map(articleToContentItem);
const terms = cropMatchTerms(crops);
const manuals = [bd500, bedPrep, garlicSpray, bd501, sowing, transplanting, compostTea, nettleFerment, horsetailTea, greenManure].map(m => manualToContentItem(m as unknown as Manual, null, terms));
const related = (title: string, extra: Record<string, string> = {}) => relatedContentForTask({ title, type: 'custom', category: 'general', ...extra }, articles, manuals);
const top = (title: string, extra: Record<string, string> = {}) => { const r = related(title, extra)[0]; return r ? `${r.type}:${r.slug}` : 'nothing'; };
const dbg = (title: string) => `${title}: ${related(title).map(x => `${x.slug}:${x.score}`).join(', ')}`;

// Planting itself → the transplanting guide
for (const title of [
  'שתילה', 'לשתול', 'שתילת עגבניות', 'לשתול חסה בערוגה', 'ושתילה בגינה', 'לשתול שום', 'לשתול את השום', 'שתילת בצל',
  'העברה לגינה של העגבניות', 'Transplant tomatoes',
]) {
  assert.equal(top(title), 'manual:transplanting', dbg(title));
}
// A planting or seedling title about pests, disease or care → that topic's guide or article
for (const [title, wanted] of [
  ['כנימות בשתילת פלפל', 'manual:garlic-spray'], ['ריסוס כנימות בשתילים', 'manual:garlic-spray'],
  ['קימחון בשתילי מלפפון', 'manual:garlic-spray'], ['שבלולים בשתילי חסה', 'manual:garlic-spray'],
]) {
  assert.equal(top(title), wanted, dbg(title));
}
for (const title of ['מזיקים אחרי שתילה', 'מחלה בשתילים', 'Aphids on transplanted peppers']) {
  assert.ok(related(title).length > 0 && related(title)[0].tags.includes('pests'), dbg(title));
}
for (const title of ['דישון אחרי שתילה', 'לדשן שתילים']) assert.ok(related(title)[0]?.tags.includes('fertilizer'), dbg(title));
for (const title of ['השקיה אחרי שתילה', 'להשקות את השתילים', 'Water the seedlings']) assert.ok(related(title)[0]?.tags.includes('watering'), dbg(title));
// A seedling alone, or general care, is not planting
for (const title of ['שתילים', 'לקנות שתילים', 'Buy seedlings', 'שתילי פלפל', 'טיפול בשתילים']) {
  assert.notEqual(top(title), 'manual:transplanting', dbg(title));
}
assert.equal(top('לשתול חסה', { category: 'planting' }), 'manual:transplanting');
assert.equal(top('בדיקת שתילים חדשים', { category: 'planting', source_action: 'manual:transplanting' }), 'manual:transplanting');
assert.equal(top('שתילת גזר', { category: 'planting', source_action: 'manual:transplanting' }), 'manual:transplanting');

// A title that names the act of sowing still goes to the sowing guide
for (const title of ['זריעה', 'לזרוע', 'זריעה ושתילה', 'לזרוע או לשתול חסה', 'זריעת שתילים במגש', 'לזרוע זרעים לשתילים', 'זריעת שום', 'Sow seedlings']) {
  assert.equal(top(title), 'manual:sowing-calendar', dbg(title));
}
// Crop names without a planting-out word are unchanged
assert.equal(top('עגבניות'), 'manual:sowing-calendar');
assert.equal(top('זרעים'), 'manual:sowing-calendar');
assert.equal(top('שום'), 'manual:garlic-spray');
// Other guides keep their tasks, including their own booked ones
assert.equal(top('הערוגה מוכנה לשתילה', { category: 'planting', source_action: 'manual:bed-prep' }), 'manual:bed-prep');
assert.equal(top('בדיקת נביטה: גזר', { category: 'planting', source_action: 'manual:sowing-calendar' }), 'manual:sowing-calendar');
assert.equal(top('להכין ערוגה חדשה לעגבניות'), 'manual:bed-prep');
assert.equal(top('פרפרט 500', { category: 'bd_prep', type: 'biodynamic', source_action: 'prep500' }), 'manual:bd500');
assert.equal(top('תרסיס שום'), 'manual:garlic-spray');

// A viewer who cannot see the draft keeps the sowing guide for planting words
assert.equal(
  relatedContentForTask({ title: 'לשתול שום' }, articles, manuals.filter(m => m.slug !== 'transplanting'))[0]?.slug,
  'sowing-calendar',
);

assert.equal(manual.steps.find(s => s.id === 'prepare')!.chupchuLine.he, 'משקים את השתיל שעה לפני, וחופרים גומה ברוחב כפול מגוש השורשים.');

console.log('transplanting: all assertions passed');

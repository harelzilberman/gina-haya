/**
 * The horsetail-tea manual: the real JSON, computeHorsetailTea, the 1:10
 * dilution, the stir, the morning-only hours, the next-spray task and related content.
 * Run with: npx tsx packages/shared/__tests__/horsetailTea.test.ts
 */
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import manualJson from '../data/manuals/horsetail-tea.json';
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
import nettle from '../data/manuals/nettle-ferment.json';
import articlesData from '../data/articles.json';
import cropJson from '../data/crops.json';
import { computeHorsetailTea } from '../src/utils/horsetailTea';
import { computeDilution } from '../src/utils/dilution';
import { describeMorningWindow, prepDayHours, sunriseWindow } from '../src/utils/prepHours';
import { manualWidgetsOfType, stepWidgets } from '../src/utils/manualWidgets';
import { CONTENT_TAGS, isContentTag, TASK_CATEGORY_TAG } from '../src/constants/contentTags';
import { articleToContentItem, manualToContentItem, relatedContentForTask, searchContent, type ArticleSource } from '../src/utils/contentMatch';
import { cropMatchTerms, type CropData } from '../src/utils/crops';
import type { Manual, ManualDilutionCalculatorWidget, ManualHorsetailTeaCalculatorWidget } from '../src/types/manual';

const manual = manualJson as unknown as Manual;
const [tea, dilution] = manualWidgetsOfType(manual, 'calculator') as unknown as [ManualHorsetailTeaCalculatorWidget, ManualDilutionCalculatorWidget];
const timer = manualWidgetsOfType(manual, 'timer')[0];
const timing = manualWidgetsOfType(manual, 'timingCheck')[0];
const calendar = manualWidgetsOfType(manual, 'addToCalendar')[0];

// ── The manual ──────────────────────────────────────────────────────────────
const IDS = ['gather', 'boil', 'cool', 'stir', 'apply', 'done'];
assert.deepEqual(manual.steps.map(s => s.id), IDS);
assert.deepEqual(manual.steps.map(s => s.clip), IDS.map(id => (id === 'stir' ? 'bd500-stir' : `horsetail-${id}`)));
const registry = fs.readFileSync(path.join(__dirname, '../../manual-studio/src/clips/index.ts'), 'utf8');
for (const s of manual.steps) assert.ok(registry.includes(`'${s.clip}'`), `clip ${s.clip} is registered`);
assert.equal(manual.needsReview, true);
assert.equal(manual.category, bd500.category);
assert.equal(manual.estimatedMinutes, 100);
assert.equal(manual.prepCode, undefined);
assert.deepEqual(manual.tags, ['pests', 'bd508']);
assert.ok(manual.tags.every(isContentTag));
for (const word of ['508', 'שבטבט', 'טחב', 'קימחון', 'מחלות פטרייתיות']) {
  assert.ok((CONTENT_TAGS.bd508.keywords as readonly string[]).includes(word), word);
}
assert.equal(manual.title.he, 'תה שבטבט (508)');
assert.equal(manual.title.en, 'Horsetail tea (BD 508)');
assert.ok(manual.review!.notes.includes('VALUES TO REVIEW') && manual.review!.sources.length > 0);

const entry = manualsIndex.find(m => m.slug === 'horsetail-tea')!;
assert.deepEqual(entry.tags, manual.tags);
assert.deepEqual(entry.title, manual.title);
assert.equal(entry.category, manual.category);
assert.equal(entry.stepCount, manual.steps.length);
assert.equal(entry.estimatedMinutes, manual.estimatedMinutes);
assert.equal((entry as { extraTime?: { he: string } }).extraTime!.he, '+ 24 שעות המתנה');
assert.equal(new Set(manualsIndex.map(m => m.order)).size, manualsIndex.length, 'unique order');

assert.equal(manual.ambience!.music, 'music-bed');
assert.deepEqual(manual.steps.map(s => s.sound!.layer), ['birds-morning', 'pot-simmer', 'water-pour', 'water-stir', 'fine-mist-spray', 'dawn-chorus']);
assert.ok(manual.steps.every(s => Object.keys(sounds).includes(s.sound!.layer!)));
assert.deepEqual(manual.steps.map(s => s.sound!.oneShot ?? null), [null, null, null, null, null, 'chime']);

for (const s of manual.steps) {
  for (const text of [s.title, s.chupchuLine, ...(s.body ? [s.body] : []), ...(s.warning ? [s.warning] : [])]) assert.ok(text.he && text.en, s.id);
}
assert.ok(!/ץ'ופ|צופצו|צ׳ופצ׳ו/.test(JSON.stringify(manual)), "Chupchu spelled צ'ופצ'ו (medial צ)");
assert.ok(manual.steps.at(-1)!.chupchuLine.he.endsWith("צ'יפ ✦"));
assert.equal(manualWidgetsOfType(manual, 'equipment')[0].items.length, 7);
assert.ok(manualWidgetsOfType(manual, 'equipment')[0].items.some(i => i.text.he === 'דלי ומקל ערבוב'));
assert.deepEqual(
  manual.steps.map(s => stepWidgets(s).map(w => w.type)),
  [['equipment'], ['calculator', 'timer'], ['calculator'], ['timer'], ['timingCheck'], ['addToCalendar']],
);
// The standard sprayer warning, word for word
assert.deepEqual(manual.steps.find(s => s.id === 'apply')!.warning, garlicSpray.steps.find(s => s.id === 'spray')!.warning);
// Food safety, in its own box on the same step
assert.deepEqual(manual.steps.find(s => s.id === 'apply')!.extraWarnings!.map(w => w.he), ['לא מרססים עלים של ירקות למאכל בשבוע שלפני הקטיף, ושוטפים היטב לפני האכילה.']);
assert.ok(manual.steps.find(s => s.id === 'apply')!.extraWarnings![0].en.includes('week before harvest'));
assert.equal(manual.steps.find(s => s.id === 'boil')!.warning!.he, 'זהירות, הסיר והתה חמים מאוד: מסננים רק אחרי שהתה התקרר.');
// No synthetic chemicals anywhere (the warning names them only to forbid them)
const withoutWarnings = JSON.stringify(manual.steps.map(({ warning: _w, ...s }) => s));
for (const bad of ['כימי', 'קוטל', 'herbicide', 'insecticide', 'pesticide', 'fungicide', 'chemical']) assert.ok(!withoutWarnings.includes(bad), bad);

// ── computeHorsetailTea ─────────────────────────────────────────────────────
assert.equal(tea.kind, 'horsetail-tea');
const p = tea.params;
assert.equal(p.gramsPerLiter, 25);
assert.ok(p.notes!.includes('VALUES TO REVIEW'));
const grams = (l: number) => computeHorsetailTea(l, p).horsetailGrams;
assert.equal(grams(1), 25);
assert.equal(grams(2), 50);
assert.equal(grams(10), 250);
assert.equal(grams(0.5), 13, 'rounds up to a whole gram');
assert.equal(grams(0.2), 5, 'no float noise');
assert.equal(grams(1.4), 35, 'no float noise');
for (const bad of [0, -2, NaN, Infinity, null, undefined]) {
  assert.deepEqual(computeHorsetailTea(bad, p), { waterLiters: 0, horsetailGrams: 0 });
}

// ── The timers and the 1:10 dilution ──────────────────────────────────────────
assert.deepEqual([timer.durationSec, timer.alternateEverySec, timer.persistent, timer.label!.he], [1800, undefined, true, 'בישול']);
const stirTimer = manualWidgetsOfType(manual, 'timer')[1];
const stir500 = stepWidgets((bd500 as unknown as Manual).steps.find(s => s.id === 'stir')!).find(w => w.type === 'timer') as typeof stirTimer;
assert.deepEqual([stirTimer.durationSec, stirTimer.alternateEverySec, stirTimer.labels], [1200, stir500.alternateEverySec, stir500.labels]);
assert.ok(timer.doneText!.he && !timer.doneText!.he.includes('הפרפרט'), 'not the stirring message');
assert.equal(dilution.kind, 'dilution');
assert.deepEqual(dilution.params.options.map(o => [o.concentrateParts, o.waterParts]), [[1, 10]]);
const mix = computeDilution(6, dilution.params.options[0], dilution.params.roundConcentrateTo);
assert.deepEqual([mix.concentrateLiters, mix.waterLiters], [0.54, 5.46]);
assert.equal(computeDilution(10, dilution.params.options[0], dilution.params.roundConcentrateTo).concentrateLiters, 0.9);

// ── Morning hours, no day rule ──────────────────────────────────────────────
assert.deepEqual([timing.prepCode, timing.activity], [undefined, undefined]);
const rule = timing.sunriseHours!;
assert.equal(rule.morningMinutesAfterSunrise, 90);
assert.ok(rule.notes!.includes('VALUES TO REVIEW'));
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
for (const date of ['2026-12-21', '2026-06-21']) {
  const window = sunriseWindow(rule, date, 32.47, 34.98, 'Asia/Jerusalem')!;
  const bd501Morning = prepDayHours('BD501', date, 32.47, 34.98, 'Asia/Jerusalem')!.morning;
  assert.equal(window.end, bd501Morning.end, 'both end 90 minutes after sunrise');
  assert.equal(minutes(window.end) - minutes(window.start), 90, 'starts at sunrise: no pre-sunrise part');
  assert.equal(minutes(window.start) - minutes(bd501Morning.start), 60, 'BD 501 opens an hour earlier');
  assert.equal(describeMorningWindow(window).he, `בוקר ${window.start}–${window.end}`);
}
assert.equal(sunriseWindow(rule, '2026-06-21', 78.2, 15.6, 'Arctic/Longyearbyen'), null, 'no sunrise');

// ── The next spray, 7 days on ───────────────────────────────────────────────
const task = calendar.task!;
assert.deepEqual(
  [task.title.he, task.offsetDays, task.type, task.category, task.activityCode, calendar.prepCode],
  ['ריסוס תה שבטבט', 7, 'maintenance', 'pest_control', undefined, undefined],
);
assert.equal(TASK_CATEGORY_TAG[task.category], 'pests', 'an existing task category');

// ── Related content ─────────────────────────────────────────────────────────
const articles = (articlesData as Array<ArticleSource & { comingSoon?: boolean }>).filter(a => !a.comingSoon).map(articleToContentItem);
const terms = cropMatchTerms((cropJson as unknown as CropData).crops);
const manuals = [bd500, bedPrep, garlicSpray, bd501, sowing, transplanting, compostPile, greenManure, compostTea, nettle, manualJson]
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
const HORSETAIL = 'manual:horsetail-tea';
const GARLIC = 'manual:garlic-spray';

for (const title of [
  'שבטבט', 'תה שבטבט', 'להכין את השבטבט', 'לרסס שבטבט על העגבניות', 'תשרית שבטבט', '508', 'פרפרט 508', 'ריסוס 508',
  'טחב', 'טחב על הגפן', 'מחלה פטרייתית', 'המחלה הפטרייתית בוורדים', 'מחלות פטרייתיות', 'Horsetail tea', 'BD 508', 'fungal disease on the vine',
]) {
  for (const category of ['general', 'pest_control']) assert.equal(top(title, { category }), HORSETAIL, `${category} ${dbg(title)}`);
}
// Powdery mildew stays with the garlic spray (manual, then its article)…
for (const title of ['קימחון', 'קימחון על הקישואים', 'לטפל בקימחון', 'הקימחון חזר', 'קימחון, מחלה פטרייתית', 'powdery mildew']) {
  for (const category of ['general', 'pest_control']) {
    assert.deepEqual(related(title, { category }).slice(0, 2).map(x => `${x.type}:${x.slug}`), [GARLIC, 'article:garlic-spray'], `${category} ${dbg(title)}`);
  }
}
// …unless the task also names 508 / horsetail, in the title or the notes
for (const title of ['קימחון 508', 'שבטבט נגד קימחון', 'לרסס 508 על הקימחון', 'horsetail for powdery mildew']) {
  assert.equal(top(title), HORSETAIL, dbg(title));
}
assert.equal(top('קימחון על הקישואים', { notes: 'לרסס תה שבטבט' }), HORSETAIL);
assert.equal(top('קימחון על הקישואים', { notes: 'פרפרט 508' }), HORSETAIL);
assert.equal(top('קימחון', { notes: '/manuals/horsetail-tea' }), GARLIC, 'a link is not a mention');

// The task the manual books links back to it
assert.equal(top(task.title.he, { category: 'pest_control', type: 'maintenance', source_action: 'manual:horsetail-tea' }), HORSETAIL);
assert.equal(top(task.title.he, { category: 'pest_control' }), HORSETAIL);
// Garlic and general pest tasks do not move here
for (const title of ['שום', 'תרסיס שום', 'תרסיס שום נגד טחב', 'כנימות', 'פייחת', 'זחלים', 'הדברה', 'לטפל בעגבניות', 'כנימות על הוורדים']) {
  assert.notEqual(top(title, { category: 'pest_control' }), HORSETAIL, dbg(title));
}
// Other guides keep theirs
assert.equal(top('תשרית סרפד'), 'manual:nettle-ferment', dbg('תשרית סרפד'));
assert.equal(top('תה קומפוסט'), 'manual:compost-tea', dbg('תה קומפוסט'));
assert.equal(top('501'), 'manual:bd501');
assert.equal(top('507'), 'manual:compost-pile');
assert.ok((related('תשרית שבטבט').find(x => x.slug === 'nettle-ferment')?.score ?? 0) < 60, 'a horsetail brew is not the nettle one');
// Search
const search = (q: string) => searchContent(q, [...manuals, ...articles])[0]?.slug;
for (const query of ['שבטבט', '508', 'טחב', 'תה שבטבט', 'מחלה פטרייתית']) assert.equal(search(query), 'horsetail-tea', query);
assert.equal(search('קימחון'), 'garlic-spray');
assert.equal(search('פייחת'), 'garlic-spray');
// A viewer who cannot see the draft gets nothing of it, and nothing else is boosted
const hidden = manuals.filter(m => m.slug !== 'horsetail-tea');
assert.ok(relatedContentForTask({ title: 'תה שבטבט' }, articles, hidden).every(x => x.slug !== 'horsetail-tea'));
assert.ok(relatedContentForTask({ title: 'קימחון' }, articles, hidden)[0].score < 60);

console.log('horsetailTea: all assertions passed');
export {};

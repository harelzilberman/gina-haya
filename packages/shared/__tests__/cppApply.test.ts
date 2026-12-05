/**
 * The cpp-apply manual: the real JSON, computeCppDose, the CPP hours, the day /
 * 21-day spacing rules, sound, and related content.
 * Run with: npx tsx packages/shared/__tests__/cppApply.test.ts
 */
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import manualJson from '../data/manuals/cpp-apply.json';
import bd500 from '../data/manuals/bd500.json';
import bd501 from '../data/manuals/bd501.json';
import garlic from '../data/manuals/garlic-spray.json';
import index from '../data/manuals/index.json';
import sounds from '../data/manuals/sounds.json';
import articlesData from '../data/articles.json';
import { computeCppDose, computePrepDose, computeBd500Dose, computeBd501Dose, PREP_DOSE_INFO } from '../src/utils/prepDose';
import { prepDayHours, describePrepDayHours, describePrepStirHint, PREP_HOURS_RULES } from '../src/utils/prepHours';
import { evaluatePrepDay, decideManualSchedule, type PrepDayInput } from '../src/utils/prepDayCheck';
import { manualWidgetsOfType } from '../src/utils/manualWidgets';
import { resolveAmbience, resolveStepSound } from '../src/utils/manualSound';
import {
  articleToContentItem,
  manualToContentItem,
  relatedContentForTask,
  searchContent,
  type ArticleSource,
} from '../src/utils/contentMatch';
import { normalizePrepCode } from '../src/constants/bdPrepRules';
import { countedPrepCodeOfTask, filterPlannablePrepTasks } from '../src/utils/taskHygiene';
import type { Manual, PrepDoseParams, SoundManifest } from '../src/types/manual';

const manual = manualJson as unknown as Manual;
const dir = path.join(__dirname, '../data/manuals');
const allManuals = index.map(e => JSON.parse(fs.readFileSync(path.join(dir, `${e.slug}.json`), 'utf8')) as Manual);

// ── The manual ──────────────────────────────────────────────────────────────
{
  assert.equal(manual.slug, 'cpp-apply');
  assert.equal(manual.prepCode, 'CPP');
  assert.equal(manual.needsReview, true);
  assert.equal(manual.category, bd500.category);
  assert.deepEqual(manual.tags, ['cpp', 'compost', 'soil']);
  assert.equal(manual.estimatedMinutes, 45);
  const entry = index.find(e => e.slug === 'cpp-apply')!;
  assert.deepEqual(entry.tags, manual.tags);
  assert.deepEqual(entry.title, manual.title);
  assert.equal(entry.category, manual.category);
  assert.equal(entry.stepCount, manual.steps.length);
  assert.equal(new Set(index.map(e => e.order)).size, index.length, 'unique order');
  assert.deepEqual(manual.steps.map(s => s.id), ['gather', 'timing', 'dose', 'stir', 'apply', 'done']);
  assert.deepEqual(manual.steps.map(s => s.clip), ['cpp-gather', 'cpp-timing', 'cpp-dose', 'bd500-stir', 'cpp-apply', 'cpp-done']);
  const registry = fs.readFileSync(path.join(__dirname, '../../manual-studio/src/clips/index.ts'), 'utf8');
  for (const s of manual.steps) assert.ok(registry.includes(`'${s.clip}'`), `clip ${s.clip} is registered`);
  for (const s of manual.steps) {
    for (const text of [s.title, s.chupchuLine, s.body, s.warning]) {
      if (text) assert.ok(text.he.trim() && text.en.trim(), `${s.id}: he + en`);
    }
  }
  assert.equal(manualWidgetsOfType(manual, 'equipment')[0].items.length, 5);
  assert.equal(manualWidgetsOfType(manual, 'timingCheck')[0].prepCode, 'CPP');
  assert.equal(manualWidgetsOfType(manual, 'addToCalendar')[0].prepCode, 'CPP');
  const timer = manualWidgetsOfType(manual, 'timer')[0];
  const timer500 = manualWidgetsOfType(bd500 as unknown as Manual, 'timer')[0];
  assert.equal(timer.durationSec, 1200);
  assert.equal(timer.alternateEverySec, timer500.alternateEverySec);
  assert.deepEqual(timer.labels, timer500.labels);
  assert.ok(timer.doneText?.he, 'its own done text: the default one says a full hour');
  const general = (garlic as unknown as Manual).steps.find(s => s.id === 'spray')!.warning!;
  const warning = manual.steps.find(s => s.id === 'apply')!.warning!;
  assert.equal(warning.he, `${general.he} שאריות כאלה פוגעות גם בפרפרט.`);
  assert.ok(warning.en.startsWith(general.en));
}

// ── Dose ────────────────────────────────────────────────────────────────────
{
  assert.equal(computeCppDose, computePrepDose, 'one calculation for every prep');
  assert.equal(computeBd500Dose, computePrepDose);
  assert.equal(computeBd501Dose, computePrepDose);
  const w = manualWidgetsOfType(manual, 'calculator')[0];
  assert.equal(w.kind, 'cpp-dose');
  const p = w.params as PrepDoseParams;
  assert.deepEqual(
    [p.gramsPerM2, p.waterLitersPerM2, p.minGrams, p.minWaterLiters, p.roundGramsTo, p.roundLitersTo],
    [0.05, 0.01, 10, 4, 0.5, 0.5],
  );
  assert.ok(p.notes?.includes('240 g/ha stirred 20 min in 35–50 L'));
  assert.ok(p.notes?.startsWith('Values to review'));

  let d = computeCppDose(50, p);
  assert.deepEqual([d.grams, d.liters, d.isMinimumBatch, d.buckets], [10, 4, true, null]);
  assert.equal(d.minimumBatchCoversM2, 200);
  for (const area of [0, -3, NaN]) assert.deepEqual([computeCppDose(area, p).grams, computeCppDose(area, p).liters], [10, 4]);
  assert.equal(computeCppDose(200, p).isMinimumBatch, true);
  // grams and water round up to half steps
  d = computeCppDose(405, p);
  assert.deepEqual([d.grams, d.liters, d.isMinimumBatch], [20.5, 4.5, false]);
  d = computeCppDose(1000, p);
  assert.deepEqual([d.grams, d.liters, d.buckets], [50, 10, null]);
  d = computeCppDose(2500, p);
  assert.deepEqual([d.grams, d.liters, d.buckets], [125, 25, 3]);

  // The calculator's wording
  assert.equal(PREP_DOSE_INFO['cpp-dose'].name.he, 'קומפוסט בור פרה (CPP)');
  assert.ok(PREP_DOSE_INFO['cpp-dose'].stirNote.he.includes('עשרים דקות'));
  for (const m of [bd500, bd501]) {
    const kind = manualWidgetsOfType(m as unknown as Manual, 'calculator')[0].kind as 'bd500-dose' | 'bd501-dose';
    assert.ok(PREP_DOSE_INFO[kind].stirNote.he.includes('שעה שלמה'));
  }
}

// ── Hours: the BD 500 windows with a 20-minute stir ─────────────────────────
{
  const rule = PREP_HOURS_RULES.CPP!;
  assert.equal(rule.profile, 'afternoon');
  assert.equal(rule.stirMinutes * 60, manualWidgetsOfType(manual, 'timer')[0].durationSec);
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  for (const date of ['2026-12-21', '2026-06-21']) {
    const h = prepDayHours('CPP', date, 32.47, 34.98, 'Asia/Jerusalem')!;
    const h500 = prepDayHours('BD500', date, 32.47, 34.98, 'Asia/Jerusalem')!;
    assert.deepEqual(h.morning, h500.morning);
    assert.deepEqual([h.afternoon!.start, h.afternoon!.end], [h500.afternoon!.start, h500.afternoon!.end]);
    assert.ok(Math.abs(toMin(h.sunset) - toMin(h.afternoon!.stirBy) - 50) <= 5, `${date}: start by 50 min before sunset`);
    assert.ok(describePrepDayHours(h).he.startsWith('אחר הצהריים'));
    assert.ok(describePrepStirHint(h).he.includes(h.afternoon!.stirBy));
  }
}

// ── Which days: as BD 500, with 21 days between CPPs ────────────────────────
{
  const day = (date: string, extra: Partial<PrepDayInput> = {}): PrepDayInput => ({
    date, ascendingDescending: 'descending', nodeActive: false, prep500Recommended: false, prep501Recommended: false, ...extra,
  });
  assert.equal(evaluatePrepDay('CPP', '2026-04-22', day('2026-04-22'), []).good, true, 'descending moon');
  assert.equal(evaluatePrepDay('CPP', '2026-04-22', day('2026-04-22', { nodeActive: true }), []).good, false, 'node');
  assert.equal(evaluatePrepDay('CPP', '2026-04-22', day('2026-04-22', { ascendingDescending: 'ascending' }), []).good, false);
  const book = (history: Parameters<typeof evaluatePrepDay>[3]) =>
    decideManualSchedule({ prep: 'CPP', date: '2026-04-22', today: '2026-04-01', days: [day('2026-04-22')], history });
  assert.equal(book([{ prepCode: 'CPP', date: '2026-04-02', source: 'scheduled' }]).kind, 'cooldown', '20 days');
  assert.equal(book([{ prepCode: 'CPP', date: '2026-04-01', source: 'applied' }]).kind, 'ok', '21 days');
  assert.equal(book([{ prepCode: 'BD500', date: '2026-04-22', source: 'scheduled' }]).kind, 'ok', 'no rule against a 500');
}

// ── The calendar star, and the names CPP goes by ────────────────────────────
{
  const day: PrepDayInput = { date: '2026-04-22', ascendingDescending: 'descending', nodeActive: false, prep500Recommended: false, prep501Recommended: false };
  assert.equal(evaluatePrepDay('CPP', day.date, day, []).calendarRecommended, false, 'day type unknown');
  assert.equal(evaluatePrepDay('CPP', day.date, { ...day, dayType: 'leaf' }, []).calendarRecommended, false, 'good, not a root day');
  assert.equal(evaluatePrepDay('CPP', day.date, { ...day, dayType: 'leaf' }, []).good, true, 'root days are preferred, not required');
  const root = evaluatePrepDay('CPP', day.date, { ...day, dayType: 'root' }, []);
  assert.equal(root.calendarRecommended, true);
  assert.ok(root.reasons.some(r => r.he.includes('יום שורש — מומלץ')), JSON.stringify(root.reasons));
  assert.equal(evaluatePrepDay('CPP', day.date, { ...day, dayType: 'root', nodeActive: true }, []).calendarRecommended, false);
  assert.equal(evaluatePrepDay('CPP', day.date, { ...day, dayType: 'root', ascendingDescending: 'ascending' }, []).calendarRecommended, false);

  // 21 days: only real applications count
  assert.equal(countedPrepCodeOfTask({ title: 'יישום קומפוסט בור פרה (CPP)', source_action: 'manual:cpp-apply', type: 'biodynamic' }), 'CPP');
  for (const task of [
    { title: 'לקנות CPP', type: 'custom', source_action: null },
    { title: 'קומפוסט חבית בערוגות', type: 'biodynamic', source_action: null },
    { title: 'CPP', type: 'maintenance', source_action: 'manual:cpp-apply' },
  ]) assert.equal(countedPrepCodeOfTask(task), null, task.title);
  assert.equal(countedPrepCodeOfTask({ title: 'להזמין פרפרט 500', type: 'custom' }), 'BD500', 'other preps unchanged');
  const batch = filterPlannablePrepTasks(
    [{ title: 'לקנות CPP', date: '2026-04-22' }, { title: 'להכין אזור ל-CPP', date: '2026-04-24' }],
    [day, { ...day, date: '2026-04-24' }], [],
  );
  assert.equal(batch.keep.length, 2, 'a task that only mentions CPP does not start the 21 days');
  for (const name of ['CPP', 'cow pat pit', 'barrel compost', 'יישום קומפוסט בור פרה', 'קומפוסט חבית']) assert.equal(normalizePrepCode(name), 'CPP', name);
  assert.notEqual(normalizePrepCode('קומפוסט בחבית'), 'CPP', 'composting in a barrel');
}

// ── Sound ───────────────────────────────────────────────────────────────────
{
  assert.deepEqual(manual.ambience, { music: 'music-bed' });
  assert.deepEqual(manual.steps.map(s => [s.sound?.layer, s.sound?.oneShot]), [
    ['cow-pasture', undefined], ['birds-morning', undefined], ['water-pour', undefined],
    ['water-stir', undefined], ['water-drops-soil', undefined], ['bees-garden', 'chime'],
  ]);
  const manifest = sounds as unknown as SoundManifest;
  const asset = (p: string) => p;
  assert.ok(resolveAmbience(manual.ambience, manifest, asset)!.musicUrls.length > 0);
  for (const s of manual.steps) {
    assert.ok(resolveStepSound(s.sound, manifest, asset)!.layerUrls.length > 0, `${s.id}: layer exists`);
  }
}

// ── Related content: CPP tasks → this manual first ──────────────────────────
{
  const articles = (articlesData as Array<ArticleSource & { comingSoon?: boolean }>)
    .filter(a => !a.comingSoon).map(articleToContentItem);
  const manuals = allManuals.map(m => manualToContentItem({ ...m, keywords: index.find(e => e.slug === m.slug)!.keywords }, null));
  const url = (r: { type: string; slug: string }) => `${r.type}:${r.slug}`;
  const titles = [
    'CPP', 'cpp', 'בור פרה', 'קומפוסט חבית', 'קומפוסט בור פרה', 'יישום CPP', 'ליישם את ה-CPP בערוגות',
    'קומפוסט מבור הפרה', 'להוסיף CPP לערימת קומפוסט', 'cow pat pit', 'Apply barrel compost',
  ];
  for (const title of titles) {
    for (const category of ['general', 'composting']) {
      const r = relatedContentForTask({ title, type: 'custom', category }, articles, manuals);
      assert.equal(url(r[0]), 'manual:cpp-apply', `${title} (${category}) → ${r.map(x => `${url(x)}:${x.score}`).join(', ')}`);
    }
  }
  assert.equal(url(relatedContentForTask({ title: 'CPP' }, articles, manuals)[1]), 'article:cpp', 'the article follows');
  for (const source_action of ['manual:cpp-apply', '']) {
    const r = relatedContentForTask({ title: 'יישום קומפוסט בור פרה (CPP)', category: 'bd_prep', type: 'biodynamic', source_action }, articles, manuals);
    assert.equal(url(r[0]), 'manual:cpp-apply');
  }
  for (const q of ['CPP', 'בור פרה', 'קומפוסט חבית']) {
    assert.equal(url(searchContent(q, [...manuals, ...articles])[0]), 'manual:cpp-apply', `search ${q}`);
  }
  // A task that is not about CPP keeps the guide it had before this manual existed
  const without = manuals.filter(m => m.slug !== 'cpp-apply');
  const others = [
    { title: 'להפוך את ערימת הקומפוסט', category: 'composting' },
    { title: 'קומפוסט', category: 'composting' },
    { title: 'לבנות ערימת קומפוסט' },
    { title: 'להכין ערוגה חדשה' },
    { title: 'חיפוי קרקע' },
    { title: 'לעבוד את האדמה' },
    { title: 'תה קומפוסט' },
    { title: 'זבל ירוק' },
    { title: 'פרפרט 500', category: 'bd_prep', type: 'biodynamic', source_action: 'prep500' },
  ];
  for (const task of others) {
    const now = relatedContentForTask(task, articles, manuals)[0];
    const before = relatedContentForTask(task, articles, without)[0];
    assert.equal(url(now), url(before), task.title);
  }
}

console.log('cppApply: all assertions passed');

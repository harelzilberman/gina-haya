/**
 * The bd501 manual: the real JSON, computeBd501Dose, the morning-only hours
 * profile, the 501 day / spacing rules, sound, and related content.
 * Run with: npx tsx packages/shared/__tests__/bd501.test.ts
 */
import assert from 'assert';
import fs from 'fs';
import path from 'path';
import manualJson from '../data/manuals/bd501.json';
import bd500 from '../data/manuals/bd500.json';
import bedPrep from '../data/manuals/bed-prep.json';
import garlic from '../data/manuals/garlic-spray.json';
import index from '../data/manuals/index.json';
import sounds from '../data/manuals/sounds.json';
import articlesData from '../data/articles.json';
import { computeBd501Dose } from '../src/utils/bd501Dose';
import {
  PREP_HOURS_RULES,
  prepDayHours,
  describePrepDayHours,
  describePrepStirHint,
  describePrepTaskNote,
} from '../src/utils/prepHours';
import { evaluatePrepDay, decideManualSchedule, type PrepDayInput } from '../src/utils/prepDayCheck';
import { manualWidgetsOfType } from '../src/utils/manualWidgets';
import { resolveAmbience, resolveStepSound } from '../src/utils/manualSound';
import {
  articleToContentItem,
  manualToContentItem,
  relatedContentForTask,
  type ArticleSource,
} from '../src/utils/contentMatch';
import type { Bd501DoseParams, Manual, SoundManifest } from '../src/types/manual';

const manual = manualJson as unknown as Manual;

// ── The manual ──────────────────────────────────────────────────────────────
{
  assert.equal(manual.slug, 'bd501');
  assert.equal(manual.prepCode, 'BD501');
  assert.equal(manual.needsReview, true);
  assert.equal(manual.category, bd500.category);
  assert.deepEqual(manual.tags, ['bd501']);
  assert.equal(manual.estimatedMinutes, 90);
  const entry = index.find(e => e.slug === 'bd501')!;
  assert.deepEqual(entry.tags, manual.tags);
  assert.deepEqual(entry.title, manual.title);
  assert.equal(entry.category, manual.category);
  assert.equal(entry.stepCount, manual.steps.length);
  assert.equal(new Set(index.map(e => e.order)).size, index.length, 'unique order');
  assert.deepEqual(manual.steps.map(s => s.id), ['gather', 'timing', 'dose', 'stir', 'apply', 'done']);
  assert.deepEqual(manual.steps.map(s => s.clip), ['bd501-gather', 'bd501-timing', 'bd501-dose', 'bd500-stir', 'bd501-mist', 'bd501-done']);
  const registry = fs.readFileSync(path.join(__dirname, '../../manual-studio/src/clips/index.ts'), 'utf8');
  for (const s of manual.steps) assert.ok(registry.includes(`'${s.clip}'`), `clip ${s.clip} is registered`);
  for (const s of manual.steps) {
    for (const text of [s.title, s.chupchuLine, s.body, s.warning]) {
      if (text) assert.ok(text.he.trim() && text.en.trim(), `${s.id}: he + en`);
    }
    assert.ok(!/צ'ופץ|ץ'ו/.test(s.chupchuLine.he), 'צ\'ופצ\'ו keeps a medial צ');
  }
  assert.equal(manualWidgetsOfType(manual, 'timingCheck')[0].prepCode, 'BD501');
  assert.equal(manualWidgetsOfType(manual, 'addToCalendar')[0].prepCode, 'BD501');
  const timer = manualWidgetsOfType(manual, 'timer')[0];
  const timer500 = manualWidgetsOfType(bd500 as unknown as Manual, 'timer')[0];
  assert.deepEqual(timer, timer500, 'the same stirring timer as BD 500');
  assert.equal(timer.durationSec, 3600);
  // The sprayer warning: garlic-spray's general wording plus the prep sentence
  const general = (garlic as unknown as Manual).steps.find(s => s.id === 'spray')!.warning!;
  const warning = manual.steps.find(s => s.id === 'apply')!.warning!;
  assert.equal(warning.he, `${general.he} גם שאריות קטנות פוגעות בפרפרט.`);
  assert.ok(warning.en.startsWith(general.en));
}

// ── Dose ────────────────────────────────────────────────────────────────────
{
  const w = manualWidgetsOfType(manual, 'calculator')[0];
  assert.equal(w.kind, 'bd501-dose');
  const p = w.params as Bd501DoseParams;
  assert.deepEqual(
    [p.gramsPerM2, p.waterLitersPerM2, p.minGrams, p.minWaterLiters, p.roundGramsTo, p.roundLitersTo],
    [0.00025, 0.0033, 0.5, 5, 0.1, 1],
  );
  assert.ok(p.notes?.includes('1 g in 10–15 L per acre'));

  // Home garden: the minimum batch
  let d = computeBd501Dose(50, p);
  assert.deepEqual([d.grams, d.liters, d.isMinimumBatch, d.buckets], [0.5, 5, true, null]);
  for (const area of [0, -3, NaN]) assert.deepEqual([computeBd501Dose(area, p).grams, computeBd501Dose(area, p).liters], [0.5, 5]);
  assert.ok(Math.abs(d.minimumBatchCoversM2 - 5 / 0.0033) < 1e-6, 'water limits what the minimum covers');
  assert.equal(computeBd501Dose(1500, p).isMinimumBatch, true);
  // Above it: liters round up to a whole liter, grams stay at the minimum
  d = computeBd501Dose(1600, p);
  assert.deepEqual([d.grams, d.liters, d.isMinimumBatch], [0.5, 6, false]);
  // One acre: 1.1 g (rounded up from 1.01), 14 L, two 10 L buckets
  d = computeBd501Dose(4047, p);
  assert.deepEqual([d.grams, d.liters, d.buckets], [1.1, 14, 2]);
  // 4 dunam = exactly 1 g, 14 L
  d = computeBd501Dose(4000, p);
  assert.deepEqual([d.grams, d.liters], [1, 14]);
  // No float dust
  assert.equal(computeBd501Dose(2800, p).grams, 0.7);
  assert.equal(computeBd501Dose(2900, p).grams, 0.8);
}

// ── Hours: a morning window only ────────────────────────────────────────────
{
  const rule = PREP_HOURS_RULES.BD501!;
  assert.equal(rule.profile, 'morning');
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  for (const date of ['2026-12-21', '2026-06-21']) {
    const h = prepDayHours('BD501', date, 32.47, 34.98, 'Asia/Jerusalem')!;
    assert.equal(h.afternoon, null, 'no afternoon window');
    assert.ok(Math.abs(toMin(h.sunrise) - toMin(h.morning.start) - 60) <= 5, `${date}: opens 1 h before sunrise`);
    assert.ok(Math.abs(toMin(h.morning.end) - toMin(h.sunrise) - 90) <= 5, `${date}: closes 1.5 h after sunrise`);
    assert.equal(h.morning.stirFrom, h.morning.start);
    assert.equal(describePrepDayHours(h).he, `בוקר ${h.morning.start}–${h.morning.end} (מומלץ)`);
    assert.equal(describePrepStirHint(h).he, `התחילו לערבב בשעה ${h.morning.start}`);
    assert.equal(
      describePrepTaskNote(h).he,
      `מומלץ בבוקר ${h.morning.start}–${h.morning.end}: התחילו לערבב בשעה ${h.morning.start} ויישמו מיד בסיום.`,
    );
    assert.ok(!describePrepDayHours(h).en.includes('Afternoon'));
  }
  // BD 500 keeps both windows and its task note
  const h = prepDayHours('BD500', '2026-12-21', 32.47, 34.98, 'Asia/Jerusalem')!;
  assert.ok(h.afternoon);
  assert.equal(h.morning.stirFrom, undefined);
  assert.equal(
    describePrepTaskNote(h).he,
    `מומלץ אחר הצהריים ${h.afternoon!.start}–${h.afternoon!.end}: התחילו לערבב ב-${h.afternoon!.stirFrom} ויישמו מיד בסיום, עד השקיעה. אפשרי גם בבוקר ${h.morning.start}–${h.morning.end}.`,
  );
  assert.equal(prepDayHours('BD501', '2026-06-21', 78.2, 15.6, 'Arctic/Longyearbyen'), null);
}

// ── Which days: the calendar's own 501 rule + the spacing rules ─────────────
{
  const day = (date: string, extra: Partial<PrepDayInput> = {}): PrepDayInput => ({
    date, ascendingDescending: 'ascending', nodeActive: false, prep500Recommended: false, prep501Recommended: false, ...extra,
  });
  assert.equal(evaluatePrepDay('BD501', '2026-04-10', day('2026-04-10'), []).good, true, 'ascending moon');
  assert.equal(evaluatePrepDay('BD501', '2026-04-10', day('2026-04-10', { nodeActive: true }), []).good, false, 'node');
  assert.equal(evaluatePrepDay('BD501', '2026-04-10', day('2026-04-10', { ascendingDescending: 'descending' }), []).good, false);
  // A descending day the calendar marks for 501 is good, and the reason says so truthfully
  const marked = evaluatePrepDay('BD501', '2026-04-10', day('2026-04-10', { ascendingDescending: 'descending', prep501Recommended: true }), []);
  assert.equal(marked.good, true);
  assert.equal(marked.calendarRecommended, true);
  assert.ok(marked.reasons.some(r => r.he.startsWith('הירח יורד') && r.he.endsWith('✓')));
  assert.ok(!marked.reasons.some(r => r.he.startsWith('הירח עולה')));
  // Spacing: 14 days between 501s, never on a 500 day, 7 days after a 500
  const book = (history: Parameters<typeof evaluatePrepDay>[3]) =>
    decideManualSchedule({ prep: 'BD501', date: '2026-04-10', today: '2026-04-01', days: [day('2026-04-10')], history });
  assert.equal(book([{ prepCode: 'BD501', date: '2026-03-28', source: 'scheduled' }]).kind, 'cooldown');
  assert.equal(book([{ prepCode: 'BD501', date: '2026-03-27', source: 'applied' }]).kind, 'ok');
  assert.equal(book([{ prepCode: 'BD500', date: '2026-04-10', source: 'scheduled' }]).kind, 'cooldown');
  assert.equal(book([{ prepCode: 'BD500', date: '2026-04-04', source: 'applied' }]).kind, 'cooldown');
  assert.equal(book([{ prepCode: 'BD500', date: '2026-04-03', source: 'applied' }]).kind, 'ok');
}

// ── Sound ───────────────────────────────────────────────────────────────────
{
  assert.deepEqual(manual.ambience, { music: 'music-bed-morning' });
  assert.deepEqual(manual.steps.map(s => [s.sound?.layer, s.sound?.oneShot]), [
    ['dawn-chorus', undefined], ['dawn-chorus', undefined], ['water-pour', undefined],
    ['water-stir', undefined], ['fine-mist-spray', undefined], ['dawn-chorus', 'chime'],
  ]);
  const manifest = sounds as unknown as SoundManifest;
  const asset = (p: string) => p;
  assert.ok(resolveAmbience(manual.ambience, manifest, asset)!.musicUrls.length > 0);
  for (const s of manual.steps) {
    assert.ok(resolveStepSound(s.sound, manifest, asset)!.layerUrls.length > 0, `${s.id}: layer exists`);
  }
}

// ── Related content: 501 / silica / quartz tasks → this manual first ────────
{
  const articles = (articlesData as Array<ArticleSource & { comingSoon?: boolean }>)
    .filter(a => !a.comingSoon).map(articleToContentItem);
  const manuals = [bd500, bedPrep, garlic, manualJson].map(m => manualToContentItem(m, null));
  const titles = [
    '501', 'פרפרט 501', 'ריסוס 501 בבוקר', 'יישום פרפרט 501', 'סיליקה', 'קוורץ', 'להזמין סיליקה',
    'ריסוס הסיליקה על העגבניות', 'לטחון קוורץ', 'BD 501', 'Spray horn silica', 'quartz',
  ];
  for (const title of titles) {
    const r = relatedContentForTask({ title, type: 'custom', category: 'general' }, articles, manuals);
    assert.equal(`${r[0]?.type}:${r[0]?.slug}`, 'manual:bd501', `${title} → ${r.map(x => `${x.type}:${x.slug}:${x.score}`).join(', ')}`);
  }
  for (const task of [
    { title: 'פרפרט 501', category: 'bd_prep', type: 'biodynamic', source_action: 'prep501' },
    { title: 'יישום פרפרט 501', category: 'bd_prep', type: 'biodynamic', source_action: 'manual:bd501' },
  ]) {
    const r = relatedContentForTask(task, articles, manuals);
    assert.equal(`${r[0].type}:${r[0].slug}`, 'manual:bd501');
  }
  const r500 = relatedContentForTask({ title: 'פרפרט 500', category: 'bd_prep', type: 'biodynamic', source_action: 'prep500' }, articles, manuals);
  assert.equal(`${r500[0].type}:${r500[0].slug}`, 'manual:bd500');
}

console.log('bd501: all assertions passed');

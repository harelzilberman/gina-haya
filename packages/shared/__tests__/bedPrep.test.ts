/**
 * The bed-prep manual: compost calculator, soil-test rules (the real JSON),
 * SOIL_WORK day logic and the addToCalendar task template.
 * Run with: npx tsx packages/shared/__tests__/bedPrep.test.ts
 */
import assert from 'assert';
import manual from '../data/manuals/bed-prep.json';
import index from '../data/manuals/index.json';
import { computeCompostVolume, clampCompostLayer } from '../src/utils/compostVolume';
import { evaluateSoilTest } from '../src/utils/soilTest';
import {
  evaluatePrepDay,
  decideManualSchedule,
  isSoilWorkDay,
  suggestPrepDates,
  templateDefaultDate,
  type PrepDayInput,
} from '../src/utils/prepDayCheck';
import type { Manual, ManualSoilTestWidget, CompostVolumeParams, ManualAddToCalendarWidget } from '../src/types/manual';
import type { PrepEvent } from '../src/constants/bdPrepRules';

const m = manual as unknown as Manual;
const widget = <T>(type: string, kind?: string) =>
  m.steps.map(s => s.widget).find(w => w?.type === type && (!kind || (w as { kind?: string }).kind === kind)) as T;

// ── Data shape ──────────────────────────────────────────────────────────────
{
  const entry = index.find(e => e.slug === 'bed-prep')!;
  assert.ok(entry, 'in index.json');
  assert.equal(entry.stepCount, m.steps.length);
  assert.equal(m.steps.length, 9);
  assert.equal(m.needsReview, true);
  assert.equal(m.prepCode, undefined, 'not a BD prep manual: no cooldown');
  assert.deepEqual(m.steps.map(s => s.id), ['gather', 'timing', 'soil-test', 'weeds', 'loosen', 'compost', 'bd500', 'mulch', 'done']);
  assert.equal(new Set(m.steps.map(s => s.id)).size, m.steps.length, 'unique step ids');
  assert.equal(m.steps.find(s => s.id === 'bd500')!.clip, 'bd500-spray', 'reuses the BD 500 spray clip');
  for (const s of m.steps) {
    for (const lang of ['he', 'en'] as const) {
      assert.ok(s.title[lang] && s.chupchuLine[lang], `${s.id} ${lang} text`);
      assert.ok(!/צ׳ופצ׳ו|צופצו/.test(s.chupchuLine[lang]), 'Chupchu spelled צ\'ופצ\'ו');
    }
  }
  // No synthetic chemicals recommended anywhere: the only mention is the herbicide warning.
  const text = JSON.stringify(m.steps.map(s => [s.title, s.chupchuLine, s.body, s.widget]));
  for (const bad of ['דשן כימי', 'קוטל', 'herbicide', 'pesticide', 'NPK', 'Roundup', 'glyphosate']) {
    assert.ok(!text.includes(bad), `no "${bad}" outside the warning`);
  }
  assert.ok(m.steps.find(s => s.id === 'weeds')!.warning!.he.includes('קוטלי עשבים'));
}

// ── computeCompostVolume (1 cm on 1 m² = 10 L) ──────────────────────────────
{
  const p = widget<{ params: CompostVolumeParams }>('calculator', 'compost-volume').params;
  assert.deepEqual(
    [p.litersPerM2PerCm, p.defaultLayerCm, p.minLayerCm, p.maxLayerCm, p.wheelbarrowLiters, p.bagLiters],
    [10, 3, 1, 8, 80, 50],
  );

  // 3 m × 1.2 m × 3 cm = 108 L → 2 wheelbarrows (80 L), 3 bags (50 L)
  assert.deepEqual(computeCompostVolume({ lengthM: 3, widthM: 1.2 }, 3, p), { areaM2: 3.5999999999999996, layerCm: 3, liters: 108, wheelbarrows: 2, bags: 3 });
  // area wins over length × width
  assert.equal(computeCompostVolume({ areaM2: 10, lengthM: 1, widthM: 1 }, 2, p).liters, 200);
  // exact multiples don't round up a container: 160 L = 2 wheelbarrows, 100 L = 2 bags
  assert.equal(computeCompostVolume({ areaM2: 8 }, 2, p).wheelbarrows, 2);
  assert.equal(computeCompostVolume({ areaM2: 5 }, 2, p).bags, 2);
  // fractional liters round up
  assert.equal(computeCompostVolume({ areaM2: 1.01 }, 1, p).liters, 11);
  // the layer is clamped to 1–8 cm; missing → the default 3
  assert.equal(computeCompostVolume({ areaM2: 1 }, 20, p).layerCm, 8);
  assert.equal(computeCompostVolume({ areaM2: 1 }, 0.2, p).layerCm, 1);
  assert.equal(clampCompostLayer(null, p), 3);
  assert.equal(clampCompostLayer(NaN, p), 3);
  // nothing to spread
  assert.deepEqual(computeCompostVolume({ lengthM: 3 }, 3, p), { areaM2: 0, layerCm: 3, liters: 0, wheelbarrows: 0, bags: 0 });
  assert.equal(computeCompostVolume({ areaM2: -4 }, 3, p).liters, 0);
}

// ── Soil test rules (from the JSON) ─────────────────────────────────────────
{
  const w = widget<ManualSoilTestWidget>('soilTest');
  assert.deepEqual(w.questions.map(q => q.id), ['worms', 'squeeze', 'smell']);
  const ids = (r: ReturnType<typeof evaluateSoilTest>) => r.matched.map(x => x.id);

  // Incomplete → no result yet
  const partial = evaluateSoilTest(w, { worms: 'many', squeeze: 'good' });
  assert.equal(partial.complete, false);
  assert.deepEqual(partial.advice, []);
  // An unknown answer counts as unanswered
  assert.equal(evaluateSoilTest(w, { worms: 'lots', squeeze: 'good', smell: 'forest' }).complete, false);

  // All good → the healthy-soil advice and a thin 2.5 cm layer
  const good = evaluateSoilTest(w, { worms: 'many', squeeze: 'good', smell: 'forest' });
  assert.equal(good.complete, true);
  assert.deepEqual(ids(good), []);
  assert.equal(good.advice[0].he, 'אדמה חיה ובריאה! שכבת קומפוסט דקה (2–3 ס"מ) מספיקה.');
  assert.equal(good.compostCm, 2.5);
  // 5–9 worms is enough too
  assert.deepEqual(ids(evaluateSoilTest(w, { worms: 'some', squeeze: 'good', smell: 'faint' })), []);

  // Sandy → thicker layer
  const sandy = evaluateSoilTest(w, { worms: 'some', squeeze: 'sandy', smell: 'forest' });
  assert.deepEqual(ids(sandy), ['sandy']);
  assert.equal(sandy.compostCm, 4.5);

  // Clay + no worms + sour: three pieces of advice, in JSON order; no layer recommendation
  const heavy = evaluateSoilTest(w, { worms: 'none', squeeze: 'clay', smell: 'sour' });
  assert.deepEqual(ids(heavy), ['clay', 'few-worms', 'sour']);
  assert.equal(heavy.advice.length, 3);
  assert.equal(heavy.compostCm, null, 'calculator keeps its default');
  assert.ok(heavy.advice[0].he.includes('אל תוסיפו חול לבד'));

  // 1–4 worms is "few"; sandy + few → the sandy layer wins
  const sandyFew = evaluateSoilTest(w, { worms: 'few', squeeze: 'sandy', smell: 'forest' });
  assert.deepEqual(ids(sandyFew), ['sandy', 'few-worms']);
  assert.equal(sandyFew.compostCm, 4.5);
}

// ── SOIL_WORK days ──────────────────────────────────────────────────────────
function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
/** 2027-03-01 … 2027-03-31: descending 10–16, a node on the 12th, perigee on the 13th, root days 14 + 15. */
const TODAY = '2027-03-01';
const days: PrepDayInput[] = Array.from({ length: 31 }, (_, i) => {
  const dom = i + 1;
  return {
    date: addDays(TODAY, i),
    ascendingDescending: dom >= 10 && dom <= 16 ? 'descending' : 'ascending',
    nodeActive: dom === 12,
    perigeeActive: dom === 13,
    dayType: dom === 14 || dom === 15 ? 'root' : 'leaf',
    prep500Recommended: false,
    prep501Recommended: false,
  };
});
const day = (dom: number) => days[dom - 1];
const prepHistory: PrepEvent[] = [{ prepCode: 'BD500', date: '2027-03-11', source: 'applied' }];
{
  assert.equal(isSoilWorkDay(day(10)), true);
  assert.equal(isSoilWorkDay(day(5)), false, 'ascending');
  assert.equal(isSoilWorkDay(day(12)), false, 'node');
  assert.equal(isSoilWorkDay(day(13)), false, 'perigee');
  assert.equal(isSoilWorkDay({ ...day(10), nodeActive: false, nodeBlackoutToday: true }), false, 'node blackout wins over nodeActive');

  const leaf = evaluatePrepDay('SOIL_WORK', day(10).date, day(10), prepHistory);
  assert.equal(leaf.good, true, 'BD prep history never blocks soil work');
  assert.equal(leaf.cooldownOk, true);
  assert.equal(leaf.conflict, null);
  assert.equal(leaf.calendarRecommended, false, 'not a root day');
  assert.deepEqual(leaf.reasons.map(r => r.he), ['הירח יורד ביום הזה ✓']);

  const root = evaluatePrepDay('SOIL_WORK', day(14).date, day(14), [], 'today');
  assert.equal(root.good, true);
  assert.equal(root.calendarRecommended, true, 'root day = calendar pick');
  assert.deepEqual(root.reasons.map(r => r.he), ['הירח יורד היום ✓', 'היום יום שורש — הכי טוב לעבודת אדמה ✓']);

  const node = evaluatePrepDay('SOIL_WORK', day(12).date, day(12), []);
  assert.equal(node.good, false);
  assert.ok(node.reasons[0].he.includes('יום צומת'));
  const perigee = evaluatePrepDay('SOIL_WORK', day(13).date, day(13), []);
  assert.equal(perigee.good, false);
  assert.ok(perigee.reasons.some(r => r.he.includes('פריגאה')));
  const asc = evaluatePrepDay('SOIL_WORK', day(5).date, day(5), []);
  assert.ok(asc.reasons.some(r => r.he.includes('עבודת אדמה מחכה לירח יורד')));
  const missing = evaluatePrepDay('SOIL_WORK', '2027-05-01', undefined, []);
  assert.equal(missing.good, false);

  // Scheduling: no cooldown kind ever; a not-good day suggests good ones
  const d = decideManualSchedule({ prep: 'SOIL_WORK', date: day(12).date, today: TODAY, days, history: prepHistory });
  assert.equal(d.kind, 'notGoodDay');
  if (d.kind === 'notGoodDay') {
    assert.deepEqual(d.suggestedDates, ['2027-03-10', '2027-03-11', '2027-03-14']);
    assert.ok(d.warning.he.includes('עבודת אדמה'));
  }
  assert.deepEqual(decideManualSchedule({ prep: 'SOIL_WORK', date: day(11).date, today: TODAY, days, history: prepHistory }), { kind: 'ok', forced: false });
  assert.deepEqual(suggestPrepDates('SOIL_WORK', day(20).date, TODAY, days, []), ['2027-03-14', '2027-03-15', '2027-03-16']);

  // BD 500 on the same days is unchanged (cooldown after the 500 on the 11th)
  assert.equal(evaluatePrepDay('BD500', day(13).date, day(13), prepHistory).cooldownOk, false);
}

// ── addToCalendar task template ─────────────────────────────────────────────
{
  const w = widget<ManualAddToCalendarWidget>('addToCalendar');
  assert.ok(w.task && !w.prepCode, 'a task template, not a prep');
  assert.deepEqual(
    { ...w.task!, notes: undefined },
    {
      title: { he: 'הערוגה מוכנה לשתילה', en: 'The bed is ready for planting' },
      offsetDays: 14, type: 'maintenance', category: 'planting', activityCode: 'SOIL_WORK', notes: undefined,
    },
  );
  // today 1 Mar + 14 = 15 Mar: a good root day → itself
  assert.equal(templateDefaultDate(w.task!, TODAY, days), '2027-03-15');
  // today 2 Mar + 14 = 16 Mar → still good
  assert.equal(templateDefaultDate(w.task!, '2027-03-02', days), '2027-03-16');
  // today 3 Mar + 14 = 17 Mar: ascending to the end of the data → falls back to today + 14
  assert.equal(templateDefaultDate(w.task!, '2027-03-03', days), '2027-03-17');
  // from before the window: the first good day on or after today + offset, skipping node + perigee
  assert.equal(templateDefaultDate({ offsetDays: 11, activityCode: 'SOIL_WORK' }, TODAY, days), '2027-03-14');
  assert.equal(templateDefaultDate({ offsetDays: 9, activityCode: 'SOIL_WORK' }, TODAY, days), '2027-03-10');
  // no activity → any day: exactly today + offset
  assert.equal(templateDefaultDate({ offsetDays: 14 }, TODAY, days), '2027-03-15');
  assert.equal(templateDefaultDate({ offsetDays: 0 }, TODAY, []), TODAY);
}

console.log('bedPrep: all assertions passed');

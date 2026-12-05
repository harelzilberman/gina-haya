/**
 * The garlic-spray manual: the real JSON, computeGarlicRecipe (scaling,
 * rounding, merged warnings, the baking-soda rule), the treatment plan and the
 * spraying hours.
 * Run with: npx tsx packages/shared/__tests__/garlicSpray.test.ts
 */
import assert from 'assert';
import manual from '../data/manuals/garlic-spray.json';
import index from '../data/manuals/index.json';
import {
  computeGarlicRecipe,
  clampBatchLiters,
  spoonAmount,
  formatSpoons,
  formatGarlic,
  formatLiters,
} from '../src/utils/garlicRecipe';
import { buildTreatmentPlan, groupTreatmentPlan, treatmentPlanRows, slotHoursLine } from '../src/utils/treatmentPlan';
import { dayHours, prepDayHours } from '../src/utils/prepHours';
import { stepWidgets, manualWidgetsOfType } from '../src/utils/manualWidgets';
import type { Manual, PestRecipeParams } from '../src/types/manual';

const m = manual as unknown as Manual;
const recipe = manualWidgetsOfType(m, 'pestRecipe')[0];
const plan = manualWidgetsOfType(m, 'treatmentPlan')[0];
const p: PestRecipeParams = recipe.params;
const ids = (r: { additives: Array<{ id: string }> }) => r.additives.map(a => a.id);

// ── Data shape ──────────────────────────────────────────────────────────────
{
  const entry = index.find(e => e.slug === 'garlic-spray')!;
  assert.ok(entry, 'in index.json');
  assert.equal(entry.stepCount, m.steps.length);
  assert.deepEqual(entry.tags, ['pests']);
  assert.equal(entry.estimatedMinutes, 20);
  assert.equal(m.needsReview, true);
  assert.deepEqual(m.tags, ['pests']);
  assert.equal(m.category, 'pests');
  assert.equal(m.prepCode, undefined, 'not a BD prep: no cooldown, no moon rule');
  assert.deepEqual(m.steps.map(s => s.id), ['gather', 'problem', 'steep', 'strain', 'test', 'spray', 'plan', 'done']);
  assert.deepEqual(m.steps.map(s => s.clip), m.steps.map(s => `garlic-${s.id}`));
  assert.equal(m.title.he, 'תרסיס שום טבעי');
  assert.equal(m.summary.he, 'מכינים תרסיס שום, מוסיפים את התוספת שמתאימה למזיק, ומרססים פעמיים ביום שלושה ימים ברציפות.');

  // Step 2: the recipe, then the link to the article's table
  const problem = m.steps.find(s => s.id === 'problem')!;
  assert.deepEqual(stepWidgets(problem).map(w => w.type), ['pestRecipe', 'articleLink']);
  const link = stepWidgets(problem)[1] as { slug: string; label: { he: string } };
  assert.equal(link.slug, 'garlic-spray');
  assert.equal(link.label.he, 'לטבלת התוספות המלאה');

  // Step 3: a persistent two-hour steep, no stirring alternation
  const timer = manualWidgetsOfType(m, 'timer')[0];
  assert.equal(timer.durationSec, 7200);
  assert.equal(timer.persistent, true);
  assert.equal(timer.alternateEverySec, undefined);
  assert.equal(timer.label?.he, 'השרייה');

  // No moon / day rule anywhere
  assert.equal(manualWidgetsOfType(m, 'timingCheck').length, 0);
  assert.ok(plan.tasks.every(t => !t.activityCode));

  for (const s of m.steps) {
    for (const lang of ['he', 'en'] as const) {
      assert.ok(s.title[lang] && s.chupchuLine[lang], `${s.id} ${lang} text`);
    }
  }
  const all = JSON.stringify(m);
  assert.ok(!/ץ'ופ|צופצו|צ׳ופצ׳ו/.test(all), "Chupchu spelled צ'ופצ'ו (medial צ)");
  assert.ok(m.steps.find(s => s.id === 'done')!.chupchuLine.he.endsWith("צ'יפ ✦"));

  // Dish soap is never offered: only the one note says why
  assert.ok(!p.additives.some(a => /soap|סבון/i.test(a.id + a.label.he + a.label.en)));
  assert.equal(p.dishSoapNote.he, 'סבון כלים לא מומלץ: הוא דטרגנט סינתטי ועלול לשרוף עלים. התחליף הטבעי הוא שמן צמחי.');
  // No synthetic chemicals recommended: herbicide etc. only in the sprayer warning
  // (sources are citations, e.g. "homemade pesticides", not advice)
  const noWarning = JSON.stringify(m.steps.map(s => [s.title, s.chupchuLine, s.body, stepWidgets(s)]), (k, v) => (k === 'sources' || k === 'notes' ? undefined : v));
  for (const bad of ['דשן כימי', 'קוטל', 'herbicide', 'insecticide', 'pesticide']) {
    assert.ok(!noWarning.includes(bad), `no "${bad}" outside the warning`);
  }
  assert.ok(m.steps.find(s => s.id === 'spray')!.warning!.he.startsWith('אזהרה: אל תשתמשו במרסס שהיה בו פעם רעל'));

  // Every constant lives in the JSON, with its sources
  assert.deepEqual(p.batch, { defaultLiters: 1, minLiters: 0.5, maxLiters: 20, stepLiters: 0.5 });
  assert.deepEqual(p.strengths.map(s => [s.id, s.label.he, s.clovesPerLiter ?? null, s.headsPerLiter ?? null]),
    [['regular', 'רגיל', 3, null], ['strong', 'חזק', 5, null], ['extra', 'חזק מאוד', null, 1]]);
  assert.ok((p.sources ?? []).length >= 3);
  assert.ok(plan.hours?.notes);
}

// ── Scaling garlic + water ──────────────────────────────────────────────────
{
  const r = (liters: number, strength: string) => computeGarlicRecipe(p, { liters, strength, problems: [] });
  assert.deepEqual(r(1, 'regular').garlic, { cloves: 3 });
  assert.deepEqual(r(2, 'regular').garlic, { cloves: 6 });
  assert.deepEqual(r(0.5, 'regular').garlic, { cloves: 2 }, '1.5 cloves → round up to 2');
  assert.deepEqual(r(0.5, 'strong').garlic, { cloves: 3 }, '2.5 cloves → 3');
  assert.deepEqual(r(10, 'strong').garlic, { cloves: 50 });
  assert.deepEqual(r(1, 'extra').garlic, { heads: 1 });
  assert.deepEqual(r(2.5, 'extra').garlic, { heads: 2.5 });
  assert.deepEqual(r(0.7, 'extra').garlic, { heads: 1 }, 'heads round up to the half');
  assert.deepEqual(r(0.5, 'extra').garlic, { heads: 0.5 });
  assert.equal(r(3, 'regular').waterLiters, 3);
  assert.equal(r(1, 'no-such').strength.id, 'regular', 'unknown strength → default');

  // Batch range 0.5–20 L
  assert.equal(clampBatchLiters(50, p), 20);
  assert.equal(clampBatchLiters(0.1, p), 0.5);
  assert.equal(clampBatchLiters(Number.NaN, p), 1);
  assert.equal(clampBatchLiters(-2, p), 1);
  assert.equal(r(100, 'regular').liters, 20);
  assert.deepEqual(r(100, 'regular').garlic, { cloves: 60 });
}

// ── Spoon rounding (½ tsp steps, 3 tsp = 1 tbsp, 5 ml a teaspoon) ───────────
{
  const u = p.units;
  assert.deepEqual(spoonAmount(1, u), { totalTsp: 1, tbsp: 0, tsp: 1, ml: 5 });
  assert.deepEqual(spoonAmount(0.5, u), { totalTsp: 0.5, tbsp: 0, tsp: 0.5, ml: 2.5 });
  assert.deepEqual(spoonAmount(0.1, u), { totalTsp: 0.5, tbsp: 0, tsp: 0.5, ml: 2.5 }, 'never below half a teaspoon');
  assert.deepEqual(spoonAmount(1.2, u), { totalTsp: 1, tbsp: 0, tsp: 1, ml: 5 });
  assert.deepEqual(spoonAmount(1.3, u), { totalTsp: 1.5, tbsp: 0, tsp: 1.5, ml: 7.5 });
  assert.deepEqual(spoonAmount(3, u), { totalTsp: 3, tbsp: 1, tsp: 0, ml: 15 });
  assert.deepEqual(spoonAmount(4.5, u), { totalTsp: 4.5, tbsp: 1, tsp: 1.5, ml: 22.5 });
  assert.deepEqual(spoonAmount(20, u), { totalTsp: 20, tbsp: 6, tsp: 2, ml: 100 });

  assert.equal(formatSpoons(spoonAmount(0.5, u), 'he'), 'חצי כפית');
  assert.equal(formatSpoons(spoonAmount(1, u), 'he'), 'כפית');
  assert.equal(formatSpoons(spoonAmount(1.5, u), 'he'), 'כפית וחצי');
  assert.equal(formatSpoons(spoonAmount(2.5, u), 'he'), '2½ כפיות');
  assert.equal(formatSpoons(spoonAmount(3, u), 'he'), 'כף');
  assert.equal(formatSpoons(spoonAmount(3.5, u), 'he'), 'כף וחצי כפית');
  assert.equal(formatSpoons(spoonAmount(4, u), 'he'), 'כף וכפית');
  assert.equal(formatSpoons(spoonAmount(20, u), 'he'), '6 כפות ו-2 כפיות');
  assert.equal(formatSpoons(spoonAmount(20, u), 'en'), '6 tbsp + 2 tsp');
  assert.equal(formatSpoons(spoonAmount(0.5, u), 'en'), '½ tsp');
  assert.equal(formatSpoons(spoonAmount(4.5, u), 'en'), '1 tbsp + 1½ tsp');

  assert.equal(formatGarlic({ cloves: 1 }, 'he'), 'שן שום אחת');
  assert.equal(formatGarlic({ cloves: 4 }, 'he'), '4 שיני שום');
  assert.equal(formatGarlic({ heads: 0.5 }, 'he'), 'חצי ראש שום');
  assert.equal(formatGarlic({ heads: 1 }, 'he'), 'ראש שום אחד');
  assert.equal(formatGarlic({ heads: 1.5 }, 'he'), 'ראש שום וחצי');
  assert.equal(formatGarlic({ heads: 2.5 }, 'he'), '2½ ראשי שום');
  assert.equal(formatGarlic({ heads: 2.5 }, 'en'), '2½ heads of garlic');
  assert.equal(formatGarlic({ cloves: 3 }, 'en'), '3 garlic cloves');
  assert.equal(formatLiters(1, 'he'), 'ליטר אחד');
  assert.equal(formatLiters(2.5, 'he'), '2.5 ליטר');
}

// ── Additives by problem, scaled ────────────────────────────────────────────
{
  const run = (problems: string[], liters = 1, optional: string[] = []) =>
    computeGarlicRecipe(p, { liters, strength: 'regular', problems, optional });

  // Aphids: oil 1 tsp/L, neem offered as optional
  const soft = run(['soft'], 2);
  assert.deepEqual(ids(soft), ['oil']);
  assert.deepEqual(soft.additives[0].amount, { totalTsp: 2, tbsp: 0, tsp: 2, ml: 10 });
  assert.deepEqual(soft.optionalChoices.map(o => [o.id, o.chosen]), [['neem', false]]);
  assert.ok(soft.mixNote, 'oil → the shake / pure-soap note');
  assert.equal(soft.mixNote!.he, 'שמן לא מתערבב עם מים: נערו את המרסס לעתים קרובות, או הוסיפו כמה טיפות סבון טהור (קסטיליה או אשלג)');
  const softNeem = run(['soft'], 2, ['neem']);
  assert.deepEqual(ids(softNeem), ['oil', 'neem']);
  assert.equal(softNeem.additives[1].reason, 'optional');
  assert.deepEqual(softNeem.optionalChoices.map(o => [o.id, o.chosen]), [['neem', true]]);
  // An optional additive only counts when a chosen problem offers it
  assert.deepEqual(ids(run(['caterpillars'], 1, ['neem'])), ['pepper']);

  // Caterpillars: hot pepper 1 tsp/L, or 1–2 crushed peppers per liter
  const cat = run(['caterpillars'], 2);
  assert.deepEqual(ids(cat), ['pepper']);
  assert.deepEqual(cat.additives[0].alternative, { min: 2, max: 4, label: p.additives.find(a => a.id === 'pepper')!.alternative!.label });
  assert.equal(cat.mixNote, null, 'pepper mixes: no oil note');
  assert.deepEqual(run(['caterpillars'], 0.5).additives[0].alternative!.min, 1);

  // Mites: pepper + neem (neem no longer optional)
  const mites = run(['mites']);
  assert.deepEqual(ids(mites), ['pepper', 'neem']);
  assert.ok(mites.additives.every(a => a.reason === 'problem'));
  assert.deepEqual(run(['soft', 'mites']).optionalChoices, [], 'neem needed → not offered as optional');

  // Animals: pepper
  assert.deepEqual(ids(run(['animals'])), ['pepper']);

  // Prevention: garlic only, oil optional
  const prev = run(['prevention']);
  assert.deepEqual(ids(prev), []);
  assert.deepEqual(prev.warnings, []);
  assert.equal(prev.mixNote, null);
  assert.deepEqual(ids(run(['prevention'], 1, ['oil'])), ['oil']);
  assert.deepEqual(ids(run([])), [], 'nothing chosen → garlic only');

  // Several problems: each additive once, at its per-liter rate (not summed)
  const many = run(['soft', 'caterpillars', 'mites', 'animals', 'mildew'], 3);
  assert.deepEqual(ids(many), ['oil', 'pepper', 'neem', 'soda']);
  for (const a of many.additives) assert.deepEqual(a.amount, { totalTsp: 3, tbsp: 1, tsp: 0, ml: 15 }, `${a.id}: 1 tsp/L × 3 L`);
}

// ── Merged warnings ─────────────────────────────────────────────────────────
{
  const w = computeGarlicRecipe(p, { liters: 1, strength: 'regular', problems: ['mites', 'caterpillars', 'animals'] }).warnings;
  assert.deepEqual(w.map(x => x.additive), ['pepper', 'neem'], 'once each, in the JSON order');
  assert.equal(w[0].text.he, 'מרחיק ועלול לפגוע גם במאביקים ובחרקים מועילים. עבדו עם כפפות ומשקפי מגן, ואל תגעו בעיניים.');
  assert.equal(w[1].text.he, 'מוצר קנוי. לא לרסס בחום ולא על פרחים.');
  const all = computeGarlicRecipe(p, { liters: 1, strength: 'regular', problems: ['soft', 'mites', 'mildew'] }).warnings;
  assert.deepEqual(all.map(x => x.additive), ['oil', 'pepper', 'neem', 'soda']);
  assert.equal(new Set(all.map(x => x.text.he)).size, all.length);
}

// ── Baking soda: never without oil, never above 1 tsp/L ─────────────────────
{
  const mildew = computeGarlicRecipe(p, { liters: 2, strength: 'regular', problems: ['mildew'] });
  assert.deepEqual(ids(mildew), ['oil', 'soda']);
  const soda = mildew.additives.find(a => a.id === 'soda')!;
  assert.equal(soda.tspPerLiter, 1);
  assert.deepEqual(soda.amount, { totalTsp: 2, tbsp: 0, tsp: 2, ml: 10 });
  assert.ok(mildew.mixNote);

  // Even if the data asked for more soda and forgot the oil, the rules hold
  const bad: PestRecipeParams = JSON.parse(JSON.stringify(p));
  bad.additives.find(a => a.id === 'soda')!.tspPerLiter = 3;
  bad.problems.find(pr => pr.id === 'mildew')!.additives = ['soda'];
  const r = computeGarlicRecipe(bad, { liters: 4, strength: 'regular', problems: ['mildew'] });
  assert.deepEqual(ids(r), ['oil', 'soda'], 'oil comes with soda');
  assert.equal(r.additives.find(a => a.id === 'oil')!.reason, 'required');
  assert.equal(r.additives.find(a => a.id === 'soda')!.tspPerLiter, 1, 'capped at 1 tsp/L');
  assert.equal(r.additives.find(a => a.id === 'soda')!.amount.totalTsp, 4);
  for (const liters of [0.5, 1, 7, 20]) {
    const x = computeGarlicRecipe(bad, { liters, strength: 'strong', problems: ['mildew', 'soft'] });
    const s = x.additives.find(a => a.id === 'soda')!;
    assert.ok(s.amount.totalTsp <= Math.max(p.units.roundTspTo, liters * 1 + p.units.roundTspTo / 2), `${liters} L: ≤ 1 tsp/L`);
    assert.ok(ids(x).includes('oil'));
  }
}

// ── Treatment plan ──────────────────────────────────────────────────────────
{
  assert.equal(plan.tasks.length, 8);
  const entries = buildTreatmentPlan(plan.tasks, '2026-12-05');
  assert.deepEqual(entries.map(e => [e.day, e.date, e.template.title.he]), [
    [1, '2026-12-05', 'ריסוס שום (בוקר)'],
    [1, '2026-12-05', 'ריסוס שום (ערב)'],
    [2, '2026-12-06', 'ריסוס שום (בוקר)'],
    [2, '2026-12-06', 'ריסוס שום (ערב)'],
    [3, '2026-12-07', 'ריסוס שום (בוקר)'],
    [3, '2026-12-07', 'ריסוס שום (ערב)'],
    [4, '2026-12-08', 'בדיקה: האם המזיק עדיין שם? אם כן, עוד יומיים ריסוס'],
    [10, '2026-12-14', 'בדיקה חוזרת: אם צריך, יומיים נוספים של ריסוס'],
  ]);
  assert.deepEqual(groupTreatmentPlan(entries).map(g => [g.day, g.entries.length]), [[1, 2], [2, 2], [3, 2], [4, 1], [10, 1]]);
  // Across a month end
  assert.equal(buildTreatmentPlan(plan.tasks, '2026-12-28').at(-1)!.date, '2027-01-06');
  assert.ok(plan.tasks.every(t => t.type === 'maintenance' && t.category === 'pest_control'));
  assert.equal(plan.note?.he, 'אחרי גשם מרססים שוב.');

  // Rows: the hours of each slot, the rain note on sprays, and the manual link
  const tlv = { lat: 32.08, lon: 34.78 };
  const hoursOn = (d: string) => dayHours(plan.hours!, d, tlv.lat, tlv.lon, 'Asia/Jerusalem');
  const rows = treatmentPlanRows(plan.tasks, '2026-12-05', 'he', { link: '/manuals/garlic-spray', hoursOn, hoursRule: plan.hours, note: plan.note });
  assert.equal(rows.length, 8);
  const h = hoursOn('2026-12-05')!;
  assert.equal(rows[0].notes, `בוקר ${h.morning.start}–${h.morning.end}. לא בחום של מעל 30 מעלות.\nאחרי גשם מרססים שוב.\n/manuals/garlic-spray`);
  assert.ok(rows[1].notes.startsWith(`אחר הצהריים ${h.afternoon.start}–${h.afternoon.end}.`));
  assert.equal(rows[6].notes, '/manuals/garlic-spray', 'a check task: just the link');
  assert.ok(rows.every(r => r.category === 'pest_control' && r.type === 'maintenance'));
  const en = treatmentPlanRows(plan.tasks, '2026-12-05', 'en', { link: '/manuals/garlic-spray', hoursRule: plan.hours, note: plan.note });
  assert.equal(en[0].title, 'Garlic spray (morning)');
  assert.equal(en[0].notes, 'Not above 30°C.\nSpray again after rain.\n/manuals/garlic-spray', 'no location: the heat rule only');
  assert.equal(slotHoursLine(undefined, h, plan.hours), null);
}

// ── Spraying hours: sunrise + 2 h, and 3 h → 2 h before sunset ──────────────
{
  const toMin = (t: string) => { const [a, b] = t.split(':').map(Number); return a * 60 + b; };
  const rule = plan.hours!;
  assert.deepEqual([rule.morningMinutesAfterSunrise, rule.afternoonStartMinutesBeforeSunset, rule.afternoonEndMinutesBeforeSunset, rule.maxTempC], [120, 180, 120, 30]);
  for (const date of ['2026-12-21', '2026-06-21']) {
    const h = dayHours(rule, date, 32.08, 34.78, 'Asia/Jerusalem')!;
    assert.equal(h.morning.start, h.sunrise);
    assert.ok(Math.abs(toMin(h.morning.end) - toMin(h.sunrise) - 120) <= 5, `${date} morning 2 h`);
    assert.ok(Math.abs(toMin(h.sunset) - toMin(h.afternoon.start) - 180) <= 5, `${date} afternoon from 3 h before sunset`);
    assert.ok(Math.abs(toMin(h.sunset) - toMin(h.afternoon.end) - 120) <= 5, `${date} until 2 h before sunset`);
  }
  assert.equal(dayHours(rule, '2026-12-21', Number.NaN, 34.78, 'Asia/Jerusalem'), null);
  assert.equal(dayHours(rule, '2026-12-21', 78.2, 15.6, 'Arctic/Longyearbyen'), null, 'polar night');
  // BD 500's hours are unchanged by the refactor
  const bd = prepDayHours('BD500', '2026-12-21', 32.08, 34.78, 'Asia/Jerusalem')!;
  assert.equal(bd.afternoon.end, bd.sunset);
  assert.equal(bd.afternoon.stirFrom, bd.afternoon.start);
}

console.log('garlicSpray: all assertions passed');

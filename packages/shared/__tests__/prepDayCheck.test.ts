/**
 * The manual scheduling decision (POST /api/manuals/:slug/schedule) and the
 * day check behind GET /day and the timing widget.
 * Run with: npx tsx packages/shared/__tests__/prepDayCheck.test.ts
 */
import assert from 'assert';
import {
  decideManualSchedule,
  evaluatePrepDay,
  suggestPrepDates,
  type PrepDayInput,
} from '../src/utils/prepDayCheck';
import type { PrepEvent } from '../src/constants/bdPrepRules';

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 2027-01-01 … 2027-01-31: descending moon on 10–14 and 24–28, a node on the 12th. */
const TODAY = '2027-01-01';
const days: PrepDayInput[] = Array.from({ length: 31 }, (_, i) => {
  const date = addDays(TODAY, i);
  const dom = i + 1;
  const descending = (dom >= 10 && dom <= 14) || (dom >= 24 && dom <= 28);
  return {
    date,
    ascendingDescending: descending ? 'descending' : 'ascending',
    nodeActive: dom === 12,
    prep500Recommended: dom === 11,
    prep501Recommended: false,
  };
});
const none: PrepEvent[] = [];

// ── evaluatePrepDay ─────────────────────────────────────────────────────────
{
  const good = evaluatePrepDay('BD500', '2027-01-11', days[10], none);
  assert.equal(good.good, true, 'descending, no node → good');
  assert.equal(good.calendarRecommended, true);
  assert.ok(good.reasons.some(r => r.he === 'הירח יורד ביום הזה ✓'));

  const node = evaluatePrepDay('BD500', '2027-01-12', days[11], none);
  assert.equal(node.good, false, 'node day → not good');
  assert.ok(node.reasons.some(r => r.he.includes('יום צומת')));

  const asc = evaluatePrepDay('BD500', '2027-01-05', days[4], none);
  assert.equal(asc.good, false, 'ascending → not good for 500');
  assert.ok(asc.reasons.some(r => r.he.includes('מחכה לירח יורד')));

  const today = evaluatePrepDay('BD500', '2027-01-05', days[4], none, 'today');
  assert.ok(today.reasons.some(r => r.he.startsWith('הירח עולה היום')), 'today wording');

  const noData = evaluatePrepDay('BD500', '2027-03-01', undefined, none);
  assert.equal(noData.good, false, 'no calendar data → not good');
}

// ── BD 501 also never at perigee ────────────────────────────────────────────
{
  const day: PrepDayInput = { date: '2027-01-05', ascendingDescending: 'ascending', nodeActive: false, prep500Recommended: false, prep501Recommended: true };
  assert.equal(evaluatePrepDay('BD501', day.date, day, none).good, true);
  const near = evaluatePrepDay('BD501', day.date, { ...day, perigeeActive: true }, none);
  assert.deepEqual([near.good, near.calendarRecommended], [false, false]);
  assert.deepEqual(near.reasons.filter(r => r.he.includes('פריגאה')).map(r => r.he), ['הירח קרוב לכדור הארץ (פריגאה) ביום הזה — עדיף לא ליישם פרפרט 501.']);
  assert.ok(evaluatePrepDay('BD501', day.date, { ...day, perigeeActive: true }, none, 'today').reasons.some(r => r.he.includes('(פריגאה) היום')));
  // not suggested either
  const around = [day.date, '2027-01-06', '2027-01-07'].map((date, i) => ({ ...day, date, perigeeActive: i < 2 }));
  assert.deepEqual(suggestPrepDates('BD501', day.date, day.date, around, []), ['2027-01-07']);
  // BD 500 has no perigee rule
  assert.equal(evaluatePrepDay('BD500', '2027-01-11', { ...days[10], perigeeActive: true }, none).good, true);
}

// ── Good day → save ─────────────────────────────────────────────────────────
{
  const d = decideManualSchedule({ prep: 'BD500', date: '2027-01-11', today: TODAY, days, history: none });
  assert.deepEqual(d, { kind: 'ok', forced: false });
}

// ── Bad day → not saved, nearest good dates suggested ───────────────────────
{
  const d = decideManualSchedule({ prep: 'BD500', date: '2027-01-08', today: TODAY, days, history: none });
  assert.equal(d.kind, 'notGoodDay');
  if (d.kind === 'notGoodDay') {
    // Good: 10, 11, 13, 14 (12 is a node). Nearest to the 8th: 10, 11, 13.
    assert.deepEqual(d.suggestedDates, ['2027-01-10', '2027-01-11', '2027-01-13']);
    assert.ok(d.reasons.length > 0 && d.reasons.every(r => !r.he.endsWith('✓')), 'only the problems');
    assert.ok(d.warning.he.includes('פחות מתאים'));
  }
  // The node day itself is not good either
  const node = decideManualSchedule({ prep: 'BD500', date: '2027-01-12', today: TODAY, days, history: none });
  assert.equal(node.kind, 'notGoodDay');
  if (node.kind === 'notGoodDay') assert.deepEqual(node.suggestedDates, ['2027-01-10', '2027-01-11', '2027-01-13']);
}

// ── Cooldown → blocked (409), whatever the day or force ─────────────────────
{
  const history: PrepEvent[] = [{ prepCode: 'BD500', date: '2026-12-25', source: 'applied' }];
  for (const force of [false, true]) {
    const d = decideManualSchedule({ prep: 'BD500', date: '2027-01-11', today: TODAY, days, history, force });
    assert.equal(d.kind, 'cooldown', `cooldown is never overridable (force=${force})`);
    if (d.kind === 'cooldown') {
      assert.equal(d.conflict.other.date, '2026-12-25');
      assert.equal(d.earliestAllowedDate, '2027-01-22'); // 28 days after 25 Dec
    }
  }
  // Suggestions skip dates inside the cooldown: after a 500 on 28 Dec, the 24th is still blocked.
  const recent: PrepEvent[] = [{ prepCode: 'BD500', date: '2026-12-28', source: 'scheduled' }];
  assert.deepEqual(suggestPrepDates('BD500', '2027-01-26', TODAY, days, recent), ['2027-01-25', '2027-01-27', '2027-01-28']);
}

// ── force → skips only the day check ────────────────────────────────────────
{
  const d = decideManualSchedule({ prep: 'BD500', date: '2027-01-08', today: TODAY, days, history: none, force: true });
  assert.deepEqual(d, { kind: 'ok', forced: true });
}

// ── Suggestions never fall before today ─────────────────────────────────────
{
  const s = suggestPrepDates('BD500', '2027-01-15', '2027-01-14', days, none);
  assert.ok(s.every(d => d >= '2027-01-14'), 'not before today');
  assert.deepEqual(s, ['2027-01-14', '2027-01-24', '2027-01-25']);
}

console.log('prepDayCheck: all assertions passed');

/**
 * Old overdue tasks: cooldowns count only DONE tasks, the auto-skip rule, and
 * "don't recreate a prep task the user skipped or deleted".
 * Run with: npx tsx packages/shared/__tests__/taskHygiene.test.ts
 */
import assert from 'assert';
import {
  findPrepConflict,
  prepEventsFromTasks,
  normalizePrepCode,
  PREP_COOLDOWN_STATUSES,
} from '../src/constants/bdPrepRules';
import {
  autoSkipCutoff,
  shouldAutoSkip,
  isAskableOverdue,
  dropRecreatedPrepTasks,
  prepCodeOfTask,
} from '../src/utils/taskHygiene';

const prepOf = (r: { title: string }) => normalizePrepCode(r.title);

// ── Cooldown: only done counts ──────────────────────────────────────────────
assert.deepEqual([...PREP_COOLDOWN_STATUSES], ['done']);
{
  const rows = [
    { title: 'פרפרט 500', date: '2026-12-01', status: 'skipped' },
    { title: 'פרפרט 500', date: '2026-12-05', status: 'pending' },
    { title: 'פרפרט 501', date: '2026-12-10', status: 'skipped' },
    { title: 'CPP', date: '2026-12-02', status: 'pending' },
  ];
  const events = prepEventsFromTasks(rows, prepOf);
  assert.deepEqual(events, [], 'skipped and pending tasks never count');
  // So none of them block anything:
  assert.equal(findPrepConflict('BD500', '2026-12-08', events), null, '500 not blocked by a skipped/pending 500');
  assert.equal(findPrepConflict('BD501', '2026-12-10', events), null, '501 not blocked by a skipped 500 nearby or a skipped 501 that day');
  assert.equal(findPrepConflict('CPP', '2026-12-03', events), null);
}
{
  const rows = [
    { title: 'פרפרט 500', date: '2026-12-01', status: 'done' },
    { title: 'פרפרט 500', date: '2026-12-20', status: 'skipped' },
  ];
  const events = prepEventsFromTasks(rows, prepOf);
  assert.deepEqual(events, [{ prepCode: 'BD500', date: '2026-12-01', source: 'applied' }]);
  assert.equal(findPrepConflict('BD500', '2026-12-15', events)?.rule, 'interval', 'a done 500 still blocks 28 days');
  assert.equal(findPrepConflict('BD501', '2026-12-05', events)?.rule, 'buffer_after_500', 'and the 7-day 501 buffer');
  assert.equal(findPrepConflict('BD501', '2026-12-01', events)?.rule, 'same_day_500_501');
  assert.equal(findPrepConflict('BD500', '2026-12-29', events), null, 'free after 28 days');
}
// Non-prep and undated rows are ignored
assert.deepEqual(prepEventsFromTasks([{ title: 'השקיה', date: '2026-12-01', status: 'done' }, { title: 'פרפרט 500', date: null, status: 'done' }], prepOf), []);

// ── Auto-skip rule ──────────────────────────────────────────────────────────
const TODAY = '2026-12-10';
assert.equal(autoSkipCutoff(TODAY), '2026-12-03');
assert.equal(shouldAutoSkip({ type: 'biodynamic', status: 'pending', date: '2026-12-02' }, TODAY), true, '8 days ago');
assert.equal(shouldAutoSkip({ type: 'biodynamic', status: 'pending', date: '2026-12-03' }, TODAY), false, 'exactly 7 days ago: not yet');
assert.equal(shouldAutoSkip({ type: 'biodynamic', status: 'pending', date: '2026-12-09' }, TODAY), false);
assert.equal(shouldAutoSkip({ type: 'custom', status: 'pending', date: '2026-01-01' }, TODAY), false, 'never custom');
assert.equal(shouldAutoSkip({ type: 'maintenance', status: 'pending', date: '2026-01-01' }, TODAY), false, 'never maintenance');
assert.equal(shouldAutoSkip({ type: 'biodynamic', status: 'done', date: '2026-01-01' }, TODAY), false, 'only pending');
assert.equal(isAskableOverdue({ type: 'custom', status: 'pending', date: '2026-12-09' }, TODAY), true);
assert.equal(isAskableOverdue({ type: 'maintenance', status: 'pending', date: '2026-12-10' }, TODAY), false, 'today is not overdue');
assert.equal(isAskableOverdue({ type: 'biodynamic', status: 'pending', date: '2026-12-01' }, TODAY), false, 'biodynamic is auto-skipped, not asked');

// ── Don't recreate skipped / deleted prep tasks ─────────────────────────────
assert.equal(prepCodeOfTask({ title: 'יישום פרפרט 500', source_action: 'manual:bd500' }), 'BD500');
assert.equal(prepCodeOfTask({ title: 'משהו', source_action: 'prep501' }), 'BD501');
assert.equal(prepCodeOfTask({ title: 'השקיה' }), null);
{
  const dismissed = [{ date: '2026-12-12', prepCode: 'BD500' as const }];
  const { keep, dropped } = dropRecreatedPrepTasks([
    { date: '2026-12-12', title: 'פרפרט 500 — ריסוס' },   // same date + prep → dropped
    { date: '2026-12-13', title: 'פרפרט 500' },           // other date → kept
    { date: '2026-12-12', title: 'פרפרט 501' },           // other prep → kept
    { date: '2026-12-12', title: 'השקיית עציצים' },        // not a prep → kept
  ], dismissed);
  assert.deepEqual(dropped.map(d => d.title), ['פרפרט 500 — ריסוס']);
  assert.equal(keep.length, 3);
}

console.log('taskHygiene: all assertions passed');

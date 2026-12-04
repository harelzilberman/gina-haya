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
  PREP_COUNTED_STATUSES,
} from '../src/constants/bdPrepRules';
import {
  autoSkipCutoff,
  shouldAutoSkip,
  isAskableOverdue,
  dropRecreatedPrepTasks,
  filterPlannablePrepTasks,
  prepCodeOfTask,
} from '../src/utils/taskHygiene';

const prepOf = (r: { title: string }) => normalizePrepCode(r.title);

// ── Which statuses count ────────────────────────────────────────────────────
assert.deepEqual([...PREP_COUNTED_STATUSES.planning], ['done', 'pending']);
assert.deepEqual([...PREP_COUNTED_STATUSES.history], ['done']);

// ── PLANNING: done + pending count, skipped never ───────────────────────────
{
  // Two pending 500 tasks 10 days apart → the second is blocked
  const rows = [{ id: 'a', title: 'פרפרט 500', date: '2026-12-01', status: 'pending' }];
  const events = prepEventsFromTasks(rows, prepOf, 'planning');
  assert.deepEqual(events, [{ prepCode: 'BD500', date: '2026-12-01', source: 'scheduled' }]);
  assert.equal(findPrepConflict('BD500', '2026-12-11', events)?.rule, 'interval', 'pending 500 blocks a 500 10 days later');
  assert.equal(findPrepConflict('BD501', '2026-12-05', events)?.rule, 'buffer_after_500', 'pending 500 → 7-day 501 buffer');
  assert.equal(findPrepConflict('BD501', '2026-12-01', events)?.rule, 'same_day_500_501');
  assert.equal(findPrepConflict('BD500', '2026-12-29', events), null, 'free after 28 days');
  // and through the batch helper (Chupchu's insert): the second of two new 500s is blocked
  const batch = filterPlannablePrepTasks(
    [{ date: '2026-12-21', title: 'פרפרט 500' }, { date: '2026-12-11', title: 'פרפרט 500' }, { date: '2026-12-12', title: 'השקיה' }],
    [],
  );
  assert.deepEqual(batch.keep.map(t => t.date), ['2026-12-11', '2026-12-12'], 'earliest kept, non-prep kept');
  assert.deepEqual(batch.blocked.map(b => [b.task.date, b.conflict.rule]), [['2026-12-21', 'interval']]);
}
{
  // A skipped 500 never blocks
  const rows = [
    { id: 'a', title: 'פרפרט 500', date: '2026-12-01', status: 'skipped' },
    { id: 'b', title: 'פרפרט 501', date: '2026-12-10', status: 'skipped' },
    { id: 'c', title: 'CPP', date: '2026-12-02', status: 'skipped' },
  ];
  for (const mode of ['planning', 'history'] as const) {
    const events = prepEventsFromTasks(rows, prepOf, mode);
    assert.deepEqual(events, [], `skipped never counts (${mode})`);
    assert.equal(findPrepConflict('BD500', '2026-12-08', events), null);
    assert.equal(findPrepConflict('BD501', '2026-12-03', events), null);
    assert.equal(findPrepConflict('CPP', '2026-12-03', events), null);
  }
}
{
  // Rescheduling a pending 500 to a nearby date isn't blocked by itself…
  const rows = [
    { id: 'moving', title: 'פרפרט 500', date: '2026-12-01', status: 'pending' },
    { id: 'other', title: 'פרפרט 501', date: '2026-12-20', status: 'pending' },
  ];
  const events = prepEventsFromTasks(rows, prepOf, 'planning', { excludeTaskId: 'moving' });
  assert.equal(findPrepConflict('BD500', '2026-12-04', events), null, 'moved 3 days: not blocked by itself');
  // …but still by the other tasks
  assert.equal(findPrepConflict('BD500', '2026-12-20', events)?.rule, 'same_day_500_501', 'not onto the 501 day');
  // Without the exclusion it would block itself
  assert.equal(findPrepConflict('BD500', '2026-12-04', prepEventsFromTasks(rows, prepOf, 'planning'))?.rule, 'interval');
}

// ── HISTORY: only done ──────────────────────────────────────────────────────
{
  const rows = [
    { title: 'פרפרט 500', date: '2026-12-01', status: 'done' },
    { title: 'פרפרט 500', date: '2026-12-15', status: 'pending' },
    { title: 'פרפרט 500', date: '2026-12-20', status: 'skipped' },
  ];
  assert.deepEqual(prepEventsFromTasks(rows, prepOf, 'history'), [{ prepCode: 'BD500', date: '2026-12-01', source: 'applied' }]);
  assert.deepEqual(
    prepEventsFromTasks(rows, prepOf, 'planning').map(e => [e.date, e.source]),
    [['2026-12-01', 'applied'], ['2026-12-15', 'scheduled']],
  );
}
// Non-prep and undated rows are ignored
assert.deepEqual(prepEventsFromTasks([{ title: 'השקיה', date: '2026-12-01', status: 'done' }, { title: 'פרפרט 500', date: null, status: 'done' }], prepOf, 'planning'), []);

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

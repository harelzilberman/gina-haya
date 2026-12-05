"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.USER_SKIP_REASON = exports.AUTO_SKIP_REASON = exports.AUTO_SKIP_AFTER_DAYS = void 0;
exports.autoSkipCutoff = autoSkipCutoff;
exports.shouldAutoSkip = shouldAutoSkip;
exports.isAskableOverdue = isAskableOverdue;
exports.prepCodeOfTask = prepCodeOfTask;
exports.countedPrepCodeOfTask = countedPrepCodeOfTask;
exports.dropRecreatedPrepTasks = dropRecreatedPrepTasks;
exports.filterPlannablePrepTasks = filterPlannablePrepTasks;
const calendarVariant_1 = require("./calendarVariant");
const contentMatch_1 = require("./contentMatch");
const bdPrepRules_1 = require("../constants/bdPrepRules");
// ── Old overdue tasks ────────────────────────────────────────────────────────
//
// Biodynamic tasks are tied to a calendar day: once that day is more than a
// week gone, the task can't be done "late" any more, so it is skipped
// automatically (skip_reason 'auto_overdue', skipped_at set). Custom and
// maintenance tasks are never auto-skipped; the calendar asks the user about
// them instead (GET /api/tasks/overdue, POST /api/tasks/bulk-status).
/** A pending biodynamic task dated more than this many days ago is auto-skipped. */
exports.AUTO_SKIP_AFTER_DAYS = 7;
exports.AUTO_SKIP_REASON = 'auto_overdue';
/** A skip the user chose (single or bulk). */
exports.USER_SKIP_REASON = 'user';
/** Tasks dated BEFORE this date (today − 7) are auto-skip candidates. */
function autoSkipCutoff(today) {
    return (0, calendarVariant_1.addDaysISO)(today, -exports.AUTO_SKIP_AFTER_DAYS);
}
/** The auto-skip rule for one task: biodynamic, pending, dated more than 7 days before today. */
function shouldAutoSkip(task, today) {
    return task.type === 'biodynamic' && task.status === 'pending' && task.date < autoSkipCutoff(today);
}
/** Overdue tasks the user is asked about: pending custom / maintenance tasks dated before today. */
function isAskableOverdue(task, today) {
    return task.status === 'pending' && task.type !== 'biodynamic' && task.date < today;
}
/** The prep a task is about, from its source ("prep500", "manual:bd500") or title. */
function prepCodeOfTask(task) {
    const src = task.source_action ?? '';
    if (src.startsWith('manual:'))
        return (0, bdPrepRules_1.normalizePrepCode)(src.slice('manual:'.length));
    return (0, bdPrepRules_1.normalizePrepCode)(src) ?? (0, bdPrepRules_1.normalizePrepCode)(task.title ?? '');
}
/**
 * The prep a task counts as for the SPACING history. CPP counts only as a real
 * application: a booking from the cpp-apply manual (a biodynamic task), never a
 * task that merely mentions CPP ("buy CPP"). Logged applications in
 * garden_timeline count separately.
 */
function countedPrepCodeOfTask(task) {
    const prep = prepCodeOfTask(task);
    if (prep !== 'CPP')
        return prep;
    const booked = task.source_action === `manual:${contentMatch_1.CPP_APPLY_SLUG}` && (!task.type || task.type === 'biodynamic');
    return booked ? prep : null;
}
/**
 * Drops candidate tasks that would recreate a prep task the user already
 * skipped or deleted for the same date and prep. Non-prep tasks pass through.
 */
function dropRecreatedPrepTasks(candidates, dismissed) {
    const keys = new Set(dismissed.map(d => `${d.date}|${d.prepCode}`));
    const keep = [];
    const dropped = [];
    for (const c of candidates) {
        const prep = prepCodeOfTask(c);
        if (prep && keys.has(`${c.date}|${prep}`))
            dropped.push(c);
        else
            keep.push(c);
    }
    return { keep, dropped };
}
/**
 * Splits candidate tasks into those that may be PLANNED and those that break
 * a spacing rule against `history` (planning mode: done + pending tasks and
 * logged applications). Candidates are taken in date order and each accepted
 * prep task joins the history, so two in the same batch can't clash either.
 * Non-prep tasks always pass.
 */
function filterPlannablePrepTasks(candidates, history) {
    const events = [...history];
    const keep = [];
    const blocked = [];
    const ordered = candidates.map((task, i) => ({ task, i })).sort((a, b) => a.task.date.localeCompare(b.task.date) || a.i - b.i);
    const keptIdx = new Set();
    for (const { task, i } of ordered) {
        const prep = prepCodeOfTask(task);
        if (!prep) {
            keptIdx.add(i);
            continue;
        }
        const conflict = (0, bdPrepRules_1.findPrepConflict)(prep, task.date, events);
        if (conflict) {
            blocked.push({ task, conflict });
            continue;
        }
        if (countedPrepCodeOfTask(task))
            events.push({ prepCode: prep, date: task.date, source: 'scheduled' });
        keptIdx.add(i);
    }
    candidates.forEach((t, i) => { if (keptIdx.has(i))
        keep.push(t); });
    return { keep, blocked };
}
//# sourceMappingURL=taskHygiene.js.map
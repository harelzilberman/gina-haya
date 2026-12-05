import { type PrepCode, type PrepConflict, type PrepEvent } from '../constants/bdPrepRules';
/** A pending biodynamic task dated more than this many days ago is auto-skipped. */
export declare const AUTO_SKIP_AFTER_DAYS = 7;
export declare const AUTO_SKIP_REASON = "auto_overdue";
/** A skip the user chose (single or bulk). */
export declare const USER_SKIP_REASON = "user";
export type TaskSkipReason = typeof AUTO_SKIP_REASON | typeof USER_SKIP_REASON;
/** Tasks dated BEFORE this date (today − 7) are auto-skip candidates. */
export declare function autoSkipCutoff(today: string): string;
/** The auto-skip rule for one task: biodynamic, pending, dated more than 7 days before today. */
export declare function shouldAutoSkip(task: {
    type: string;
    status: string;
    date: string;
}, today: string): boolean;
/** Overdue tasks the user is asked about: pending custom / maintenance tasks dated before today. */
export declare function isAskableOverdue(task: {
    type: string;
    status: string;
    date: string;
}, today: string): boolean;
/** A prep task the user skipped or deleted on a date (garden_task_dismissals + skipped tasks). */
export interface PrepDismissal {
    date: string;
    prepCode: PrepCode;
}
/** The prep a task is about, from its source ("prep500", "manual:bd500") or title. */
export declare function prepCodeOfTask(task: {
    title?: string | null;
    source_action?: string | null;
}): PrepCode | null;
/**
 * The prep a task counts as for the SPACING history. CPP counts only as a real
 * application: a booking from the cpp-apply manual (a biodynamic task), never a
 * task that merely mentions CPP ("buy CPP"). Logged applications in
 * garden_timeline count separately.
 */
export declare function countedPrepCodeOfTask(task: {
    title?: string | null;
    source_action?: string | null;
    type?: string | null;
}): PrepCode | null;
/**
 * Drops candidate tasks that would recreate a prep task the user already
 * skipped or deleted for the same date and prep. Non-prep tasks pass through.
 */
export declare function dropRecreatedPrepTasks<T extends {
    date: string;
    title?: string | null;
    source_action?: string | null;
}>(candidates: T[], dismissed: PrepDismissal[]): {
    keep: T[];
    dropped: T[];
};
export interface BlockedPrepTask<T> {
    task: T;
    conflict: PrepConflict;
}
/**
 * Splits candidate tasks into those that may be PLANNED and those that break
 * a spacing rule against `history` (planning mode: done + pending tasks and
 * logged applications). Candidates are taken in date order and each accepted
 * prep task joins the history, so two in the same batch can't clash either.
 * Non-prep tasks always pass.
 */
export declare function filterPlannablePrepTasks<T extends {
    date: string;
    title?: string | null;
    source_action?: string | null;
}>(candidates: T[], history: PrepEvent[]): {
    keep: T[];
    blocked: Array<BlockedPrepTask<T>>;
};
//# sourceMappingURL=taskHygiene.d.ts.map
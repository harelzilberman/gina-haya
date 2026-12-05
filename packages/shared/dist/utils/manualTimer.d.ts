import type { LocalizedText, ManualTimerReminder, ManualTimerWidget } from '../types/manual';
/** Above this a timer is a long wait: smaller clock digits, an hours-and-minutes line, no screen wake lock. */
export declare const LONG_TIMER_SEC: number;
export declare function isLongTimer(durationSec: number): boolean;
/** "59:59"; above an hour "1:59:59" / "24:00:00" (a 60:00 stir still starts at "60:00"). */
export declare function formatTimerClock(sec: number): string;
/** "23 שעות ו-12 דקות" / "23 h 12 min", rounded up to a whole minute. */
export declare function describeDuration(sec: number): LocalizedText;
/** A timer that offers a calendar reminder (compost-tea: brewing). */
export type ReminderTimer = ManualTimerWidget & {
    reminder: ManualTimerReminder;
};
export declare function hasReminder(w: ManualTimerWidget): w is ReminderTimer;
/** A running timer of `durationSec` can only end between now and now + durationSec. */
export declare function isValidReminderEnd(endsAtMs: number, nowMs: number, durationSec: number): boolean;
/**
 * The garden_tasks fields of the reminder for a timer ending at `endsAt`. Tasks
 * have a date only, so the time of day goes in the notes (the route adds user,
 * status and source).
 */
export declare function timerReminderRow(reminder: ManualTimerReminder, endsAt: Date, timezone: string, lang: 'he' | 'en', link: string): {
    date: string;
    title: string;
    type: "maintenance" | "custom";
    category: string;
    notes: string;
};
//# sourceMappingURL=manualTimer.d.ts.map
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LONG_TIMER_SEC = void 0;
exports.isLongTimer = isLongTimer;
exports.formatTimerClock = formatTimerClock;
exports.describeDuration = describeDuration;
exports.hasReminder = hasReminder;
exports.isValidReminderEnd = isValidReminderEnd;
exports.timerReminderRow = timerReminderRow;
const calendarVariant_1 = require("./calendarVariant");
// ── Manual timers: the clock, long waits and the "it's ready" reminder ──────
//
// A timer runs from minutes (stirring) to a day and more (brewing compost tea).
/** Above this a timer is a long wait: smaller clock digits, an hours-and-minutes line, no screen wake lock. */
exports.LONG_TIMER_SEC = 4 * 3600;
function isLongTimer(durationSec) {
    return durationSec > exports.LONG_TIMER_SEC;
}
/** "59:59"; above an hour "1:59:59" / "24:00:00" (a 60:00 stir still starts at "60:00"). */
function formatTimerClock(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const ss = String(s % 60).padStart(2, '0');
    if (s > 3600) {
        const h = Math.floor(s / 3600);
        return `${h}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${ss}`;
    }
    return `${String(Math.floor(s / 60)).padStart(2, '0')}:${ss}`;
}
function heHours(h) {
    return h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : `${h} שעות`;
}
/** "5 דקות" alone; "ו-5 דקות", "ודקה", "ושתי דקות" after hours. */
function heMinutes(m, joined) {
    const words = m === 1 ? 'דקה' : m === 2 ? 'שתי דקות' : `${m} דקות`;
    if (!joined)
        return words;
    return m > 2 ? `ו-${words}` : `ו${words}`;
}
/** "23 שעות ו-12 דקות" / "23 h 12 min", rounded up to a whole minute. */
function describeDuration(sec) {
    const total = Math.max(0, Math.ceil(sec / 60));
    const h = Math.floor(total / 60);
    const m = total % 60;
    const showMinutes = m > 0 || h === 0;
    return {
        he: [h ? heHours(h) : '', showMinutes ? heMinutes(m, h > 0) : ''].filter(Boolean).join(' '),
        en: [h ? `${h} h` : '', showMinutes ? `${m} min` : ''].filter(Boolean).join(' '),
    };
}
function hasReminder(w) {
    return !!w.reminder;
}
/** Slack either side for clock differences and a slow tap. */
const REMINDER_SLACK_MS = 10 * 60000;
/** A running timer of `durationSec` can only end between now and now + durationSec. */
function isValidReminderEnd(endsAtMs, nowMs, durationSec) {
    return Number.isFinite(endsAtMs)
        && endsAtMs >= nowMs - REMINDER_SLACK_MS
        && endsAtMs <= nowMs + durationSec * 1000 + REMINDER_SLACK_MS;
}
/** "14:30" in the garden's timezone. */
function clockTime(at, timezone) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
}
/**
 * The garden_tasks fields of the reminder for a timer ending at `endsAt`. Tasks
 * have a date only, so the time of day goes in the notes (the route adds user,
 * status and source).
 */
function timerReminderRow(reminder, endsAt, timezone, lang, link) {
    const time = clockTime(endsAt, timezone);
    const ready = lang === 'he' ? `מוכן בסביבות השעה ${time}.` : `Ready at about ${time}.`;
    return {
        date: (0, calendarVariant_1.localTodayISO)(timezone, endsAt),
        title: reminder.title[lang],
        type: reminder.type,
        category: reminder.category,
        notes: [ready, reminder.notes?.[lang], link].filter((l) => !!l).join('\n'),
    };
}
//# sourceMappingURL=manualTimer.js.map
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.computePlantFerment = computePlantFerment;
exports.seasonOnDate = seasonOnDate;
exports.fermentRangesFor = fermentRangesFor;
exports.fermentWindow = fermentWindow;
exports.fermentCheckDays = fermentCheckDays;
exports.bookedFermentCheck = bookedFermentCheck;
exports.fermentProgress = fermentProgress;
exports.isValidFermentStart = isValidFermentStart;
exports.fermentCheckRow = fermentCheckRow;
exports.dateFromFermentStart = dateFromFermentStart;
const calendarVariant_1 = require("./calendarVariant");
const season_1 = require("./season");
/** Kilograms of fresh plants → liters of water. Missing or negative input → zeros. */
function computePlantFerment(plantsKg, p) {
    const kg = typeof plantsKg === 'number' && Number.isFinite(plantsKg) && plantsKg > 0 ? plantsKg : 0;
    const water = Math.round((kg * p.litersPerKg) / p.roundLitersTo) * p.roundLitersTo;
    return { plantsKg: kg, waterLiters: Math.round(water * 1000) / 1000 };
}
/** The garden's season on a date; null when the latitude is unknown. */
function seasonOnDate(latitude, dateISO) {
    return (0, season_1.getGardenSeason)(latitude, new Date(`${dateISO}T12:00:00Z`), 'UTC')?.season ?? null;
}
/** The ranges to show: the season's own, or all of them when no season picks one. */
function fermentRangesFor(ranges, season) {
    const match = season ? ranges.find(r => r.seasons.includes(season)) : undefined;
    return match ? [match] : ranges;
}
/** From the earliest to the latest ready day of the shown ranges. */
function fermentWindow(ranges) {
    return {
        minDays: Math.min(...ranges.map(r => r.minDays)),
        maxDays: Math.max(...ranges.map(r => r.maxDays)),
    };
}
/** Days from the start to the check: the earliest of the shown ranges. */
function fermentCheckDays(ranges) {
    return Math.min(...ranges.map(r => r.checkAfterDays));
}
/**
 * The check already booked for the ferment started on `startDate` (null: none
 * started), or null when one may be booked. A check booked before starting
 * counts for a ferment that starts by its date.
 */
function bookedFermentCheck(booking, startDate, todayISO) {
    if (!booking)
        return null;
    if (booking.startDate === startDate)
        return startDate !== null || booking.date >= todayISO ? booking : null;
    return booking.startDate === null && startDate !== null && booking.date >= startDate ? booking : null;
}
function daysBetween(fromISO, toISO) {
    return Math.round((Date.parse(`${toISO}T00:00:00Z`) - Date.parse(`${fromISO}T00:00:00Z`)) / 86400000);
}
/**
 * "Day N" (the start date is day 1) and where it falls: before the ready range,
 * inside it (start + minDays … start + maxDays), or after it.
 */
function fermentProgress(startISO, todayISO, window) {
    const elapsed = Math.max(0, daysBetween(startISO, todayISO));
    const phase = elapsed < window.minDays ? 'fermenting' : elapsed <= window.maxDays ? 'ready' : 'past';
    return {
        day: elapsed + 1,
        phase,
        readyFrom: (0, calendarVariant_1.addDaysISO)(startISO, window.minDays),
        readyTo: (0, calendarVariant_1.addDaysISO)(startISO, window.maxDays),
    };
}
/** A check can be booked for a start no later than tomorrow (timezones) and no older than this. */
const MAX_START_AGE_DAYS = 90;
function isValidFermentStart(startISO, todayISO) {
    if (typeof startISO !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(startISO))
        return false;
    const t = Date.parse(`${startISO}T00:00:00Z`);
    if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== startISO)
        return false;
    const age = daysBetween(startISO, todayISO);
    return age >= -1 && age <= MAX_START_AGE_DAYS;
}
/**
 * The garden_tasks fields of the "is it ready?" check: checkAfterDays after the
 * start, for the garden's season at the start (unknown latitude → the earliest
 * check), never before today. The route adds user, status and source.
 */
function fermentCheckRow(widget, startISO, garden, lang, link, now = new Date()) {
    const days = fermentCheckDays(fermentRangesFor(widget.ranges, seasonOnDate(garden.latitude, startISO)));
    const wanted = (0, calendarVariant_1.addDaysISO)(startISO, days);
    const today = (0, calendarVariant_1.localTodayISO)(garden.timezone, now);
    const { check } = widget;
    return {
        date: wanted < today ? today : wanted,
        title: check.title[lang],
        type: check.type,
        category: check.category,
        notes: [check.notes?.[lang], link].filter((l) => !!l).join('\n'),
    };
}
/**
 * The suggested date of a task counted from the ferment's start
 * (ManualTaskTemplate.fromFermentStart): start + offsetDays, never before today.
 * Not started → today + offsetDays.
 */
function dateFromFermentStart(startISO, offsetDays, todayISO) {
    const date = (0, calendarVariant_1.addDaysISO)(startISO ?? todayISO, offsetDays);
    return date < todayISO ? todayISO : date;
}
//# sourceMappingURL=ferment.js.map
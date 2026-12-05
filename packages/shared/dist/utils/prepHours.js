"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PREP_HOURS_RULES = void 0;
exports.dayHours = dayHours;
exports.afternoonWindow = afternoonWindow;
exports.describeAfternoonWindow = describeAfternoonWindow;
exports.describeDayHours = describeDayHours;
exports.prepDayHours = prepDayHours;
exports.morningOnlyWindow = morningOnlyWindow;
exports.describeMorningWindow = describeMorningWindow;
exports.describePrepDayHours = describePrepDayHours;
exports.describePrepStirHint = describePrepStirHint;
exports.describePrepTaskNote = describePrepTaskNote;
const suncalc_1 = __importDefault(require("suncalc"));
const date_1 = require("./date");
const calendarVariant_1 = require("./calendarVariant");
exports.PREP_HOURS_RULES = {
    BD500: {
        profile: 'afternoon',
        afternoonMinutesBeforeSunset: 150,
        morningMinutesAfterSunrise: 120,
        stirMinutes: 60,
        latestStirMinutesBeforeSunset: 90,
    },
    CPP: {
        profile: 'afternoon',
        afternoonMinutesBeforeSunset: 150,
        morningMinutesAfterSunrise: 120,
        stirMinutes: 20,
        latestStirMinutesBeforeSunset: 50,
        notes: 'Values to review: the BD 500 windows; stirring 20 minutes plus 30 minutes to apply, so start no later than 50 minutes before sunset.',
    },
    BD501: {
        profile: 'morning',
        morningStartMinutesBeforeSunrise: 60,
        morningMinutesAfterSunrise: 90,
        stirMinutes: 60,
        notes: 'Values to review: stir one hour starting an hour before sunrise, apply right after; the window closes 1.5 h after sunrise.',
    },
};
const MINUTE_MS = 60000;
const ROUND_MS = 5 * MINUTE_MS;
function hhmm(ms, timeZone) {
    const rounded = Math.round(ms / ROUND_MS) * ROUND_MS;
    return new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' })
        .format(new Date(rounded));
}
/** Sunrise / sunset (ms) on the local day at the garden; null at the poles or without coordinates. */
function sunOn(date, latitude, longitude, timeZone) {
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude))
        return null;
    const zone = (0, calendarVariant_1.isValidIanaTimeZone)(timeZone) ? timeZone : calendarVariant_1.DEFAULT_CALENDAR_TIMEZONE;
    const localNoon = Date.parse((0, date_1.localDateToUTCMidnight)(date, zone)) + 12 * 60 * MINUTE_MS;
    const t = suncalc_1.default.getTimes(new Date(localNoon), latitude, longitude);
    const rise = t.sunrise?.getTime();
    const set = t.sunset?.getTime();
    if (!Number.isFinite(rise) || !Number.isFinite(set) || set <= rise)
        return null;
    return { zone, rise, set };
}
/**
 * Morning / afternoon windows on the local day `date` ("YYYY-MM-DD") at the
 * garden. Null when the coordinates are missing or the sun does not rise or
 * set that day (polar day / night).
 */
function dayHours(rule, date, latitude, longitude, timeZone) {
    const sun = sunOn(date, latitude, longitude, timeZone);
    if (!sun)
        return null;
    const { zone, rise, set } = sun;
    return {
        date,
        timezone: zone,
        sunrise: hhmm(rise, zone),
        sunset: hhmm(set, zone),
        morning: {
            start: hhmm(rise, zone),
            end: hhmm(rise + rule.morningMinutesAfterSunrise * MINUTE_MS, zone),
        },
        afternoon: {
            start: hhmm(set - rule.afternoonStartMinutesBeforeSunset * MINUTE_MS, zone),
            end: hhmm(set - rule.afternoonEndMinutesBeforeSunset * MINUTE_MS, zone),
        },
    };
}
/** The afternoon window on the local day `date` at the garden; null as in dayHours. */
function afternoonWindow(rule, date, latitude, longitude, timeZone) {
    return dayHours({ ...rule, morningMinutesAfterSunrise: 0 }, date, latitude, longitude, timeZone)?.afternoon ?? null;
}
/** One line: "אחר הצהריים 14:10–16:40 (מומלץ)". */
function describeAfternoonWindow(r) {
    const span = `${r.start}–${r.end}`;
    return { he: `אחר הצהריים ${span} (מומלץ)`, en: `Afternoon ${span} (recommended)` };
}
/** One line: "בוקר 06:20–08:20 · אחר הצהריים 13:50–14:50". */
function describeDayHours(h) {
    const m = `${h.morning.start}–${h.morning.end}`;
    const a = `${h.afternoon.start}–${h.afternoon.end}`;
    return {
        he: `בוקר ${m} · אחר הצהריים ${a}`,
        en: `Morning ${m} · Afternoon ${a}`,
    };
}
/**
 * Application hours for `prep` on the local day `date` ("YYYY-MM-DD") at the
 * garden. Null when the prep has no hours rule, or the sun does not rise or
 * set that day (polar day / night).
 */
function prepDayHours(prep, date, latitude, longitude, timeZone) {
    const rule = exports.PREP_HOURS_RULES[prep];
    if (!rule)
        return null;
    const sun = sunOn(date, latitude, longitude, timeZone);
    if (!sun)
        return null;
    const { zone, rise, set } = sun;
    const day = { date, timezone: zone, sunrise: hhmm(rise, zone), sunset: hhmm(set, zone) };
    const morningEnd = hhmm(rise + rule.morningMinutesAfterSunrise * MINUTE_MS, zone);
    if (rule.profile === 'morning') {
        const start = hhmm(rise - rule.morningStartMinutesBeforeSunrise * MINUTE_MS, zone);
        return { ...day, afternoon: null, morning: { start, end: morningEnd, stirFrom: start } };
    }
    const afternoonStart = hhmm(set - rule.afternoonMinutesBeforeSunset * MINUTE_MS, zone);
    return {
        ...day,
        afternoon: {
            start: afternoonStart,
            end: day.sunset,
            stirFrom: afternoonStart,
            stirBy: hhmm(set - rule.latestStirMinutesBeforeSunset * MINUTE_MS, zone),
        },
        morning: { start: day.sunrise, end: morningEnd },
    };
}
/**
 * The window of a morning-only prep on `date`, for work that borrows the hours
 * without the prep's day rule (horsetail tea uses BD 501's). Null for a prep
 * with another profile, and as in prepDayHours.
 */
function morningOnlyWindow(prep, date, latitude, longitude, timeZone) {
    if (exports.PREP_HOURS_RULES[prep]?.profile !== 'morning')
        return null;
    const hours = prepDayHours(prep, date, latitude, longitude, timeZone);
    return hours ? { start: hours.morning.start, end: hours.morning.end } : null;
}
/** One line: "בוקר 05:35–08:05". */
function describeMorningWindow(r) {
    const span = `${r.start}–${r.end}`;
    return { he: `בוקר ${span}`, en: `Morning ${span}` };
}
/**
 * One line: "אחר הצהריים 14:20–16:50 (מומלץ) · בוקר 06:20–08:20 (אפשרי גם)",
 * or for a morning-only prep "בוקר 05:35–08:05 (מומלץ)".
 */
function describePrepDayHours(h) {
    const m = `${h.morning.start}–${h.morning.end}`;
    if (!h.afternoon) {
        return { he: `בוקר ${m} (מומלץ)`, en: `Morning ${m} (recommended)` };
    }
    const a = `${h.afternoon.start}–${h.afternoon.end}`;
    return {
        he: `אחר הצהריים ${a} (מומלץ) · בוקר ${m} (אפשרי גם)`,
        en: `Afternoon ${a} (recommended) · Morning ${m} (also possible)`,
    };
}
/** When to start stirring for the recommended window. */
function describePrepStirHint(h) {
    if (!h.afternoon) {
        const from = h.morning.stirFrom ?? h.morning.start;
        return { he: `התחילו לערבב בשעה ${from}`, en: `Start stirring at ${from}` };
    }
    return {
        he: `התחילו לערבב בשעה ${h.afternoon.stirFrom} (ולא אחרי ${h.afternoon.stirBy}), ויישמו מיד בסיום, עד השקיעה (${h.sunset}).`,
        en: `Start stirring at ${h.afternoon.stirFrom} (no later than ${h.afternoon.stirBy}) and apply right after, before sunset (${h.sunset}).`,
    };
}
/** The hours line written into the notes of a prep task booked from a manual. */
function describePrepTaskNote(h) {
    const m = `${h.morning.start}–${h.morning.end}`;
    if (!h.afternoon) {
        const from = h.morning.stirFrom ?? h.morning.start;
        return {
            he: `מומלץ בבוקר ${m}: התחילו לערבב בשעה ${from} ויישמו מיד בסיום.`,
            en: `Recommended: morning ${m}. Start stirring at ${from} and apply right after.`,
        };
    }
    const a = `${h.afternoon.start}–${h.afternoon.end}`;
    return {
        he: `מומלץ אחר הצהריים ${a}: התחילו לערבב ב-${h.afternoon.stirFrom} ויישמו מיד בסיום, עד השקיעה. אפשרי גם בבוקר ${m}.`,
        en: `Recommended: afternoon ${a}. Start stirring at ${h.afternoon.stirFrom} and apply right after, before sunset. Also possible: morning ${m}.`,
    };
}
//# sourceMappingURL=prepHours.js.map
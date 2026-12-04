"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PREP_HOURS_RULES = void 0;
exports.prepDayHours = prepDayHours;
exports.describePrepDayHours = describePrepDayHours;
exports.describePrepStirHint = describePrepStirHint;
const suncalc_1 = __importDefault(require("suncalc"));
const date_1 = require("./date");
const calendarVariant_1 = require("./calendarVariant");
exports.PREP_HOURS_RULES = {
    BD500: {
        afternoonMinutesBeforeSunset: 150,
        morningMinutesAfterSunrise: 120,
        stirMinutes: 60,
        latestStirMinutesBeforeSunset: 90,
    },
};
const MINUTE_MS = 60000;
const ROUND_MS = 5 * MINUTE_MS;
function hhmm(ms, timeZone) {
    const rounded = Math.round(ms / ROUND_MS) * ROUND_MS;
    return new Intl.DateTimeFormat('en-GB', { timeZone, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' })
        .format(new Date(rounded));
}
/**
 * Application hours for `prep` on the local day `date` ("YYYY-MM-DD") at the
 * garden. Null when the prep has no hours rule, or the sun does not rise or
 * set that day (polar day / night).
 */
function prepDayHours(prep, date, latitude, longitude, timeZone) {
    const rule = exports.PREP_HOURS_RULES[prep];
    if (!rule || !Number.isFinite(latitude) || !Number.isFinite(longitude))
        return null;
    const zone = (0, calendarVariant_1.isValidIanaTimeZone)(timeZone) ? timeZone : calendarVariant_1.DEFAULT_CALENDAR_TIMEZONE;
    const localNoon = Date.parse((0, date_1.localDateToUTCMidnight)(date, zone)) + 12 * 60 * MINUTE_MS;
    const t = suncalc_1.default.getTimes(new Date(localNoon), latitude, longitude);
    const rise = t.sunrise?.getTime();
    const set = t.sunset?.getTime();
    if (!Number.isFinite(rise) || !Number.isFinite(set) || set <= rise)
        return null;
    const afternoonStart = set - rule.afternoonMinutesBeforeSunset * MINUTE_MS;
    return {
        date,
        timezone: zone,
        sunrise: hhmm(rise, zone),
        sunset: hhmm(set, zone),
        afternoon: {
            start: hhmm(afternoonStart, zone),
            end: hhmm(set, zone),
            stirFrom: hhmm(afternoonStart, zone),
            stirBy: hhmm(set - rule.latestStirMinutesBeforeSunset * MINUTE_MS, zone),
        },
        morning: {
            start: hhmm(rise, zone),
            end: hhmm(rise + rule.morningMinutesAfterSunrise * MINUTE_MS, zone),
        },
    };
}
/** One line: "אחר הצהריים 14:20–16:50 (מומלץ) · בוקר 06:20–08:20 (אפשרי גם)". */
function describePrepDayHours(h) {
    const a = `${h.afternoon.start}–${h.afternoon.end}`;
    const m = `${h.morning.start}–${h.morning.end}`;
    return {
        he: `אחר הצהריים ${a} (מומלץ) · בוקר ${m} (אפשרי גם)`,
        en: `Afternoon ${a} (recommended) · Morning ${m} (also possible)`,
    };
}
/** The stirring hint for the afternoon window. */
function describePrepStirHint(h) {
    return {
        he: `התחילו לערבב בשעה ${h.afternoon.stirFrom} (ולא אחרי ${h.afternoon.stirBy}), ויישמו מיד בסיום, עד השקיעה (${h.sunset}).`,
        en: `Start stirring at ${h.afternoon.stirFrom} (no later than ${h.afternoon.stirBy}) and apply right after, before sunset (${h.sunset}).`,
    };
}
//# sourceMappingURL=prepHours.js.map
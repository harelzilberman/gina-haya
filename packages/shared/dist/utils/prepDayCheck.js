"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_SUGGESTED_DATES = void 0;
exports.isSoilWorkDay = isSoilWorkDay;
exports.isTransplantDay = isTransplantDay;
exports.isSowingDay = isSowingDay;
exports.isActivityAstroWindow = isActivityAstroWindow;
exports.isActivityCalendarRecommended = isActivityCalendarRecommended;
exports.prepDayReasons = prepDayReasons;
exports.evaluatePrepDay = evaluatePrepDay;
exports.suggestPrepDates = suggestPrepDates;
exports.decideManualSchedule = decideManualSchedule;
exports.templateDefaultDate = templateDefaultDate;
const bdPrepRules_1 = require("../constants/bdPrepRules");
const manualActivities_1 = require("../constants/manualActivities");
const crops_1 = require("./crops");
/** Soil work: descending moon (hemisphere rule already applied), not a node or perigee day. */
function isSoilWorkDay(day) {
    const node = day.nodeBlackoutToday ?? day.nodeActive;
    return !node && !day.perigeeActive && day.ascendingDescending === 'descending';
}
/** Transplanting: descending moon (hemisphere rule already applied), not a node or perigee day. */
function isTransplantDay(day) {
    const node = day.nodeBlackoutToday ?? day.nodeActive;
    return !node && !day.perigeeActive && day.ascendingDescending === 'descending';
}
/**
 * Sowing a crop: a day of its element, not a node or perigee day (the moon's
 * direction doesn't block). Without an element nothing is a sowing day.
 */
function isSowingDay(day, element) {
    const node = day.nodeBlackoutToday ?? day.nodeActive;
    return !!element && !node && !day.perigeeActive && day.dayType === element;
}
/** The moon / day condition for any activity. */
function isActivityAstroWindow(activity, day, ctx = {}) {
    if ((0, manualActivities_1.isPrepCode)(activity))
        return (0, bdPrepRules_1.isPrepAstroWindow)(activity, day);
    if (activity === 'SOWING')
        return isSowingDay(day, ctx.element);
    return activity === 'TRANSPLANT' ? isTransplantDay(day) : isSoilWorkDay(day);
}
/**
 * The calendar's pick: the prep window flag; soil work: a good root day;
 * sowing: an ascending moon; transplanting: a day of the crop's element.
 */
function isActivityCalendarRecommended(activity, day, ctx = {}) {
    if ((0, manualActivities_1.isPrepCode)(activity))
        return (0, bdPrepRules_1.isPrepCalendarRecommended)(activity, day);
    if (activity === 'SOWING')
        return isSowingDay(day, ctx.element) && day.ascendingDescending === 'ascending';
    if (activity === 'TRANSPLANT')
        return isTransplantDay(day) && !!ctx.element && day.dayType === ctx.element;
    return isSoilWorkDay(day) && day.dayType === 'root';
}
function transplantReasons(day, today, element) {
    if (!day)
        return soilWorkReasons(undefined, today);
    const reasons = [];
    const onDayHe = today ? 'היום' : 'ביום הזה';
    const onDayEn = today ? 'today' : 'on this day';
    const thisHe = today ? 'היום' : 'זה';
    const thisEn = today ? 'Today is' : 'This is';
    if (day.nodeBlackoutToday ?? day.nodeActive) {
        reasons.push(today
            ? { he: 'היום יום צומת — לא שותלים.', en: 'Today is a node day — no transplanting.' }
            : { he: 'זה יום צומת — לא שותלים בו.', en: 'This is a node day — no transplanting.' });
    }
    if (day.perigeeActive) {
        reasons.push({
            he: `הירח קרוב לכדור הארץ (פריגאה) ${onDayHe} — עדיף לא לשתול.`,
            en: `The moon is at perigee ${onDayEn} — better not to transplant.`,
        });
    }
    reasons.push(day.ascendingDescending === 'descending'
        ? { he: `הירח יורד ${onDayHe} ✓`, en: `The moon is descending ${onDayEn} ✓` }
        : { he: `הירח עולה ${onDayHe} — שתילה מחכה לירח יורד.`, en: `The moon is ascending ${onDayEn} — transplanting waits for a descending moon.` });
    if (element && day.dayType) {
        const wanted = crops_1.ELEMENT_DAY_LABELS[element];
        const actual = crops_1.ELEMENT_DAY_LABELS[day.dayType];
        reasons.push(day.dayType === element
            ? { he: `${thisHe} ${wanted.he}, כמו הגידול — מומלץ ✓`, en: `${thisEn} a ${wanted.en}, matching the crop — recommended ✓` }
            : { he: `${thisHe} ${actual.he}. לגידול הזה עדיף ${wanted.he}, אבל זה לא חובה ✓`, en: `${thisEn} a ${actual.en}. A ${wanted.en} suits this crop better, but isn't required ✓` });
    }
    return reasons;
}
function sowingReasons(day, today, element) {
    if (!element)
        return [{ he: 'בחרו גידול כדי לבדוק את היום.', en: 'Choose a crop to check the day.' }];
    if (!day)
        return soilWorkReasons(undefined, today);
    const reasons = [];
    const onDayHe = today ? 'היום' : 'ביום הזה';
    const onDayEn = today ? 'today' : 'on this day';
    const thisHe = today ? 'היום' : 'זה';
    const thisEn = today ? 'Today is' : 'This is';
    const wanted = crops_1.ELEMENT_DAY_LABELS[element];
    if (day.nodeBlackoutToday ?? day.nodeActive) {
        reasons.push(today
            ? { he: 'היום יום צומת — לא זורעים.', en: 'Today is a node day — no sowing.' }
            : { he: 'זה יום צומת — לא זורעים בו.', en: 'This is a node day — no sowing.' });
    }
    if (day.perigeeActive) {
        reasons.push({
            he: `הירח קרוב לכדור הארץ (פריגאה) ${onDayHe} — עדיף לא לזרוע.`,
            en: `The moon is at perigee ${onDayEn} — better not to sow.`,
        });
    }
    if (day.dayType === element) {
        reasons.push({ he: `${thisHe} ${wanted.he} ✓`, en: `${thisEn} a ${wanted.en} ✓` });
    }
    else if (day.dayType) {
        const actual = crops_1.ELEMENT_DAY_LABELS[day.dayType];
        reasons.push({
            he: `${thisHe} ${actual.he} — הגידול הזה מחכה ל${wanted.he}.`,
            en: `${thisEn} a ${actual.en} — this crop waits for a ${wanted.en}.`,
        });
    }
    reasons.push(day.ascendingDescending === 'ascending'
        ? { he: `הירח עולה ${onDayHe} — מומלץ לזריעה ✓`, en: `The moon is ascending ${onDayEn} — recommended for sowing ✓` }
        : { he: `הירח יורד ${onDayHe}: אפשר לזרוע, אבל ירח עולה עדיף ✓`, en: `The moon is descending ${onDayEn}: you can sow, though an ascending moon is better ✓` });
    return reasons;
}
function soilWorkReasons(day, today) {
    if (!day) {
        return [today
                ? { he: 'אין נתוני לוח ביודינמי להיום.', en: 'No biodynamic calendar data for today.' }
                : { he: 'אין נתוני לוח ביודינמי ליום הזה.', en: 'No biodynamic calendar data for this day.' }];
    }
    const reasons = [];
    const onDayHe = today ? 'היום' : 'ביום הזה';
    const onDayEn = today ? 'today' : 'on this day';
    if (day.nodeBlackoutToday ?? day.nodeActive) {
        reasons.push(today
            ? { he: 'היום יום צומת — נותנים לאדמה לנוח.', en: 'Today is a node day — let the soil rest.' }
            : { he: 'זה יום צומת — נותנים בו לאדמה לנוח.', en: 'This is a node day — let the soil rest.' });
    }
    if (day.perigeeActive) {
        reasons.push({
            he: `הירח קרוב לכדור הארץ (פריגאה) ${onDayHe} — עדיף לא לעבוד באדמה.`,
            en: `The moon is at perigee ${onDayEn} — better not to work the soil.`,
        });
    }
    reasons.push(day.ascendingDescending === 'descending'
        ? { he: `הירח יורד ${onDayHe} ✓`, en: `The moon is descending ${onDayEn} ✓` }
        : { he: `הירח עולה ${onDayHe} — עבודת אדמה מחכה לירח יורד.`, en: `The moon is ascending ${onDayEn} — soil work waits for a descending moon.` });
    if (isSoilWorkDay(day) && day.dayType === 'root') {
        reasons.push(today
            ? { he: 'היום יום שורש — הכי טוב לעבודת אדמה ✓', en: 'Today is a root day — the best for soil work ✓' }
            : { he: 'זה יום שורש — הכי טוב לעבודת אדמה ✓', en: 'This is a root day — the best for soil work ✓' });
    }
    return reasons;
}
/**
 * Reasons for one day. `when: 'today'` words them for today ("הירח יורד היום"),
 * 'date' for a chosen date ("הירח יורד ביום הזה").
 */
function prepDayReasons(prep, day, conflict, when = 'date', ctx = {}) {
    if (prep === 'SOWING')
        return sowingReasons(day, when === 'today', ctx.element);
    if (prep === 'TRANSPLANT')
        return transplantReasons(day, when === 'today', ctx.element);
    if (!(0, manualActivities_1.isPrepCode)(prep))
        return soilWorkReasons(day, when === 'today');
    const reasons = [];
    const label = bdPrepRules_1.PREP_LABELS[prep];
    const today = when === 'today';
    if (!day) {
        reasons.push(today
            ? { he: 'אין נתוני לוח ביודינמי להיום.', en: 'No biodynamic calendar data for today.' }
            : { he: 'אין נתוני לוח ביודינמי ליום הזה.', en: 'No biodynamic calendar data for this day.' });
    }
    else {
        const node = day.nodeBlackoutToday ?? day.nodeActive;
        const wantsDescending = prep !== 'BD501';
        const descending = day.ascendingDescending === 'descending';
        const onDayHe = today ? 'היום' : 'ביום הזה';
        const onDayEn = today ? 'today' : 'on this day';
        if (node) {
            reasons.push(today
                ? { he: 'היום יום צומת — לא מיישמים פרפרטים.', en: 'Today is a node day — no preps are applied.' }
                : { he: 'זה יום צומת — לא מיישמים בו פרפרטים.', en: 'This is a node day — no preps are applied.' });
        }
        if (wantsDescending) {
            reasons.push(descending
                ? { he: `הירח יורד ${onDayHe} ✓`, en: `The moon is descending ${onDayEn} ✓` }
                : { he: `הירח עולה ${onDayHe} — ${label.he} מחכה לירח יורד.`, en: `The moon is ascending ${onDayEn} — ${label.en} waits for a descending moon.` });
        }
        else if (!descending) {
            reasons.push({ he: `הירח עולה ${onDayHe} ✓`, en: `The moon is ascending ${onDayEn} ✓` });
        }
        else {
            // The calendar also marks some descending days for 501 (full moon, moon opposite Saturn)
            reasons.push(day.prep501Recommended
                ? { he: `הירח יורד ${onDayHe}, ובכל זאת הלוח מסמן יום מתאים ל${label.he} ✓`, en: `The moon is descending ${onDayEn}, but the calendar still marks it for ${label.en} ✓` }
                : { he: `הירח יורד ${onDayHe} — ${label.he} מחכה לירח עולה.`, en: `The moon is descending ${onDayEn} — ${label.en} waits for an ascending moon.` });
        }
        if (prep === 'BD501' && day.perigeeActive) {
            reasons.push({
                he: `הירח קרוב לכדור הארץ (פריגאה) ${onDayHe} — עדיף לא ליישם ${label.he}.`,
                en: `The moon is at perigee ${onDayEn} — better not to apply ${label.en}.`,
            });
        }
        if (prep === 'CPP' && (0, bdPrepRules_1.isPrepCalendarRecommended)(prep, day)) {
            reasons.push(today
                ? { he: `היום יום שורש — מומלץ ל${label.he} ✓`, en: `Today is a root day — recommended for ${label.en} ✓` }
                : { he: `זה יום שורש — מומלץ ל${label.he} ✓`, en: `This is a root day — recommended for ${label.en} ✓` });
        }
        if (!node && prep !== 'CPP' && (0, bdPrepRules_1.isPrepCalendarRecommended)(prep, day)) {
            reasons.push(today
                ? { he: `הלוח מסמן את היום כחלון מומלץ ל${label.he}.`, en: `The calendar marks today as a recommended ${label.en} window.` }
                : { he: `הלוח מסמן את היום הזה כחלון מומלץ ל${label.he}.`, en: `The calendar marks this day as a recommended ${label.en} window.` });
        }
    }
    if (conflict)
        reasons.push((0, bdPrepRules_1.describePrepConflict)(prep, conflict));
    return reasons;
}
/**
 * The verdict for one date (`day` undefined: no calendar data → not good).
 * `prep` may be any manual activity; only BD preps have a cooldown.
 */
function evaluatePrepDay(prep, date, day, history, when = 'date', ctx = {}) {
    const conflict = (0, manualActivities_1.isPrepCode)(prep) ? (0, bdPrepRules_1.findPrepConflict)(prep, date, history) : null;
    const astroOk = !!day && isActivityAstroWindow(prep, day, ctx);
    return {
        date,
        good: astroOk && !conflict,
        astroOk,
        calendarRecommended: !!day && isActivityCalendarRecommended(prep, day, ctx),
        cooldownOk: !conflict,
        conflict,
        reasons: prepDayReasons(prep, day, conflict, when, ctx),
    };
}
// ── Scheduling decision ──────────────────────────────────────────────────────
exports.MAX_SUGGESTED_DATES = 3;
function dayDistance(a, b) {
    return Math.abs(Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000));
}
/**
 * Nearest good dates to `date` (not before `today`), closest first; on a tie
 * the earlier date wins. Good = moon / node fit and no cooldown conflict.
 */
function suggestPrepDates(prep, date, today, days, history, max = exports.MAX_SUGGESTED_DATES, ctx = {}) {
    return days
        .filter(d => d.date >= today && d.date !== date)
        .filter(d => isActivityAstroWindow(prep, d, ctx) && !((0, manualActivities_1.isPrepCode)(prep) && (0, bdPrepRules_1.findPrepConflict)(prep, d.date, history)))
        .map(d => d.date)
        .sort((a, b) => dayDistance(a, date) - dayDistance(b, date) || a.localeCompare(b))
        .slice(0, max)
        .sort();
}
function decideManualSchedule(input) {
    const { prep, date, today, days, history, force, element } = input;
    const conflict = (0, manualActivities_1.isPrepCode)(prep) ? (0, bdPrepRules_1.findPrepConflict)(prep, date, history) : null;
    if (conflict) {
        return {
            kind: 'cooldown',
            conflict,
            reason: (0, bdPrepRules_1.describePrepConflict)(prep, conflict),
            earliestAllowedDate: (0, bdPrepRules_1.earliestAllowedPrepDate)(prep, date, history),
        };
    }
    if (force)
        return { kind: 'ok', forced: true };
    const day = days.find(d => d.date === date);
    const verdict = evaluatePrepDay(prep, date, day, history, 'date', { element });
    if (verdict.good)
        return { kind: 'ok', forced: false };
    const label = manualActivities_1.MANUAL_ACTIVITY_LABELS[prep];
    return {
        kind: 'notGoodDay',
        warning: {
            he: `התאריך הזה פחות מתאים ל${label.he} לפי הלוח, ולכן עוד לא הוספתי אותו ליומן.`,
            en: `This date is not a good ${label.en} day by the calendar, so I haven't added it yet.`,
        },
        reasons: verdict.reasons.filter(r => !r.he.endsWith('✓')),
        suggestedDates: suggestPrepDates(prep, date, today, days, history, exports.MAX_SUGGESTED_DATES, { element }),
    };
}
// ── addToCalendar task templates ─────────────────────────────────────────────
/**
 * The suggested date for a manual's task template: the first good day for its
 * activity on or after today + offsetDays (searching `days`); with no activity,
 * or no good day in `days`, today + offsetDays itself.
 */
function templateDefaultDate(template, today, days, history = [], ctx = {}) {
    const from = addDaysUTC(today, Math.max(0, Math.round(template.offsetDays)));
    const activity = template.activityCode;
    if (!activity)
        return from;
    const good = days
        .filter(d => d.date >= from)
        .sort((a, b) => a.date.localeCompare(b.date))
        .find(d => evaluatePrepDay(activity, d.date, d, history, 'date', ctx).good);
    return good?.date ?? from;
}
function addDaysUTC(iso, n) {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
//# sourceMappingURL=prepDayCheck.js.map
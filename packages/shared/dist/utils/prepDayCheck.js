"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.MAX_SUGGESTED_DATES = void 0;
exports.prepDayReasons = prepDayReasons;
exports.evaluatePrepDay = evaluatePrepDay;
exports.suggestPrepDates = suggestPrepDates;
exports.decideManualSchedule = decideManualSchedule;
const bdPrepRules_1 = require("../constants/bdPrepRules");
/**
 * Reasons for one day. `when: 'today'` words them for today ("הירח יורד היום"),
 * 'date' for a chosen date ("הירח יורד ביום הזה").
 */
function prepDayReasons(prep, day, conflict, when = 'date') {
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
        else {
            reasons.push(!descending || day.prep501Recommended
                ? { he: `הירח עולה ${onDayHe} ✓`, en: `The moon is ascending ${onDayEn} ✓` }
                : { he: `הירח יורד ${onDayHe} — ${label.he} מחכה לירח עולה.`, en: `The moon is descending ${onDayEn} — ${label.en} waits for an ascending moon.` });
        }
        if (!node && (0, bdPrepRules_1.isPrepCalendarRecommended)(prep, day) && prep !== 'CPP') {
            reasons.push(today
                ? { he: `הלוח מסמן את היום כחלון מומלץ ל${label.he}.`, en: `The calendar marks today as a recommended ${label.en} window.` }
                : { he: `הלוח מסמן את היום הזה כחלון מומלץ ל${label.he}.`, en: `The calendar marks this day as a recommended ${label.en} window.` });
        }
    }
    if (conflict)
        reasons.push((0, bdPrepRules_1.describePrepConflict)(prep, conflict));
    return reasons;
}
/** The verdict for one date (`day` undefined: no calendar data → not good). */
function evaluatePrepDay(prep, date, day, history, when = 'date') {
    const conflict = (0, bdPrepRules_1.findPrepConflict)(prep, date, history);
    const astroOk = !!day && (0, bdPrepRules_1.isPrepAstroWindow)(prep, day);
    return {
        date,
        good: astroOk && !conflict,
        astroOk,
        calendarRecommended: !!day && (0, bdPrepRules_1.isPrepCalendarRecommended)(prep, day),
        cooldownOk: !conflict,
        conflict,
        reasons: prepDayReasons(prep, day, conflict, when),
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
function suggestPrepDates(prep, date, today, days, history, max = exports.MAX_SUGGESTED_DATES) {
    return days
        .filter(d => d.date >= today && d.date !== date)
        .filter(d => (0, bdPrepRules_1.isPrepAstroWindow)(prep, d) && !(0, bdPrepRules_1.findPrepConflict)(prep, d.date, history))
        .map(d => d.date)
        .sort((a, b) => dayDistance(a, date) - dayDistance(b, date) || a.localeCompare(b))
        .slice(0, max)
        .sort();
}
function decideManualSchedule(input) {
    const { prep, date, today, days, history, force } = input;
    const conflict = (0, bdPrepRules_1.findPrepConflict)(prep, date, history);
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
    const verdict = evaluatePrepDay(prep, date, day, history, 'date');
    if (verdict.good)
        return { kind: 'ok', forced: false };
    const label = bdPrepRules_1.PREP_LABELS[prep];
    return {
        kind: 'notGoodDay',
        warning: {
            he: `התאריך הזה פחות מתאים ל${label.he} לפי הלוח, ולכן עוד לא הוספתי אותו ליומן.`,
            en: `This date is not a good ${label.en} day by the calendar, so I haven't added it yet.`,
        },
        reasons: verdict.reasons.filter(r => !r.he.endsWith('✓')),
        suggestedDates: suggestPrepDates(prep, date, today, days, history),
    };
}
//# sourceMappingURL=prepDayCheck.js.map
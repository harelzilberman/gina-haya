"use strict";
// ── Biodynamic prep spacing rules ────────────────────────────────────────────
//
// TypeScript twin of apply_prep_cooldowns() + prep_recommendations() in
// packages/api/scripts/generate_calendar.py — that script applies these rules
// when it marks the calendar's prep windows (prep_500_recommended, …). Here
// they are checked against a garden's REAL prep history: logged bd_prep events
// plus tasks — done + pending when PLANNING, done only for HISTORY (see
// PrepCountMode / prepEventsFromTasks); skipped tasks never count,
// e.g. before a guided manual adds a prep to the calendar. Keep the two in sync.
//
//   פרפרט 500: min 28 days between applications
//   פרפרט 501: min 14 days between applications, and not within 7 days after a 500
//   CPP:       min 21 days between applications
//   500 and 501 never on the same day
//
// (The generator's per-season / per-month caps only thin out the calendar's
// suggested windows; they are not applied to user scheduling.)
Object.defineProperty(exports, "__esModule", { value: true });
exports.PREP_COUNTED_STATUSES = exports.CPP_NAMES = exports.PREP_LABELS = exports.BD501_BUFFER_AFTER_500_DAYS = exports.PREP_MIN_INTERVAL_DAYS = exports.PREP_CODES = void 0;
exports.normalizePrepCode = normalizePrepCode;
exports.prepEventsFromTasks = prepEventsFromTasks;
exports.findPrepConflict = findPrepConflict;
exports.earliestAllowedPrepDate = earliestAllowedPrepDate;
exports.describePrepConflict = describePrepConflict;
exports.isPrepAstroWindow = isPrepAstroWindow;
exports.isPrepCalendarRecommended = isPrepCalendarRecommended;
exports.PREP_CODES = ['BD500', 'BD501', 'CPP'];
/** Minimum days between two applications of the same prep. */
exports.PREP_MIN_INTERVAL_DAYS = {
    BD500: 28,
    BD501: 14,
    CPP: 21,
};
/** פרפרט 501 is blocked for this many days after a 500 (day 0 = the 500 day). */
exports.BD501_BUFFER_AFTER_500_DAYS = 7;
exports.PREP_LABELS = {
    BD500: { he: 'פרפרט 500', en: 'BD 500 (horn manure)' },
    BD501: { he: 'פרפרט 501', en: 'BD 501 (horn silica)' },
    CPP: { he: 'CPP', en: 'CPP (cow pat pit)' },
};
/** The names CPP goes by in free text. "קומפוסט בחבית" (composting in a barrel) is not one. */
exports.CPP_NAMES = ['cpp', 'cow pat', 'barrel compost', 'בור פרה', 'קומפוסט חבית'];
const CPP_NAME = /cpp|cow\s*pat|barrel\s+compost|בור\s+פרה|קומפוסט\s+חבית/;
/** Free-text prep names ("500", "bd500", "פרפרט 501", "cpp") → PrepCode, or null. */
function normalizePrepCode(name) {
    if (!name)
        return null;
    const s = String(name).toLowerCase();
    if (/501/.test(s))
        return 'BD501';
    if (/500/.test(s))
        return 'BD500';
    if (CPP_NAME.test(s))
        return 'CPP';
    return null;
}
function dayDiff(a, b) {
    return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
}
function addDays(dateISO, n) {
    const [y, m, d] = dateISO.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
exports.PREP_COUNTED_STATUSES = {
    planning: ['done', 'pending'],
    history: ['done'],
};
/**
 * garden_tasks rows → spacing events for `mode`. done → 'applied', pending →
 * 'scheduled' (planning only). `prepOf` names the row's prep, or null.
 */
function prepEventsFromTasks(rows, prepOf, mode, opts = {}) {
    const counted = exports.PREP_COUNTED_STATUSES[mode];
    const out = [];
    for (const row of rows) {
        if (!row.date || !counted.includes(row.status))
            continue;
        if (opts.excludeTaskId && row.id === opts.excludeTaskId)
            continue;
        const code = prepOf(row);
        if (code)
            out.push({ prepCode: code, date: String(row.date).slice(0, 10), source: row.status === 'done' ? 'applied' : 'scheduled' });
    }
    return out;
}
/** The first rule `prep` on `date` breaks against `history`, or null when it is allowed. */
function findPrepConflict(prep, date, history) {
    // Most informative first: same prep, then 500/501 interplay.
    const sorted = [...history].sort((x, y) => Math.abs(dayDiff(date, x.date)) - Math.abs(dayDiff(date, y.date)));
    for (const ev of sorted) {
        const diff = dayDiff(date, ev.date); // >0: candidate after the event
        if (ev.prepCode === prep) {
            const min = exports.PREP_MIN_INTERVAL_DAYS[prep];
            if (Math.abs(diff) < min)
                return { rule: 'interval', other: ev, minDays: min };
        }
    }
    for (const ev of sorted) {
        const diff = dayDiff(date, ev.date);
        const pair = new Set([prep, ev.prepCode]);
        if (pair.has('BD500') && pair.has('BD501')) {
            if (diff === 0)
                return { rule: 'same_day_500_501', other: ev, minDays: 1 };
            // 501 must be ≥ 7 days after a 500 — in both directions of scheduling.
            const days501After500 = prep === 'BD501' ? diff : -diff;
            if (days501After500 > 0 && days501After500 < exports.BD501_BUFFER_AFTER_500_DAYS) {
                return { rule: 'buffer_after_500', other: ev, minDays: exports.BD501_BUFFER_AFTER_500_DAYS };
            }
        }
    }
    return null;
}
/** First date ≥ `from` with no conflict (searches `horizonDays`), or null. */
function earliestAllowedPrepDate(prep, from, history, horizonDays = 400) {
    for (let i = 0; i <= horizonDays; i++) {
        const d = addDays(from, i);
        if (!findPrepConflict(prep, d, history))
            return d;
    }
    return null;
}
function fmtDate(iso, lang) {
    const [y, m, d] = iso.split('-').map(Number);
    return lang === 'he' ? `${d}.${m}.${y}` : `${d}/${m}/${y}`;
}
/** Friendly bilingual explanation of a conflict. */
function describePrepConflict(prep, c) {
    const o = c.other;
    const verbHe = o.source === 'applied' ? 'יושם' : 'כבר מתוכנן';
    const verbEn = o.source === 'applied' ? 'was applied' : 'is already scheduled';
    const oHe = exports.PREP_LABELS[o.prepCode].he;
    const oEn = exports.PREP_LABELS[o.prepCode].en;
    switch (c.rule) {
        case 'interval':
            return {
                he: `${oHe} ${verbHe} ב-${fmtDate(o.date, 'he')}. בין שני יישומים של ${exports.PREP_LABELS[prep].he} צריכים לעבור לפחות ${c.minDays} ימים.`,
                en: `${oEn} ${verbEn} on ${fmtDate(o.date, 'en')}. Leave at least ${c.minDays} days between two applications of ${exports.PREP_LABELS[prep].en}.`,
            };
        case 'same_day_500_501':
            return {
                he: `${oHe} ${verbHe} באותו יום. פרפרט 500 ופרפרט 501 לא מיישמים באותו יום.`,
                en: `${oEn} ${verbEn} on the same day. BD 500 and BD 501 are never applied on the same day.`,
            };
        case 'buffer_after_500':
            return {
                he: `${oHe} ${verbHe} ב-${fmtDate(o.date, 'he')}. אחרי פרפרט 500 מחכים לפחות ${c.minDays} ימים לפני פרפרט 501.`,
                en: `${oEn} ${verbEn} on ${fmtDate(o.date, 'en')}. Wait at least ${c.minDays} days after BD 500 before BD 501.`,
            };
    }
}
/**
 * The raw astronomical condition for a prep (prep_recommendations() in the
 * generator): 500 / CPP on a descending moon, 501 on an ascending moon (or a
 * day the calendar marks for 501), never on a node day; 501 also never at perigee.
 */
function isPrepAstroWindow(prep, day) {
    const node = day.nodeBlackoutToday ?? day.nodeActive;
    if (node)
        return false;
    if (prep === 'BD501')
        return !day.perigeeActive && (day.ascendingDescending === 'ascending' || day.prep501Recommended);
    return day.ascendingDescending === 'descending';
}
/** The calendar's own spaced window flag for a prep, on a day that suits it. */
function isPrepCalendarRecommended(prep, day) {
    if (prep === 'BD500')
        return day.prep500Recommended;
    if (prep === 'BD501')
        return day.prep501Recommended && !day.perigeeActive;
    return isPrepAstroWindow(prep, day) && day.cppRecommended === true;
}
//# sourceMappingURL=bdPrepRules.js.map
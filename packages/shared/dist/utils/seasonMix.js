"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.defaultSeasonOption = defaultSeasonOption;
exports.findSeasonOption = findSeasonOption;
exports.computeSeedRate = computeSeedRate;
exports.tasksNeedSeason = tasksNeedSeason;
exports.resolveSeasonTasks = resolveSeasonTasks;
const season_1 = require("./season");
// ── Season mixes (seasonPicker, seed-rate calculator, season tasks) ─────────
//
// The options (mix, days to flowering, the months each is the default
// in) and the sowing rates live in the manual JSON
// (packages/shared/data/manuals/green-manure.json).
/**
 * The default option for the garden's local month. defaultInMonths are northern;
 * a southern garden is read six months on. An unknown latitude is read as the
 * northern hemisphere. No option claims the month → the first one.
 */
function defaultSeasonOption(options, latitude, date, timezone) {
    const month = Number((0, season_1.localDateInZone)(date, timezone).slice(5, 7)); // 1–12
    const south = latitude != null && Number(latitude) < 0;
    const northern = south ? ((month + 5) % 12) + 1 : month;
    return options.find(o => o.defaultInMonths.includes(northern)) ?? options[0];
}
function findSeasonOption(options, id) {
    return typeof id === 'string' ? options.find(o => o.id === id) : undefined;
}
/**
 * Grams of seed mix for an area, rounded up to a whole gram. Missing, negative
 * or non-numeric input → 0.
 */
function computeSeedRate(areaM2, gramsPerM2) {
    const ok = (n) => typeof n === 'number' && Number.isFinite(n) && n > 0;
    if (!ok(areaM2) || !ok(gramsPerM2))
        return 0;
    // the epsilon keeps float noise from adding a gram
    return Math.ceil(areaM2 * gramsPerM2 - 1e-9);
}
/** Does any task's date depend on the chosen season? */
function tasksNeedSeason(tasks) {
    return tasks.some(t => !!t.offsetFromSeason);
}
/** Task templates for one season: offsetFromSeason adds its minimum days to flowering. */
function resolveSeasonTasks(tasks, option) {
    return tasks.map(({ offsetFromSeason, ...t }) => ({
        ...t,
        offsetDays: t.offsetDays + (offsetFromSeason === 'daysToFloweringMin' ? option?.daysToFlowering.min ?? 0 : 0),
    }));
}
//# sourceMappingURL=seasonMix.js.map
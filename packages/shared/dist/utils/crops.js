"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SOWING_METHOD_LABELS = exports.ELEMENT_DAY_LABELS = void 0;
exports.findCrop = findCrop;
exports.normalizeCropText = normalizeCropText;
exports.searchCrops = searchCrops;
exports.cropSowingMonths = cropSowingMonths;
exports.isCropInSeason = isCropInSeason;
exports.fmtRange = fmtRange;
exports.resolveCropTasks = resolveCropTasks;
exports.cropMatchTerms = cropMatchTerms;
const textWords_1 = require("./textWords");
/** The day type as the calendar names it. */
exports.ELEMENT_DAY_LABELS = {
    root: { he: 'יום שורש', en: 'root day' },
    leaf: { he: 'יום עלה', en: 'leaf day' },
    flower: { he: 'יום פרח', en: 'flower day' },
    fruit: { he: 'יום פרי', en: 'fruit day' },
};
exports.SOWING_METHOD_LABELS = {
    direct: { he: 'זורעים ישר בערוגה', en: 'Sow straight into the bed' },
    transplant: { he: 'נהוג לשתול שתיל (אפשר לזרוע במגש)', en: 'Usually planted as a seedling (can be sown in a tray)' },
    both: { he: 'זריעה בערוגה או שתילת שתיל', en: 'Sow in the bed or plant a seedling' },
};
function findCrop(crops, id) {
    return typeof id === 'string' ? crops.find(c => c.id === id) ?? null : null;
}
// ── Search ───────────────────────────────────────────────────────────────────
/** Normalized for searching: no niqqud / geresh, base letters for final ones, יי → י, וו → ו. */
function normalizeCropText(text) {
    return (0, textWords_1.cleanWords)(text).join(' ').replace(/יי/g, 'י').replace(/וו/g, 'ו');
}
/**
 * Crops whose Hebrew or English name (or alias) contains the query; names that
 * start with it come first. A leading ה / ל / ו is dropped when nothing else
 * matches ("העגבניה"). An empty query returns the whole list.
 */
function searchCrops(crops, query) {
    const q = normalizeCropText(query);
    if (!q)
        return crops;
    const run = (needle) => crops
        .map((crop, i) => {
        const names = [crop.name.he, crop.name.en, ...crop.aliases.he, ...crop.aliases.en].map(normalizeCropText);
        const rank = names.some(n => n.startsWith(needle)) ? 0
            : names.some(n => n.split(' ').some(w => w.startsWith(needle))) ? 1
                : names.some(n => n.includes(needle)) ? 2
                    : -1;
        return { crop, rank, i };
    })
        .filter(x => x.rank >= 0)
        .sort((a, b) => a.rank - b.rank || a.i - b.i)
        .map(x => x.crop);
    const hits = run(q);
    if (hits.length || q.length < 3 || !/^[הלו]/.test(q))
        return hits;
    return run(q.slice(1));
}
// ── Season ───────────────────────────────────────────────────────────────────
/** The crop's usual months in a hemisphere (the south is six months off), sorted. */
function cropSowingMonths(crop, hemisphere = 'north') {
    const months = hemisphere === 'south' ? crop.sowingMonths.map(m => ((m + 5) % 12) + 1) : crop.sowingMonths;
    return [...months].sort((a, b) => a - b);
}
/** Is "YYYY-MM-DD" in one of the crop's usual sowing months? */
function isCropInSeason(crop, date, hemisphere = 'north') {
    return cropSowingMonths(crop, hemisphere).includes(Number(date.slice(5, 7)));
}
/** "2–3", or "5" when both ends are equal. */
function fmtRange(r) {
    return r.min === r.max ? String(r.min) : `${r.min}–${r.max}`;
}
// ── Crop-dependent calendar tasks (addToCalendar with cropActivity) ──────────
const CROP_PLACEHOLDER = /\{crop\}/g;
function fill(text, crop) {
    return { he: text.he.replace(CROP_PLACEHOLDER, crop.name.he), en: text.en.replace(CROP_PLACEHOLDER, crop.name.en.toLowerCase()) };
}
/**
 * Task templates for one crop: "{crop}" becomes its name, and a template with
 * offsetFromCrop 'germinationMaxDays' lands that many days (plus offsetDays)
 * after the start date.
 */
function resolveCropTasks(tasks, crop) {
    return tasks.map(({ offsetFromCrop, ...t }) => ({
        ...t,
        title: fill(t.title, crop),
        ...(t.notes ? { notes: fill(t.notes, crop) } : {}),
        offsetDays: t.offsetDays + (offsetFromCrop === 'germinationMaxDays' ? crop.germinationDays.max : 0),
    }));
}
/** Every name and alias of every crop, for matching task titles. */
function cropMatchTerms(crops) {
    return crops.flatMap(c => [c.name.he, c.name.en, ...c.aliases.he, ...c.aliases.en]
        .map(term => ({ term, needsPlantingWord: !!c.ambiguousName })));
}
//# sourceMappingURL=crops.js.map
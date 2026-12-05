"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildTreatmentPlan = buildTreatmentPlan;
exports.groupTreatmentPlan = groupTreatmentPlan;
exports.slotHoursLine = slotHoursLine;
exports.treatmentPlanRows = treatmentPlanRows;
const calendarVariant_1 = require("./calendarVariant");
/** The plan's tasks with their dates, in date order (same day: the JSON order). */
function buildTreatmentPlan(tasks, start) {
    return tasks
        .map((template, i) => {
        const offset = Math.max(0, Math.round(template.offsetDays));
        return { date: (0, calendarVariant_1.addDaysISO)(start, offset), day: offset + 1, template, i };
    })
        .sort((a, b) => a.day - b.day || a.i - b.i)
        .map(({ i: _i, ...e }) => e);
}
/** The plan grouped by date, for the list ("Day 1 · 5 Dec: …"). */
function groupTreatmentPlan(entries) {
    const out = [];
    for (const e of entries) {
        const last = out[out.length - 1];
        if (last && last.date === e.date)
            last.entries.push(e);
        else
            out.push({ date: e.date, day: e.day, entries: [e] });
    }
    return out;
}
/** "בוקר 06:20–08:20. לא בחום של מעל 30 מעלות." for a plan task's slot. */
function slotHoursLine(slot, hours, rule) {
    if (!slot)
        return null;
    const range = (slot === 'morning' ? hours?.morning : hours?.afternoon) ?? null;
    const max = rule?.maxTempC;
    const heat = max != null ? { he: ` לא בחום של מעל ${max} מעלות.`, en: ` Not above ${max}°C.` } : { he: '', en: '' };
    if (!range)
        return max != null ? { he: heat.he.trim(), en: heat.en.trim() } : null;
    const span = `${range.start}–${range.end}`;
    return slot === 'morning'
        ? { he: `בוקר ${span}.${heat.he}`, en: `Morning ${span}.${heat.en}` }
        : { he: `אחר הצהריים ${span}.${heat.he}`, en: `Late afternoon ${span}.${heat.en}` };
}
/** garden_tasks rows for the plan (the route adds user, status and source). */
function treatmentPlanRows(tasks, start, lang, opts) {
    return buildTreatmentPlan(tasks, start).map(({ date, template }) => {
        const lines = [
            slotHoursLine(template.slot, opts.hoursOn?.(date) ?? null, opts.hoursRule)?.[lang],
            template.notes?.[lang],
            template.slot ? opts.note?.[lang] : undefined,
            opts.link,
        ].filter((l) => !!l);
        return {
            date,
            title: template.title[lang],
            type: template.type,
            category: template.category,
            notes: lines.join('\n'),
        };
    });
}
//# sourceMappingURL=treatmentPlan.js.map
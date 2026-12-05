import { addDaysISO } from './calendarVariant';
import type { LocalizedText, ManualTaskTemplate, ManualSprayHours } from '../types/manual';
import type { DayHours } from './prepHours';

// ── A treatment plan: several tasks from one start date ──────────────────────
//
// The garlic-spray manual books "spray twice a day for three days, then check
// on day 4 and day 10" in one go. The web shows buildTreatmentPlan() as the
// list before booking; POST /api/manuals/:slug/schedule inserts
// treatmentPlanRows() — the same dates and titles.

export interface TreatmentPlanEntry {
  date: string;
  /** 1-based day of the plan (start date = day 1). */
  day: number;
  template: ManualTaskTemplate;
}

/** The plan's tasks with their dates, in date order (same day: the JSON order). */
export function buildTreatmentPlan(tasks: ManualTaskTemplate[], start: string): TreatmentPlanEntry[] {
  return tasks
    .map((template, i) => {
      const offset = Math.max(0, Math.round(template.offsetDays));
      return { date: addDaysISO(start, offset), day: offset + 1, template, i };
    })
    .sort((a, b) => a.day - b.day || a.i - b.i)
    .map(({ i: _i, ...e }) => e);
}

/** The plan grouped by date, for the list ("Day 1 · 5 Dec: …"). */
export function groupTreatmentPlan(entries: TreatmentPlanEntry[]): Array<{ date: string; day: number; entries: TreatmentPlanEntry[] }> {
  const out: Array<{ date: string; day: number; entries: TreatmentPlanEntry[] }> = [];
  for (const e of entries) {
    const last = out[out.length - 1];
    if (last && last.date === e.date) last.entries.push(e);
    else out.push({ date: e.date, day: e.day, entries: [e] });
  }
  return out;
}

/** The windows a slot line reads (the slot's own is enough). */
export type SlotHours = Partial<Pick<DayHours, 'morning' | 'afternoon'>>;
/** A heat limit adds "not above N°C" to the line. */
export type SlotRule = Partial<Pick<ManualSprayHours, 'maxTempC'>>;

/** "בוקר 06:20–08:20. לא בחום של מעל 30 מעלות." for a plan task's slot. */
export function slotHoursLine(slot: ManualTaskTemplate['slot'], hours: SlotHours | null, rule: SlotRule | undefined): LocalizedText | null {
  if (!slot) return null;
  const range = (slot === 'morning' ? hours?.morning : hours?.afternoon) ?? null;
  const max = rule?.maxTempC;
  const heat = max != null ? { he: ` לא בחום של מעל ${max} מעלות.`, en: ` Not above ${max}°C.` } : { he: '', en: '' };
  if (!range) return max != null ? { he: heat.he.trim(), en: heat.en.trim() } : null;
  const span = `${range.start}–${range.end}`;
  return slot === 'morning'
    ? { he: `בוקר ${span}.${heat.he}`, en: `Morning ${span}.${heat.en}` }
    : { he: `אחר הצהריים ${span}.${heat.he}`, en: `Late afternoon ${span}.${heat.en}` };
}

export interface TreatmentPlanRow {
  date: string;
  title: string;
  type: ManualTaskTemplate['type'];
  category: string;
  notes: string;
}

/** garden_tasks rows for the plan (the route adds user, status and source). */
export function treatmentPlanRows(
  tasks: ManualTaskTemplate[],
  start: string,
  lang: 'he' | 'en',
  opts: { link: string; hoursOn?: (date: string) => SlotHours | null; hoursRule?: SlotRule; note?: LocalizedText },
): TreatmentPlanRow[] {
  return buildTreatmentPlan(tasks, start).map(({ date, template }) => {
    const lines = [
      slotHoursLine(template.slot, opts.hoursOn?.(date) ?? null, opts.hoursRule)?.[lang],
      template.notes?.[lang],
      template.slot ? opts.note?.[lang] : undefined,
      opts.link,
    ].filter((l): l is string => !!l);
    return {
      date,
      title: template.title[lang],
      type: template.type,
      category: template.category,
      notes: lines.join('\n'),
    };
  });
}

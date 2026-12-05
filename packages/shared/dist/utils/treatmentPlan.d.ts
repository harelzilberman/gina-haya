import type { LocalizedText, ManualTaskTemplate, ManualSprayHours } from '../types/manual';
import type { DayHours } from './prepHours';
export interface TreatmentPlanEntry {
    date: string;
    /** 1-based day of the plan (start date = day 1). */
    day: number;
    template: ManualTaskTemplate;
}
/** The plan's tasks with their dates, in date order (same day: the JSON order). */
export declare function buildTreatmentPlan(tasks: ManualTaskTemplate[], start: string): TreatmentPlanEntry[];
/** The plan grouped by date, for the list ("Day 1 · 5 Dec: …"). */
export declare function groupTreatmentPlan(entries: TreatmentPlanEntry[]): Array<{
    date: string;
    day: number;
    entries: TreatmentPlanEntry[];
}>;
/** The windows a slot line reads (the slot's own is enough). */
export type SlotHours = Partial<Pick<DayHours, 'morning' | 'afternoon'>>;
/** A heat limit adds "not above N°C" to the line. */
export type SlotRule = Partial<Pick<ManualSprayHours, 'maxTempC'>>;
/** "בוקר 06:20–08:20. לא בחום של מעל 30 מעלות." for a plan task's slot. */
export declare function slotHoursLine(slot: ManualTaskTemplate['slot'], hours: SlotHours | null, rule: SlotRule | undefined): LocalizedText | null;
export interface TreatmentPlanRow {
    date: string;
    title: string;
    type: ManualTaskTemplate['type'];
    category: string;
    notes: string;
}
/** garden_tasks rows for the plan (the route adds user, status and source). */
export declare function treatmentPlanRows(tasks: ManualTaskTemplate[], start: string, lang: 'he' | 'en', opts: {
    link: string;
    hoursOn?: (date: string) => SlotHours | null;
    hoursRule?: SlotRule;
    note?: LocalizedText;
}): TreatmentPlanRow[];
//# sourceMappingURL=treatmentPlan.d.ts.map
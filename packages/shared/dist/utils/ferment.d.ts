import { type Season } from './season';
import type { FermentRange, ManualFermentCheck, PlantFermentParams } from '../types/manual';
export interface PlantFerment {
    plantsKg: number;
    waterLiters: number;
}
/** Kilograms of fresh plants → liters of water. Missing or negative input → zeros. */
export declare function computePlantFerment(plantsKg: number | null | undefined, p: PlantFermentParams): PlantFerment;
/** The garden's season on a date; null when the latitude is unknown. */
export declare function seasonOnDate(latitude: number | null | undefined, dateISO: string): Season | null;
/** The ranges to show: the season's own, or all of them when no season picks one. */
export declare function fermentRangesFor(ranges: FermentRange[], season: Season | null): FermentRange[];
export interface FermentWindow {
    minDays: number;
    maxDays: number;
}
/** From the earliest to the latest ready day of the shown ranges. */
export declare function fermentWindow(ranges: FermentRange[]): FermentWindow;
/** Days from the start to the check: the earliest of the shown ranges. */
export declare function fermentCheckDays(ranges: FermentRange[]): number;
/** The one check booked for a ferment (kept in manual state). startDate null: booked before starting. */
export interface FermentCheckBooking {
    startDate: string | null;
    date: string;
}
/**
 * The check already booked for the ferment started on `startDate` (null: none
 * started), or null when one may be booked. A check booked before starting
 * counts for a ferment that starts by its date.
 */
export declare function bookedFermentCheck(booking: FermentCheckBooking | null | undefined, startDate: string | null, todayISO: string): FermentCheckBooking | null;
export type FermentPhase = 'fermenting' | 'ready' | 'past';
/**
 * "Day N" (the start date is day 1) and where it falls: before the ready range,
 * inside it (start + minDays … start + maxDays), or after it.
 */
export declare function fermentProgress(startISO: string, todayISO: string, window: FermentWindow): {
    day: number;
    phase: FermentPhase;
    readyFrom: string;
    readyTo: string;
};
export declare function isValidFermentStart(startISO: unknown, todayISO: string): startISO is string;
/**
 * The garden_tasks fields of the "is it ready?" check: checkAfterDays after the
 * start, for the garden's season at the start (unknown latitude → the earliest
 * check), never before today. The route adds user, status and source.
 */
export declare function fermentCheckRow(widget: {
    ranges: FermentRange[];
    check: ManualFermentCheck;
}, startISO: string, garden: {
    latitude: number | null | undefined;
    timezone: string | null | undefined;
}, lang: 'he' | 'en', link: string, now?: Date): {
    date: string;
    title: string;
    type: "maintenance" | "custom";
    category: string;
    notes: string;
};
/**
 * The suggested date of a task counted from the ferment's start
 * (ManualTaskTemplate.fromFermentStart): start + offsetDays, never before today.
 * Not started → today + offsetDays.
 */
export declare function dateFromFermentStart(startISO: string | null, offsetDays: number, todayISO: string): string;
//# sourceMappingURL=ferment.d.ts.map
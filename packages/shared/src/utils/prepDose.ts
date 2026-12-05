import type { LocalizedText, PrepDoseKind, PrepDoseParams } from '../types/manual';

// ── Prep doses (BD 500, BD 501, CPP) ────────────────────────────────────────
//
// One calculation for every prep: grams and water by garden area, rounded UP to
// the prep's steps and never below its minimum batch. The numbers are per-prep
// constants in each manual's JSON (calculator.params).

export interface PrepDose {
  grams: number;
  liters: number;
  /** The garden is small enough that the minimum batch applies (spray all of it). */
  isMinimumBatch: boolean;
  /** Area the minimum batch covers at the app's rate (m²). */
  minimumBatchCoversM2: number;
  /** Number of buckets of params.bucketLiters, when liters exceed one bucket; else null. */
  buckets: number | null;
}

/** Drop float dust (3 × 0.1 → 0.30000000000000004). */
const tidy = (n: number) => Math.round(n * 1000) / 1000;

/** Round UP to the step, so rounding never under-doses. */
function ceilTo(value: number, step: number): number {
  if (!(step > 0)) return value;
  // the epsilon keeps exact multiples (2.5 / 0.5) from creeping up a step
  return tidy(Math.ceil(value / step - 1e-9) * step);
}

/** The batch for a garden area. Never below the minimum batch. */
export function computePrepDose(areaM2: number, p: PrepDoseParams): PrepDose {
  const area = Number.isFinite(areaM2) && areaM2 > 0 ? areaM2 : 0;
  const rawGrams = ceilTo(area * p.gramsPerM2, p.roundGramsTo);
  const rawLiters = ceilTo(area * p.waterLitersPerM2, p.roundLitersTo);
  const grams = Math.max(p.minGrams, rawGrams);
  const liters = Math.max(p.minWaterLiters, rawLiters);
  const bucket = p.bucketLiters ?? 0;
  return {
    grams,
    liters,
    isMinimumBatch: rawGrams <= p.minGrams && rawLiters <= p.minWaterLiters,
    minimumBatchCoversM2: Math.min(p.minGrams / p.gramsPerM2, p.minWaterLiters / p.waterLitersPerM2),
    buckets: bucket > 0 && liters > bucket ? Math.ceil(liters / bucket) : null,
  };
}

/** BD 500 batch (params: data/manuals/bd500.json). */
export const computeBd500Dose = computePrepDose;
/** BD 501 batch (params: data/manuals/bd501.json). */
export const computeBd501Dose = computePrepDose;
/** CPP (cow pat pit) batch (params: data/manuals/cpp-apply.json). */
export const computeCppDose = computePrepDose;

/** What the calculator says about each prep, beside its numbers. */
export interface PrepDoseInfo {
  /** As it reads after "grams of". */
  name: LocalizedText;
  /** Decimals shown for grams; absent → one below 10 g, none from 10 g. */
  gramDecimals?: number;
  stirNote: LocalizedText;
}

const STIR_AN_HOUR: LocalizedText = {
  he: 'ערבוב: שעה שלמה, בכל גודל של מנה.',
  en: 'Stirring: a full hour, whatever the batch size.',
};

export const PREP_DOSE_INFO: Record<PrepDoseKind, PrepDoseInfo> = {
  'bd500-dose': { name: { he: 'פרפרט 500', en: 'BD 500' }, stirNote: STIR_AN_HOUR },
  'bd501-dose': { name: { he: 'פרפרט 501', en: 'BD 501' }, gramDecimals: 1, stirNote: STIR_AN_HOUR },
  'cpp-dose': {
    name: { he: 'קומפוסט בור פרה (CPP)', en: 'cow pat pit (CPP)' },
    gramDecimals: 1,
    stirNote: { he: 'ערבוב: עשרים דקות, בכל גודל של מנה.', en: 'Stirring: twenty minutes, whatever the batch size.' },
  },
};

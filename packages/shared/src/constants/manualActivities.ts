import { PREP_CODES, PREP_LABELS, type PrepCode } from './bdPrepRules';

// ── What a guided manual times by the calendar ──────────────────────────────
//
// A BD prep (500 / 501 / CPP: moon condition + cooldown rules + application
// hours) or plain garden work that only cares about the day's quality:
//
//   SOIL_WORK — digging, loosening, composting a bed: a descending moon
//               (hemisphere-aware: variant days already apply the rule), not a
//               node or perigee day; root days preferred. No cooldown, no hours.

//   TRANSPLANT — moving a crop's seedlings out: a descending moon
//               (hemisphere-aware, as SOIL_WORK), not a node or perigee day; a
//               day of the crop's element preferred. Needs a crop. No cooldown.
//               Its afternoon hours are in the manual JSON (timingCheck.hours).

//   SOWING    — sowing a crop: a day of the crop's element (root / leaf /
//               flower / fruit), not a node or perigee day; an ascending moon
//               preferred. Needs a crop. No cooldown, no hours.

/** Activities timed for a chosen crop (cropPicker). */
export type CropActivityCode = 'SOWING' | 'TRANSPLANT';

export type ManualActivityCode = PrepCode | 'SOIL_WORK' | CropActivityCode;

export const MANUAL_ACTIVITY_CODES: readonly ManualActivityCode[] = [...PREP_CODES, 'SOIL_WORK', 'SOWING', 'TRANSPLANT'] as const;

export const MANUAL_ACTIVITY_LABELS: Record<ManualActivityCode, { he: string; en: string }> = {
  ...PREP_LABELS,
  SOIL_WORK: { he: 'עבודת אדמה', en: 'soil work' },
  SOWING: { he: 'זריעה', en: 'sowing' },
  TRANSPLANT: { he: 'שתילה', en: 'transplanting' },
};

/** Activities whose day check depends on the chosen crop's element. */
export function activityNeedsCrop(code: ManualActivityCode | null | undefined): code is CropActivityCode {
  return code === 'SOWING' || code === 'TRANSPLANT';
}

export function isPrepCode(code: ManualActivityCode | string | null | undefined): code is PrepCode {
  return !!code && (PREP_CODES as readonly string[]).includes(code);
}

export function isManualActivityCode(v: unknown): v is ManualActivityCode {
  return typeof v === 'string' && (MANUAL_ACTIVITY_CODES as readonly string[]).includes(v);
}

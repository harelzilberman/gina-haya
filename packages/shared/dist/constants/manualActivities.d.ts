import { type PrepCode } from './bdPrepRules';
/** Activities timed for a chosen crop (cropPicker). */
export type CropActivityCode = 'SOWING' | 'TRANSPLANT';
export type ManualActivityCode = PrepCode | 'SOIL_WORK' | CropActivityCode;
export declare const MANUAL_ACTIVITY_CODES: readonly ManualActivityCode[];
export declare const MANUAL_ACTIVITY_LABELS: Record<ManualActivityCode, {
    he: string;
    en: string;
}>;
/** Activities whose day check depends on the chosen crop's element. */
export declare function activityNeedsCrop(code: ManualActivityCode | null | undefined): code is CropActivityCode;
export declare function isPrepCode(code: ManualActivityCode | string | null | undefined): code is PrepCode;
export declare function isManualActivityCode(v: unknown): v is ManualActivityCode;
//# sourceMappingURL=manualActivities.d.ts.map
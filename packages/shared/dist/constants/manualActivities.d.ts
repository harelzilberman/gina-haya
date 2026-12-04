import { type PrepCode } from './bdPrepRules';
export type ManualActivityCode = PrepCode | 'SOIL_WORK';
export declare const MANUAL_ACTIVITY_CODES: readonly ManualActivityCode[];
export declare const MANUAL_ACTIVITY_LABELS: Record<ManualActivityCode, {
    he: string;
    en: string;
}>;
export declare function isPrepCode(code: ManualActivityCode | string | null | undefined): code is PrepCode;
export declare function isManualActivityCode(v: unknown): v is ManualActivityCode;
//# sourceMappingURL=manualActivities.d.ts.map
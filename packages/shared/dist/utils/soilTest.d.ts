import type { LocalizedText, ManualSoilTestWidget, SoilTestRule } from '../types/manual';
/** questionId → optionId */
export type SoilTestAnswers = Record<string, string>;
export interface SoilTestResult {
    /** Every question answered. */
    complete: boolean;
    /** Matched rules, in JSON order (empty → noIssues). */
    matched: SoilTestRule[];
    advice: LocalizedText[];
    /** Recommended compost layer (cm), or null when nothing recommends one. */
    compostCm: number | null;
}
export declare function soilTestRuleMatches(rule: SoilTestRule, answers: SoilTestAnswers): boolean;
export declare function evaluateSoilTest(widget: ManualSoilTestWidget, answers: SoilTestAnswers): SoilTestResult;
//# sourceMappingURL=soilTest.d.ts.map
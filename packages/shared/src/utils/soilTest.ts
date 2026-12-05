import type { LocalizedText, ManualQuestionnaire, SoilTestRule } from '../types/manual';

// ── Questions → advice (bed-prep's soil test, compost-pile's pile check) ────
//
// Answers → advice, from the rules in the manual JSON: a rule matches when
// every question it lists has one of its listed answers (match: 'any' → one
// is enough). With no match the widget's noIssues advice applies. The recommended compost layer is the
// largest compostCm among the matched rules (else noIssues.compostCm), and
// becomes the default of the compost calculator.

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

export function soilTestRuleMatches(rule: SoilTestRule, answers: SoilTestAnswers): boolean {
  const conditions = Object.entries(rule.when);
  const hit = ([q, options]: [string, string[]]) => answers[q] != null && options.includes(answers[q]);
  return conditions.length > 0 && (rule.match === 'any' ? conditions.some(hit) : conditions.every(hit));
}

export function evaluateSoilTest(widget: ManualQuestionnaire, answers: SoilTestAnswers): SoilTestResult {
  const complete = widget.questions.every(q => q.options.some(o => o.id === answers[q.id]));
  if (!complete) return { complete, matched: [], advice: [], compostCm: null };
  const matched = widget.rules.filter(r => soilTestRuleMatches(r, answers));
  if (matched.length === 0) {
    return { complete, matched, advice: [widget.noIssues.advice], compostCm: widget.noIssues.compostCm ?? null };
  }
  const layers = matched.map(r => r.compostCm).filter((n): n is number => typeof n === 'number');
  return { complete, matched, advice: matched.map(r => r.advice), compostCm: layers.length ? Math.max(...layers) : null };
}

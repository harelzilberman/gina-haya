"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.soilTestRuleMatches = soilTestRuleMatches;
exports.evaluateSoilTest = evaluateSoilTest;
function soilTestRuleMatches(rule, answers) {
    const conditions = Object.entries(rule.when);
    const hit = ([q, options]) => answers[q] != null && options.includes(answers[q]);
    return conditions.length > 0 && (rule.match === 'any' ? conditions.some(hit) : conditions.every(hit));
}
function evaluateSoilTest(widget, answers) {
    const complete = widget.questions.every(q => q.options.some(o => o.id === answers[q.id]));
    if (!complete)
        return { complete, matched: [], advice: [], compostCm: null };
    const matched = widget.rules.filter(r => soilTestRuleMatches(r, answers));
    if (matched.length === 0) {
        return { complete, matched, advice: [widget.noIssues.advice], compostCm: widget.noIssues.compostCm ?? null };
    }
    const layers = matched.map(r => r.compostCm).filter((n) => typeof n === 'number');
    return { complete, matched, advice: matched.map(r => r.advice), compostCm: layers.length ? Math.max(...layers) : null };
}
//# sourceMappingURL=soilTest.js.map
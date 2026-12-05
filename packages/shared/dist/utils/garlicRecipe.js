"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clampBatchLiters = clampBatchLiters;
exports.spoonAmount = spoonAmount;
exports.additiveRate = additiveRate;
exports.computeGarlicRecipe = computeGarlicRecipe;
exports.formatSpoons = formatSpoons;
exports.formatGarlic = formatGarlic;
exports.formatLiters = formatLiters;
const EPS = 1e-9;
/** Round to the step, half up, never below one step. */
function roundToStep(value, step) {
    return Math.max(step, Math.round(value / step + EPS) * step);
}
/** Tidy float noise (0.1 + 0.2). */
function tidy(n) {
    return Math.round(n * 1000) / 1000;
}
function clampBatchLiters(liters, p) {
    if (!Number.isFinite(liters) || liters <= 0)
        return p.batch.defaultLiters;
    return Math.min(p.batch.maxLiters, Math.max(p.batch.minLiters, liters));
}
function spoonAmount(totalTsp, units) {
    const rounded = tidy(roundToStep(totalTsp, units.roundTspTo));
    const tbsp = Math.floor(rounded / units.tspPerTbsp + EPS);
    const tsp = tidy(rounded - tbsp * units.tspPerTbsp);
    return { totalTsp: rounded, tbsp, tsp, ml: tidy(rounded * units.tspMl) };
}
function additiveRate(a) {
    return a.maxTspPerLiter != null ? Math.min(a.tspPerLiter, a.maxTspPerLiter) : a.tspPerLiter;
}
function computeGarlicRecipe(p, input) {
    const liters = clampBatchLiters(input.liters, p);
    const strength = p.strengths.find(s => s.id === input.strength)
        ?? p.strengths.find(s => s.id === p.defaultStrength)
        ?? p.strengths[0];
    const garlic = strength.headsPerLiter != null
        ? { heads: tidy(Math.ceil(liters * strength.headsPerLiter / p.units.roundHeadsTo - EPS) * p.units.roundHeadsTo) }
        : { cloves: Math.max(1, Math.ceil(liters * (strength.clovesPerLiter ?? 0) - EPS)) };
    const problems = p.problems.filter(pr => input.problems.includes(pr.id));
    const reasons = new Map();
    for (const pr of problems)
        for (const id of pr.additives)
            reasons.set(id, 'problem');
    const offered = new Set();
    for (const pr of problems)
        for (const id of pr.optional ?? [])
            if (!reasons.has(id))
                offered.add(id);
    for (const id of input.optional ?? [])
        if (offered.has(id))
            reasons.set(id, 'optional');
    // Requirements come along (transitively)
    const byId = new Map(p.additives.map(a => [a.id, a]));
    const queue = [...reasons.keys()];
    while (queue.length) {
        const a = byId.get(queue.shift());
        for (const req of a?.requires ?? []) {
            if (!reasons.has(req)) {
                reasons.set(req, 'required');
                queue.push(req);
            }
        }
    }
    const additives = p.additives
        .filter(a => reasons.has(a.id))
        .map(a => {
        const rate = additiveRate(a);
        const out = {
            id: a.id,
            label: a.label,
            tspPerLiter: rate,
            amount: spoonAmount(rate * liters, p.units),
            reason: reasons.get(a.id),
        };
        if (a.form)
            out.form = a.form;
        if (a.alternative) {
            const min = Math.max(1, Math.round(liters * a.alternative.perLiterMin + EPS));
            const max = Math.max(min, Math.round(liters * a.alternative.perLiterMax + EPS));
            out.alternative = { min, max, label: a.alternative.label };
        }
        return out;
    });
    const warnings = [];
    for (const a of p.additives) {
        if (reasons.has(a.id) && !warnings.some(w => w.text.he === a.warning.he)) {
            warnings.push({ additive: a.id, label: a.label, text: a.warning });
        }
    }
    return {
        liters,
        strength,
        garlic,
        waterLiters: liters,
        additives,
        warnings,
        mixNote: p.additives.some(a => reasons.has(a.id) && a.mixesPoorly) ? p.mixNote : null,
        optionalChoices: p.additives
            .filter(a => offered.has(a.id))
            .map(a => ({ id: a.id, label: a.label, chosen: reasons.get(a.id) === 'optional' })),
    };
}
/** 2.5 → "2½", 0.5 → "½", 3 → "3". */
function withHalf(n) {
    const whole = Math.floor(n + EPS);
    const half = n - whole > 0.25;
    if (!half)
        return String(whole);
    return whole === 0 ? '½' : `${whole}½`;
}
/** Joins two Hebrew amounts with ו (ו- before a digit). */
function heAnd(a, b) {
    return /^\d/.test(b) ? `${a} ו-${b}` : `${a} ו${b}`;
}
function heTsp(t) {
    if (t === 0.5)
        return 'חצי כפית';
    if (t === 1)
        return 'כפית';
    if (t === 1.5)
        return 'כפית וחצי';
    return `${withHalf(t)} כפיות`;
}
function heTbsp(n) {
    return n === 1 ? 'כף' : `${n} כפות`;
}
/** "כף וחצי כפית", "2 כפות ו-2 כפיות", "1 tbsp + ½ tsp". */
function formatSpoons(a, lang) {
    if (lang === 'he') {
        if (a.tbsp === 0)
            return heTsp(a.tsp);
        if (a.tsp === 0)
            return heTbsp(a.tbsp);
        return heAnd(heTbsp(a.tbsp), heTsp(a.tsp));
    }
    const parts = [];
    if (a.tbsp > 0)
        parts.push(`${a.tbsp} tbsp`);
    if (a.tsp > 0)
        parts.push(`${withHalf(a.tsp)} tsp`);
    return parts.join(' + ');
}
/** "4 שיני שום", "ראש שום וחצי", "3 cloves", "1½ heads". */
function formatGarlic(g, lang) {
    if ('cloves' in g) {
        if (lang === 'he')
            return g.cloves === 1 ? 'שן שום אחת' : `${g.cloves} שיני שום`;
        return g.cloves === 1 ? '1 garlic clove' : `${g.cloves} garlic cloves`;
    }
    const h = g.heads;
    if (lang === 'he') {
        if (h === 0.5)
            return 'חצי ראש שום';
        if (h === 1)
            return 'ראש שום אחד';
        if (h === 1.5)
            return 'ראש שום וחצי';
        return `${withHalf(h)} ראשי שום`;
    }
    return `${withHalf(h)} ${h > 1 ? 'heads' : 'head'} of garlic`;
}
/** "1.5 ליטר" / "1.5 L". */
function formatLiters(l, lang) {
    const n = Number.isInteger(l) ? String(l) : String(tidy(l));
    if (lang === 'he')
        return l === 1 ? 'ליטר אחד' : `${n} ליטר`;
    return `${n} L`;
}
//# sourceMappingURL=garlicRecipe.js.map
import type {
  LocalizedText,
  PestRecipeAdditive,
  PestRecipeParams,
  PestRecipeStrength,
} from '../types/manual';

// ── Garlic spray recipe by pest (garlic-spray manual, pestRecipe widget) ─────
//
// Every quantity, cap and warning comes from the widget's params in the
// manual JSON; this only scales, rounds and merges. Additives needed by more
// than one chosen problem are added once, at their per-liter rate (rates are
// never summed). An additive's `requires` come with it (baking soda → oil),
// and `maxTspPerLiter` caps it whatever its rate says.

export interface GarlicRecipeInput {
  /** Batch size in liters (clamped to the widget's range). */
  liters: number;
  /** A strength id (unknown → the default strength). */
  strength: string;
  /** Problem ids (unknown ids are ignored). */
  problems: string[];
  /** Optional additives the gardener ticked (only those the chosen problems offer count). */
  optional?: string[];
}

/** A spoon amount: the rounded total, split into tablespoons + teaspoons. */
export interface SpoonAmount {
  totalTsp: number;
  tbsp: number;
  tsp: number;
  ml: number;
}

export interface GarlicRecipeAdditive {
  id: string;
  label: LocalizedText;
  /** The rate used (after the cap). */
  tspPerLiter: number;
  amount: SpoonAmount;
  form?: LocalizedText;
  /** The countable alternative for this batch (e.g. 2–4 crushed hot peppers). */
  alternative?: { min: number; max: number; label: LocalizedText };
  /** Why it is in: a chosen problem needs it, the gardener ticked it, or another additive requires it. */
  reason: 'problem' | 'optional' | 'required';
}

export type GarlicAmount = { cloves: number } | { heads: number };

export interface GarlicRecipe {
  liters: number;
  strength: PestRecipeStrength;
  garlic: GarlicAmount;
  waterLiters: number;
  additives: GarlicRecipeAdditive[];
  /** The chosen additives' cautions, once each, in the params' additive order. */
  warnings: Array<{ additive: string; label: LocalizedText; text: LocalizedText }>;
  /** Set when oil / neem (an additive that doesn't mix with water) is in. */
  mixNote: LocalizedText | null;
  /** Optional additives the chosen problems offer (not already needed). */
  optionalChoices: Array<{ id: string; label: LocalizedText; chosen: boolean }>;
}

const EPS = 1e-9;

/** Round to the step, half up, never below one step. */
function roundToStep(value: number, step: number): number {
  return Math.max(step, Math.round(value / step + EPS) * step);
}

/** Tidy float noise (0.1 + 0.2). */
function tidy(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function clampBatchLiters(liters: number, p: PestRecipeParams): number {
  if (!Number.isFinite(liters) || liters <= 0) return p.batch.defaultLiters;
  return Math.min(p.batch.maxLiters, Math.max(p.batch.minLiters, liters));
}

export function spoonAmount(totalTsp: number, units: PestRecipeParams['units']): SpoonAmount {
  const rounded = tidy(roundToStep(totalTsp, units.roundTspTo));
  const tbsp = Math.floor(rounded / units.tspPerTbsp + EPS);
  const tsp = tidy(rounded - tbsp * units.tspPerTbsp);
  return { totalTsp: rounded, tbsp, tsp, ml: tidy(rounded * units.tspMl) };
}

export function additiveRate(a: PestRecipeAdditive): number {
  return a.maxTspPerLiter != null ? Math.min(a.tspPerLiter, a.maxTspPerLiter) : a.tspPerLiter;
}

export function computeGarlicRecipe(p: PestRecipeParams, input: GarlicRecipeInput): GarlicRecipe {
  const liters = clampBatchLiters(input.liters, p);
  const strength = p.strengths.find(s => s.id === input.strength)
    ?? p.strengths.find(s => s.id === p.defaultStrength)
    ?? p.strengths[0];

  const garlic: GarlicAmount = strength.headsPerLiter != null
    ? { heads: tidy(Math.ceil(liters * strength.headsPerLiter / p.units.roundHeadsTo - EPS) * p.units.roundHeadsTo) }
    : { cloves: Math.max(1, Math.ceil(liters * (strength.clovesPerLiter ?? 0) - EPS)) };

  const problems = p.problems.filter(pr => input.problems.includes(pr.id));
  const reasons = new Map<string, GarlicRecipeAdditive['reason']>();
  for (const pr of problems) for (const id of pr.additives) reasons.set(id, 'problem');

  const offered = new Set<string>();
  for (const pr of problems) for (const id of pr.optional ?? []) if (!reasons.has(id)) offered.add(id);
  for (const id of input.optional ?? []) if (offered.has(id)) reasons.set(id, 'optional');

  // Requirements come along (transitively)
  const byId = new Map(p.additives.map(a => [a.id, a]));
  const queue = [...reasons.keys()];
  while (queue.length) {
    const a = byId.get(queue.shift()!);
    for (const req of a?.requires ?? []) {
      if (!reasons.has(req)) { reasons.set(req, 'required'); queue.push(req); }
    }
  }

  const additives: GarlicRecipeAdditive[] = p.additives
    .filter(a => reasons.has(a.id))
    .map(a => {
      const rate = additiveRate(a);
      const out: GarlicRecipeAdditive = {
        id: a.id,
        label: a.label,
        tspPerLiter: rate,
        amount: spoonAmount(rate * liters, p.units),
        reason: reasons.get(a.id)!,
      };
      if (a.form) out.form = a.form;
      if (a.alternative) {
        const min = Math.max(1, Math.round(liters * a.alternative.perLiterMin + EPS));
        const max = Math.max(min, Math.round(liters * a.alternative.perLiterMax + EPS));
        out.alternative = { min, max, label: a.alternative.label };
      }
      return out;
    });

  const warnings: GarlicRecipe['warnings'] = [];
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

// ── Friendly text ────────────────────────────────────────────────────────────

type Lang = 'he' | 'en';

/** 2.5 → "2½", 0.5 → "½", 3 → "3". */
function withHalf(n: number): string {
  const whole = Math.floor(n + EPS);
  const half = n - whole > 0.25;
  if (!half) return String(whole);
  return whole === 0 ? '½' : `${whole}½`;
}

/** Joins two Hebrew amounts with ו (ו- before a digit). */
function heAnd(a: string, b: string): string {
  return /^\d/.test(b) ? `${a} ו-${b}` : `${a} ו${b}`;
}

function heTsp(t: number): string {
  if (t === 0.5) return 'חצי כפית';
  if (t === 1) return 'כפית';
  if (t === 1.5) return 'כפית וחצי';
  return `${withHalf(t)} כפיות`;
}

function heTbsp(n: number): string {
  return n === 1 ? 'כף' : `${n} כפות`;
}

/** "כף וחצי כפית", "2 כפות ו-2 כפיות", "1 tbsp + ½ tsp". */
export function formatSpoons(a: SpoonAmount, lang: Lang): string {
  if (lang === 'he') {
    if (a.tbsp === 0) return heTsp(a.tsp);
    if (a.tsp === 0) return heTbsp(a.tbsp);
    return heAnd(heTbsp(a.tbsp), heTsp(a.tsp));
  }
  const parts: string[] = [];
  if (a.tbsp > 0) parts.push(`${a.tbsp} tbsp`);
  if (a.tsp > 0) parts.push(`${withHalf(a.tsp)} tsp`);
  return parts.join(' + ');
}

/** "4 שיני שום", "ראש שום וחצי", "3 cloves", "1½ heads". */
export function formatGarlic(g: GarlicAmount, lang: Lang): string {
  if ('cloves' in g) {
    if (lang === 'he') return g.cloves === 1 ? 'שן שום אחת' : `${g.cloves} שיני שום`;
    return g.cloves === 1 ? '1 garlic clove' : `${g.cloves} garlic cloves`;
  }
  const h = g.heads;
  if (lang === 'he') {
    if (h === 0.5) return 'חצי ראש שום';
    if (h === 1) return 'ראש שום אחד';
    if (h === 1.5) return 'ראש שום וחצי';
    return `${withHalf(h)} ראשי שום`;
  }
  return `${withHalf(h)} ${h > 1 ? 'heads' : 'head'} of garlic`;
}

/** "1.5 ליטר" / "1.5 L". */
export function formatLiters(l: number, lang: Lang): string {
  const n = Number.isInteger(l) ? String(l) : String(tidy(l));
  if (lang === 'he') return l === 1 ? 'ליטר אחד' : `${n} ליטר`;
  return `${n} L`;
}

import type { LocalizedText, PestRecipeAdditive, PestRecipeParams, PestRecipeStrength } from '../types/manual';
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
    alternative?: {
        min: number;
        max: number;
        label: LocalizedText;
    };
    /** Why it is in: a chosen problem needs it, the gardener ticked it, or another additive requires it. */
    reason: 'problem' | 'optional' | 'required';
}
export type GarlicAmount = {
    cloves: number;
} | {
    heads: number;
};
export interface GarlicRecipe {
    liters: number;
    strength: PestRecipeStrength;
    garlic: GarlicAmount;
    waterLiters: number;
    additives: GarlicRecipeAdditive[];
    /** The chosen additives' cautions, once each, in the params' additive order. */
    warnings: Array<{
        additive: string;
        label: LocalizedText;
        text: LocalizedText;
    }>;
    /** Set when oil / neem (an additive that doesn't mix with water) is in. */
    mixNote: LocalizedText | null;
    /** Optional additives the chosen problems offer (not already needed). */
    optionalChoices: Array<{
        id: string;
        label: LocalizedText;
        chosen: boolean;
    }>;
}
export declare function clampBatchLiters(liters: number, p: PestRecipeParams): number;
export declare function spoonAmount(totalTsp: number, units: PestRecipeParams['units']): SpoonAmount;
export declare function additiveRate(a: PestRecipeAdditive): number;
export declare function computeGarlicRecipe(p: PestRecipeParams, input: GarlicRecipeInput): GarlicRecipe;
type Lang = 'he' | 'en';
/** "כף וחצי כפית", "2 כפות ו-2 כפיות", "1 tbsp + ½ tsp". */
export declare function formatSpoons(a: SpoonAmount, lang: Lang): string;
/** "4 שיני שום", "ראש שום וחצי", "3 cloves", "1½ heads". */
export declare function formatGarlic(g: GarlicAmount, lang: Lang): string;
/** "1.5 ליטר" / "1.5 L". */
export declare function formatLiters(l: number, lang: Lang): string;
export {};
//# sourceMappingURL=garlicRecipe.d.ts.map
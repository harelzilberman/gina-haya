import type { Bd501DoseParams } from '../types/manual';
import { computeBd500Dose, type Bd500Dose } from './bd500Dose';

/** Drop float dust (3 × 0.1 → 0.30000000000000004). */
const tidy = (n: number) => Math.round(n * 1000) / 1000;

/**
 * BD 501 batch for a garden area, from the manual's calculator params
 * (packages/shared/data/manuals/bd501.json). Same rules as BD 500: grams and
 * liters round UP to their steps (0.1 g, whole liters) and never go below the
 * minimum batch.
 */
export function computeBd501Dose(areaM2: number, p: Bd501DoseParams): Bd500Dose {
  const d = computeBd500Dose(areaM2, p);
  return { ...d, grams: tidy(d.grams), liters: tidy(d.liters) };
}

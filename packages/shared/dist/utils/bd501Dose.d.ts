import type { Bd501DoseParams } from '../types/manual';
import { type Bd500Dose } from './bd500Dose';
/**
 * BD 501 batch for a garden area, from the manual's calculator params
 * (packages/shared/data/manuals/bd501.json). Same rules as BD 500: grams and
 * liters round UP to their steps (0.1 g, whole liters) and never go below the
 * minimum batch.
 */
export declare function computeBd501Dose(areaM2: number, p: Bd501DoseParams): Bd500Dose;
//# sourceMappingURL=bd501Dose.d.ts.map
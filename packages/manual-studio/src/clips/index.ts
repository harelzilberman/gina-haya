import type React from 'react';
import { Bd500Gather, Bd500Water, Bd500Stir, Bd500Timing, Bd500Spray, Bd500Done } from './bd500';

/**
 * Clip registry: composition id (= "clip" in the manual JSON) → component.
 * Every clip is 1080×1080, 30 fps, 6 s, and loops seamlessly.
 */
export const CLIPS: Record<string, React.FC> = {
  'bd500-gather': Bd500Gather,
  'bd500-water':  Bd500Water,
  'bd500-stir':   Bd500Stir,
  'bd500-timing': Bd500Timing,
  'bd500-spray':  Bd500Spray,
  'bd500-done':   Bd500Done,
};

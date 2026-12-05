import { useCallback, useSyncExternalStore } from 'react';
import { findCrop, type Crop, type CropData } from '@gina-haya/shared';
import cropData from '../../../../shared/data/crops.json';
import { readManualState, writeManualState } from './manualState';

// ── The crop chosen in a manual (cropPicker → later steps) ───────────────────
// Kept in manual state (memory + localStorage when available). Widgets on the
// same step stay in sync through the listeners.

export const CROPS: Crop[] = (cropData as unknown as CropData).crops;

interface StoredChoice {
  cropId?: string;
  /** A sowing day tapped in the picker. */
  date?: string;
}

const KEY = 'crop';
const NONE: StoredChoice = {};
const listeners = new Set<() => void>();

function subscribe(on: () => void) {
  listeners.add(on);
  return () => { listeners.delete(on); };
}

export function useCropChoice(slug: string) {
  const stored = useSyncExternalStore(subscribe, () => readManualState<StoredChoice>(slug, KEY) ?? NONE);
  const set = useCallback((next: StoredChoice) => {
    writeManualState<StoredChoice>(slug, KEY, next);
    listeners.forEach(on => on());
  }, [slug]);
  const crop = findCrop(CROPS, stored.cropId) ?? undefined;
  return [{ crop, date: crop ? stored.date : undefined }, set] as const;
}

import { useCallback, useSyncExternalStore } from 'react';
import { defaultSeasonOption, findSeasonOption, type SeasonOption } from '@gina-haya/shared';
import { useGardenSwitcherStore } from '../../stores/gardenSwitcherStore';
import { readManualState, writeManualState } from './manualState';

// ── The season mix chosen in a manual (seasonPicker → later steps) ──────────
// Until the gardener chooses, it follows the current month at the active
// garden (hemisphere from its latitude; unknown → northern). The choice is kept
// in manual state. Widgets on the same step stay in sync through the listeners.

const KEY = 'season';
const listeners = new Set<() => void>();

function subscribe(on: () => void) {
  listeners.add(on);
  return () => { listeners.delete(on); };
}

export function useSeasonChoice(slug: string, options: SeasonOption[]) {
  const stored = useSyncExternalStore(subscribe, () => readManualState<string>(slug, KEY));
  const garden = useGardenSwitcherStore(s => s.gardens.find(g => g.id === s.activeGardenId));
  const latitude = garden?.latitude ?? null;
  const picked = findSeasonOption(options, stored);
  const option = picked ?? defaultSeasonOption(options, latitude, new Date(), garden?.timezone);
  const choose = useCallback((id: string) => {
    writeManualState<string>(slug, KEY, id);
    listeners.forEach(on => on());
  }, [slug]);
  const hemisphere: 'north' | 'south' = latitude != null && Number(latitude) < 0 ? 'south' : 'north';
  return { option, isDefault: !picked, hemisphere, choose };
}

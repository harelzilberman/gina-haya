import { useCallback, useEffect, useRef, useState } from 'react';
import type { ManualTimingResponse } from '@gina-haya/shared';
import { manualsApi } from '../../api/manuals';
import { useAuthStore } from '../../stores/authStore';
import { useGardenSwitcherStore } from '../../stores/gardenSwitcherStore';

// ── Timing (shared fetch for timingCheck, addToCalendar and cropPicker) ──────

const timingCache = new Map<string, Promise<ManualTimingResponse>>();

/**
 * for 'calendar': the addToCalendar activity, windows from today + the task
 * template's offsetDays. `crop`: the chosen crop, for a SOWING manual.
 */
export function useManualTiming(slug: string, purpose: 'check' | 'calendar' = 'check', crop?: string) {
  const token = useAuthStore(s => s.session?.access_token);
  const gardenId = useGardenSwitcherStore(s => s.activeGardenId);
  const key = `${slug}:${purpose}:${gardenId ?? ''}:${crop ?? ''}`;
  const [state, setState] = useState<{ key?: string; data?: ManualTimingResponse; error?: string; loading: boolean }>({ loading: !!token });
  const latest = useRef(key);
  latest.current = key;

  const load = useCallback((force = false) => {
    if (!token) { setState({ loading: false }); return; }
    if (force) timingCache.delete(key);
    let p = timingCache.get(key);
    if (!p) {
      p = manualsApi.timing(slug, token, gardenId, purpose === 'calendar', crop);
      timingCache.set(key, p);
      p.catch(() => timingCache.delete(key));
    }
    setState(s => ({ ...s, loading: true }));
    // A slower answer for an earlier crop / garden is ignored
    p.then(data => { if (latest.current === key) setState({ key, data, loading: false }); })
     .catch((err: { errorCode?: string }) => { if (latest.current === key) setState({ key, error: err?.errorCode ?? 'error', loading: false }); });
  }, [key, slug, token, gardenId, purpose, crop]);

  useEffect(() => { load(); }, [load]);
  // Never show another key's answer while this one is loading
  const current = state.key === key;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: state.loading || (!!token && !current),
    signedIn: !!token,
    gardenId,
    token,
    reload: () => load(true),
  };
}

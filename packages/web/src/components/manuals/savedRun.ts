import { useEffect, useState } from 'react';
import { IDLE_RUN, parseSavedRun, type SavedRun } from '@gina-haya/shared';
import { readManualState, writeManualState } from './manualState';
import { localIsoOf } from './manualFormat';

// ── Saved start times (persistent timer, ferment tracker) ───────────────────
// Kept in manual state (memory + localStorage; blocked storage → memory only).
// There is no server-side manual progress.

/** The manual-level key of a ferment's start: later steps read it. */
const FERMENT_KEY = 'ferment';

/** A run that, with `persist`, survives leaving the step or closing the page. */
export function useSavedRun(slug: string, key: string, persist: boolean) {
  const [run, setRun] = useState<SavedRun>(() => persist ? parseSavedRun(readManualState(slug, key)) : IDLE_RUN);
  useEffect(() => {
    if (persist) writeManualState<SavedRun>(slug, key, run);
  }, [persist, slug, key, run]);
  return [run, setRun] as const;
}

export function useFermentRun(slug: string) {
  return useSavedRun(slug, FERMENT_KEY, true);
}

/** The date the manual's ferment was started ("YYYY-MM-DD"), or null. */
export function useFermentStart(slug: string): string | null {
  const [{ startedAt }] = useState(() => parseSavedRun(readManualState(slug, FERMENT_KEY)));
  return startedAt === null ? null : localIsoOf(startedAt);
}

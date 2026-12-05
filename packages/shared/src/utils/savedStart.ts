// ── A saved start time (persistent timer, ferment tracker) ──────────────────
//
// Something the gardener started and comes back to later: a countdown that keeps
// running with the page closed, or a bucket that ferments for weeks. The web
// keeps this shape in manual state (memory + localStorage).

export interface SavedRun {
  /** Seconds already counted, while paused (timers). */
  elapsed: number;
  /** When it was started or resumed (ms since the epoch); null: not running. */
  startedAt: number | null;
  finished: boolean;
}

export const IDLE_RUN: SavedRun = { elapsed: 0, startedAt: null, finished: false };

/** Stored value → a usable run; anything missing or broken falls back to idle. */
export function parseSavedRun(raw: unknown): SavedRun {
  if (!raw || typeof raw !== 'object') return IDLE_RUN;
  const r = raw as Partial<Record<keyof SavedRun, unknown>>;
  return {
    elapsed: typeof r.elapsed === 'number' && Number.isFinite(r.elapsed) && r.elapsed > 0 ? r.elapsed : 0,
    startedAt: typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) && r.startedAt > 0 ? r.startedAt : null,
    finished: r.finished === true,
  };
}

/** A fresh start at `nowMs`. */
export function startRun(nowMs: number): SavedRun {
  return { elapsed: 0, startedAt: nowMs, finished: false };
}

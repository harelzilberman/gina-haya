export interface SavedRun {
    /** Seconds already counted, while paused (timers). */
    elapsed: number;
    /** When it was started or resumed (ms since the epoch); null: not running. */
    startedAt: number | null;
    finished: boolean;
}
export declare const IDLE_RUN: SavedRun;
/** Stored value → a usable run; anything missing or broken falls back to idle. */
export declare function parseSavedRun(raw: unknown): SavedRun;
/** A fresh start at `nowMs`. */
export declare function startRun(nowMs: number): SavedRun;
//# sourceMappingURL=savedStart.d.ts.map
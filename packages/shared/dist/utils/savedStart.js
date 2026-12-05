"use strict";
// ── A saved start time (persistent timer, ferment tracker) ──────────────────
//
// Something the gardener started and comes back to later: a countdown that keeps
// running with the page closed, or a bucket that ferments for weeks. The web
// keeps this shape in manual state (memory + localStorage).
Object.defineProperty(exports, "__esModule", { value: true });
exports.IDLE_RUN = void 0;
exports.parseSavedRun = parseSavedRun;
exports.startRun = startRun;
exports.IDLE_RUN = { elapsed: 0, startedAt: null, finished: false };
/** Stored value → a usable run; anything missing or broken falls back to idle. */
function parseSavedRun(raw) {
    if (!raw || typeof raw !== 'object')
        return exports.IDLE_RUN;
    const r = raw;
    return {
        elapsed: typeof r.elapsed === 'number' && Number.isFinite(r.elapsed) && r.elapsed > 0 ? r.elapsed : 0,
        startedAt: typeof r.startedAt === 'number' && Number.isFinite(r.startedAt) && r.startedAt > 0 ? r.startedAt : null,
        finished: r.finished === true,
    };
}
/** A fresh start at `nowMs`. */
function startRun(nowMs) {
    return { elapsed: 0, startedAt: nowMs, finished: false };
}
//# sourceMappingURL=savedStart.js.map
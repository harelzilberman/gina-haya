"use strict";
// ── Guided Manuals (מדריכים מודרכים) ────────────────────────────────────────
//
// Step-by-step how-to manuals that play like a video but advance at the
// gardener's pace. Source of truth: packages/shared/data/manuals/<slug>.json
// (+ index.json). The API serves them (GET /api/manuals…) with clip / voice /
// poster paths resolved to public Supabase Storage URLs.
Object.defineProperty(exports, "__esModule", { value: true });
exports.STEP_SOUND_DEFAULT_VOLUME = exports.AMBIENCE_DEFAULT_VOLUME = void 0;
// ── Soundscape ───────────────────────────────────────────────────────────────
// Manual JSON names sounds by base name ("birds-morning"); the manifest
// data/manuals/sounds.json (written by manual-studio's sound:build) lists every
// processed version of each base name. The API turns base names into public
// URLs; a base name missing from the manifest is simply left out.
/** Default music bed volume (0..1). */
exports.AMBIENCE_DEFAULT_VOLUME = 0.35;
/** Default step layer volume (0..1). */
exports.STEP_SOUND_DEFAULT_VOLUME = 1;
//# sourceMappingURL=manual.js.map
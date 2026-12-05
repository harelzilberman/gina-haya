# manual-studio

Animation clips and Chupchu voice lines (local Chatterbox TTS) for **Guided Manuals** (מדריכים מודרכים).
A local tool only: it is not part of the Cloudflare Pages web build or the
Railway API image (see "Builds" below).

- Manual data: `packages/shared/data/manuals/<slug>.json` + `index.json`
- Clips: Remotion compositions in `src/clips/`, one per clip id, 1080×1080, 30 fps,
  6 s seamless loops, **no text** (all text is live in the app)
- Shared visual kit: `src/kit/` (Scene, Bucket, WaterSurface, StirringStick,
  Droplets, SoilBed/Sprout, SunPosition, Moon, CalendarMotif, Chupchu; Garden.tsx:
  DiggingFork, Broadfork, Rake, Wheelbarrow, CompostPile/CompostLayer, Worm, Weed,
  Basket, SoilHand, StrawLayer)
- Manuals: `bd500` (clips `bd500-*`), `bed-prep` (clips `bedprep-*`, plus `bd500-spray`),
  `garlic-spray` (clips `garlic-*`; kit pieces in `src/kit/Garlic.tsx`),
  `bd501` (clips `bd501-*`, plus `bd500-stir`)
- Storage: public Supabase bucket `manuals` — `clips/<id>.mp4`, `clips/<id>.jpg`,
  `voice/<lang>/<slug>/<stepId>-<hash>.mp3`

## Setup

```bash
cp packages/manual-studio/.env.example packages/manual-studio/.env   # Supabase only
pnpm install
```

The scripts also read `packages/api/.env` for `SUPABASE_URL` /
`SUPABASE_SERVICE_ROLE_KEY`. The first render downloads Chrome Headless Shell
(~130 MB, once).

## Add a new manual

1. **JSON** — write `packages/shared/data/manuals/<slug>.json` (copy `bd500.json`):
   `needsReview: true` while drafting (only `ADMIN_EMAIL` sees it), Hebrew first,
   each `chupchuLine` ≤ ~20 words, `clip` = a composition id, optional `widget`.
   Add an entry to `index.json` (slug, titles, category, `stepCount`,
   `estimatedMinutes`, `order`). Dose numbers belong in the JSON (widget `params`).
2. **Clips** — add components in `src/clips/<slug>.tsx` built from `src/kit/`, and
   register each id in `src/clips/index.ts`. Drive all motion from `useLoop().p`
   with whole-number frequencies (`wave(p, k)`, `fract(p * k)`) so the last frame
   flows into the first. Preview: `pnpm --filter @gina-haya/manual-studio studio`.
3. **Render** — `pnpm --filter @gina-haya/manual-studio render [id ...]`
   → `out/<id>.mp4` (H.264, CRF 26, veryfast, muted) + `out/<id>.jpg` poster (frame 0).
4. **Voice** — local Chatterbox pipeline, see "Voice (local)" below. Lines without a
   chosen take simply have no voice; the player works without it.
5. **Upload** — `pnpm --filter @gina-haya/manual-studio upload [id ...]` → bucket
   `manuals/clips/` (the bucket is created, public, if missing). Commit
   `packages/shared/data/manuals/clips.json` (clients add `?v=<hash>`).
6. **Publish** — commit the JSON (with the voice paths), check it on `/manuals/<slug>`
   as the admin, then set `needsReview: false` and deploy the API.

## Voice (local)

Chupchu's voice is generated on this machine with **Chatterbox Multilingual**
(Resemble AI, MIT), cloned zero-shot from a reference clip. No API keys, no cost.
Everything lives in `voice-local/`:

| File | What |
|---|---|
| `voice.config.json` | reference clip, exaggeration / cfg_weight / temperature, seeds, takes per line, per-language overrides, `useNikud`, post-processing (trim + 150 ms padding, warmth EQ, optional reverb, −16 LUFS, 96 kbps mono mp3) |
| `pronunciation.he.json` | word → spoken form, applied before TTS (Hebrew prefixes ו/ה/ב/ל/מ/ש/כ are kept). Emoji and ✦ are always removed |
| `voices/chupchu_ref.wav` | the reference clip: yours, git-ignored (see `voices/README.md`) |

**Displayed vs. spoken text**: a step's `chupchuLine` is what users read. Add
`voiceText: { "he": "…", "en": "…" }` (either language optional) to a step when the
voice should say something different (numbers in words, nikud for stress, a
phonetic name). The API does not send `voiceText` to the app.

**Flow** (prefix every script with `pnpm --filter @gina-haya/manual-studio`; works from PowerShell):

1. **Clip**: put 10–20 s of clean speech at `voice-local/voices/chupchu_ref.wav`, or
   build candidates from one of your own videos (see "Reference clip from a video" below).
2. **Setup** (once): `voice:setup` creates `voice-local/.venv` (Python 3.10–3.12,
   torch 2.6.0 + CUDA 12.4, chatterbox-tts 0.1.7, phonikud) and prints a GPU check.
   Model weights (~3 GB) download to the Hugging Face cache on the first run.
3. **Generate**: `voice:gen` (optional `--manual bd500 --step gather --lang he --force --takes 1`)
   → `out/voice-takes/<manual>/<lang>/<step>/take-<n>.wav` (3 seeds per line by default).
   Unchanged lines (same spoken text, clip and settings) are skipped.
4. **Review**: `voice:review` opens http://127.0.0.1:8765 (page: `voice-local/review_static/`;
   self-check: `voice:test`). Play the takes, **choose** one
   per line, edit `voiceText` (saved into the manual JSON) and **regenerate** a line.
   Choices → `out/voice-takes/choices.json`.
5. **Finalize**: `voice:final` (`--dry-run` only encodes) runs the ffmpeg chain on each
   chosen take, uploads `voice/<lang>/<manual>/<stepId>-<hash>.mp3` to the `manuals`
   bucket (`SUPABASE_SERVICE_ROLE_KEY`, same env as `upload`) and writes the path into
   the step's `voice`. Lines without a current chosen take are skipped with a warning.
6. **Commit** the manual JSON (voice paths + any `voiceText`) and push.

Tuning: lower `cfg_weight` = slower, calmer pacing; higher `exaggeration` = more
expressive. Lines are split into sentences (≤ `maxChunkChars`, joined with
`sentencePauseMs` of silence): Chatterbox cuts long inputs short. To A/B Hebrew
nikud, set `useNikud: true` (top level or under `perLanguage.he`) and run
`voice:gen -- --lang he`: the hash changes, so new takes are made. (Chatterbox's own
Hebrew step wants `dicta_onnx`, which is not installed, so without `useNikud` the
text goes in unpointed.) `--ref builtin` uses the model's default voice, only to test the pipeline.

### Reference clip from a video

For your own content only. Once: `voice:setup:tools` (yt-dlp, demucs, faster-whisper in the
same venv; YouTube downloads use Node as yt-dlp's JS runtime). Then:

```powershell
pnpm --filter @gina-haya/manual-studio voice:ref -- --url <url>
pnpm --filter @gina-haya/manual-studio voice:ref -- --file <audio or video file>   # relative to where you run pnpm
```

Each run adds its candidates after the existing ones (cand-4, cand-5, …). Re-running the same
URL or file replaces only that source's candidates. Each `cand-<n>.txt` names the source
(URL or file path) and the time range. Pauses may be up to 1 s between sentences and after
commas, but < 0.6 s between unpunctuated words.

It downloads the audio (`out/voice-source/<id>/`), separates the voice from the music
(demucs htdemucs, GPU) and transcribes it (faster-whisper large-v3-turbo, word timestamps).
It then cuts 3–5 candidates of 10–20 s at sentence boundaries into `voice-local/voices/candidates/`
(`cand-<n>.wav`: mono 24 kHz, −18 LUFS, 30 ms fades, gentle `afftdn` only when noisy, plus
`cand-<n>.txt`). Candidates are scored on: the main narrator (Chatterbox's speaker encoder),
music bleed, word confidence, calm pace, and pauses (< 0.6 s inside a sentence, < 1 s between
sentences). Both folders are git-ignored.

In `voice:review`, the **קול הייחוס** section plays each candidate. **Test this voice**
generates BD 500 step 1 in Hebrew with it (1 take, in `out/voice-ref-tests/`, the manual is
not touched). **Use as Chupchu's voice** copies it to `voices/chupchu_ref.wav` and notes the
source in `referenceSource`. Every line's hash includes the clip, so the next `voice:gen`
regenerates all lines.

## Builds

- Cloudflare Pages builds only `@gina-haya/web` (`pnpm --filter @gina-haya/web build`);
  the web app never imports this package.
- The API Dockerfile copies only `shared`, `api` and `i18n`, so Remotion is never
  installed in the Railway image.
- This package has no `build` script, so the root `pnpm build` skips it.
- `out/` and `voice-local/.venv` are git-ignored.

## Soundscape (music bed + nature layers)

Manuals name sounds by base name: `"ambience": { "music": "music-bed" }` on the
manual, `"sound": { "layer": "birds-morning", "oneShot": "chime" }` on a step.
Adding a sound:

1. Add `{ name, category, seconds, prompt }` to `sound/sounds.json`.
2. Generate takes in ComfyUI (Stable Audio 3 Medium): `python sound/comfy_batch.py --only <name>`.
3. Listen and keep: `python sound/comfy_batch.py --review` (kept takes land in
   `sound/source/<name>.mp3`, `<name>-2.mp3` …; git-ignored).
4. `pnpm --filter @gina-haya/manual-studio sound:build` (trim, seamless loop,
   loudness, mp3 → `out/sound/`; writes `packages/shared/data/manuals/sounds.json`
   and `sound/provenance.json`). Uses ffmpeg from PATH or `$FFMPEG`.
5. `pnpm --filter @gina-haya/manual-studio sound:upload` (bucket `manuals/sound/`, 1-year cache; clients add `?v=<hash>`).
6. Commit `sounds.json` + `provenance.json`, then assign the base name in the manual JSON.

# manual-studio

Animation clips and Chupchu voice lines for **Guided Manuals** (מדריכים מודרכים).
A local tool only: it is not part of the Cloudflare Pages web build or the
Railway API image (see "Builds" below).

- Manual data: `packages/shared/data/manuals/<slug>.json` + `index.json`
- Clips: Remotion compositions in `src/clips/`, one per clip id, 1080×1080, 30 fps,
  6 s seamless loops, **no text** (all text is live in the app)
- Shared visual kit: `src/kit/` (Scene, Bucket, WaterSurface, StirringStick,
  Droplets, SoilBed/Sprout, SunPosition, Moon, CalendarMotif, Chupchu)
- Storage: public Supabase bucket `manuals` — `clips/<id>.mp4`, `clips/<id>.jpg`,
  `voice/<lang>/<slug>/<stepId>-<hash>.mp3`

## Setup

```bash
cp packages/manual-studio/.env.example packages/manual-studio/.env   # fill in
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
4. **Voice** — `pnpm --filter @gina-haya/manual-studio voice [slug]`
   (ElevenLabs, `eleven_multilingual_v2` unless `ELEVENLABS_MODEL_ID` is set). Uploads
   the mp3s and writes their paths into the manual JSON; unchanged lines are skipped
   (hash of text + voice + model + settings). No keys → skipped with a warning; the
   player works without voice. Listen to the Hebrew lines before publishing.
5. **Upload** — `pnpm --filter @gina-haya/manual-studio upload [id ...]` → bucket
   `manuals/clips/` (the bucket is created, public, if missing).
6. **Publish** — commit the JSON (with the voice paths), check it on `/manuals/<slug>`
   as the admin, then set `needsReview: false` and deploy the API.

## Builds

- Cloudflare Pages builds only `@gina-haya/web` (`pnpm --filter @gina-haya/web build`);
  the web app never imports this package.
- The API Dockerfile copies only `shared`, `api` and `i18n`, so Remotion is never
  installed in the Railway image.
- This package has no `build` script, so the root `pnpm build` skips it.
- `out/` is git-ignored.

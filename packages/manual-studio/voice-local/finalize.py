"""Chosen takes → post-processed mp3 → Supabase "manuals" bucket → manual JSON.

  pnpm --filter @gina-haya/manual-studio voice:final [-- --manual bd500 --lang he --dry-run]

For each line chosen on the review page: ffmpeg chain from voice.config.json
(silence trim with padding, warmth EQ, optional room reverb, two-pass loudness
normalisation, mono mp3), upload to voice/<lang>/<manual>/<stepId>-<hash>.mp3
with SUPABASE_SERVICE_ROLE_KEY (manual-studio/.env, then api/.env — same as
scripts/upload.ts), and write the path into step.voice[lang].
Lines without a valid chosen take are skipped with a warning.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.error
import urllib.request

import voicelib as vl

BUCKET = "manuals"
FINAL_DIR = vl.STUDIO / "out" / "voice-final"


def warn(msg: str) -> None:
    print(f"\x1b[33m⚠ {msg}\x1b[0m")


# ── ffmpeg ───────────────────────────────────────────────────────────────────

def pre_filters(post: dict) -> list[str]:
    """Everything before loudness normalisation."""
    f: list[str] = []
    trim = post.get("trimSilence", {})
    if trim.get("enabled", True):
        thr = trim.get("thresholdDb", -45)
        keep = trim.get("paddingMs", 150) / 1000
        one_side = f"silenceremove=start_periods=1:start_threshold={thr}dB:start_silence={keep}:detection=peak"
        f += [one_side, "areverse", one_side, "areverse"]
    warm = post.get("warmth", {})
    if warm.get("enabled", True):
        f.append(f"lowshelf=f={warm.get('lowShelfHz', 200)}:g={warm.get('lowShelfGainDb', 2.5)}")
        f.append(f"lowpass=f={warm.get('highCutHz', 11000)}")
    rev = post.get("reverb", {})
    if rev.get("enabled", False):
        f.append(f"aecho=0.9:0.9:{rev.get('delaysMs', '35|60')}:{rev.get('decays', '0.12|0.06')}")
    return f


def loudnorm_target(post: dict) -> str:
    return f"I={post.get('loudnessLUFS', -16)}:TP={post.get('truePeakDb', -1.5)}:LRA=11"


def encode(src: vl.Path, dst: vl.Path, post: dict) -> None:
    mp3 = post.get("mp3", {})
    base = pre_filters(post)
    target = loudnorm_target(post)
    # Pass 1: measure.
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(src),
         "-af", ",".join(base + [f"loudnorm={target}:print_format=json"]), "-f", "null", "-"],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    m = re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", p.stderr)
    if p.returncode != 0 or not m:
        raise RuntimeError(f"ffmpeg loudness pass failed for {src}:\n{p.stderr[-1500:]}")
    meas = json.loads(m.group(0))
    second = (
        f"loudnorm={target}:measured_I={meas['input_i']}:measured_TP={meas['input_tp']}"
        f":measured_LRA={meas['input_lra']}:measured_thresh={meas['input_thresh']}"
        f":offset={meas['target_offset']}:linear=true"
    )
    # Pass 2: apply + encode.
    dst.parent.mkdir(parents=True, exist_ok=True)
    cmd = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(src),
           "-af", ",".join(base + [second]),
           "-ar", str(mp3.get("sampleRate", 44100))]
    if mp3.get("mono", True):
        cmd += ["-ac", "1"]
    cmd += ["-c:a", "libmp3lame", "-b:a", f"{mp3.get('bitrateKbps', 96)}k", "-map_metadata", "-1", str(dst)]
    p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if p.returncode != 0:
        raise RuntimeError(f"ffmpeg encode failed for {src}:\n{p.stderr[-1500:]}")


# ── Supabase storage (REST, same env as scripts/lib.ts) ───────────────────────

class Storage:
    def __init__(self) -> None:
        vl.load_env()
        self.url = (os.environ.get("SUPABASE_URL") or "").rstrip("/")
        self.key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY") or ""
        if not self.url or not self.key:
            raise SystemExit("✖ SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set (manual-studio/.env or api/.env).")

    def _req(self, method: str, path: str, data: bytes | None = None, headers: dict | None = None):
        req = urllib.request.Request(
            f"{self.url}/storage/v1/{path}", data=data, method=method,
            headers={"Authorization": f"Bearer {self.key}", "apikey": self.key, **(headers or {})},
        )
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    def ensure_bucket(self) -> None:
        code, body = self._req("GET", f"bucket/{BUCKET}")
        if code == 200:
            if not json.loads(body).get("public"):
                warn(f'Bucket "{BUCKET}" exists but is not public — the app needs public URLs.')
            return
        code, body = self._req("POST", "bucket", json.dumps({"id": BUCKET, "name": BUCKET, "public": True}).encode(),
                               {"Content-Type": "application/json"})
        if code not in (200, 201) and b"already exists" not in body.lower():
            raise RuntimeError(f"create bucket: {code} {body[:300]!r}")
        print(f'Created public bucket "{BUCKET}".')

    def upload(self, storage_path: str, file: vl.Path) -> None:
        code, body = self._req("POST", f"object/{BUCKET}/{storage_path}", file.read_bytes(),
                               {"Content-Type": "audio/mpeg", "x-upsert": "true", "cache-control": "max-age=3600"})
        if code not in (200, 201):
            raise RuntimeError(f"upload {storage_path}: {code} {body[:300]!r}")


# ── main ─────────────────────────────────────────────────────────────────────

def main() -> int:
    vl.utf8_stdio()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--manual")
    ap.add_argument("--lang", choices=vl.LANGS)
    ap.add_argument("--dry-run", action="store_true", help="encode to out/voice-final only; no upload, no JSON write")
    args = ap.parse_args()

    if not shutil.which("ffmpeg"):
        print("✖ ffmpeg not found on PATH (winget install Gyan.FFmpeg).")
        return 1
    cfg = vl.load_config()
    post = cfg.get("post", {})
    post_hash = hashlib.sha256(json.dumps(post, sort_keys=True).encode()).hexdigest()
    choices = vl.read_choices()
    storage: Storage | None = None

    done = skipped = unchanged = 0
    for slug in vl.manual_slugs():
        if args.manual and slug != args.manual:
            continue
        manual = vl.read_manual(slug)
        changed = False
        for step in manual["steps"]:
            for lang in cfg.get("languages", vl.LANGS):
                if args.lang and lang != args.lang:
                    continue
                key = vl.line_key(slug, lang, step["id"])
                if not vl.display_text(step, lang):
                    continue
                meta = vl.read_meta(slug, lang, step["id"])
                choice = choices.get(key)
                if not choice:
                    warn(f"{key}: no chosen take — skipped (the player works without voice)")
                    skipped += 1
                    continue
                if not meta or choice.get("hash") != meta.get("hash"):
                    warn(f"{key}: chosen take is from an older generation — choose again — skipped")
                    skipped += 1
                    continue
                expected = vl.spoken_text(step, lang, nikud=False)
                if re.sub(r"[֑-ׇ]", "", meta.get("spokenText", "")) != expected:
                    warn(f"{key}: the text changed since generation — run voice:gen and choose again — skipped")
                    skipped += 1
                    continue
                src = vl.line_dir(slug, lang, step["id"]) / f"take-{choice['take']}.wav"
                if not src.exists():
                    warn(f"{key}: {src.name} is missing — skipped")
                    skipped += 1
                    continue

                h = hashlib.sha256(f"{meta['hash']}|{choice['take']}|{post_hash}".encode()).hexdigest()[:10]
                storage_path = f"voice/{lang}/{slug}/{step['id']}-{h}.mp3"
                if (step.get("voice") or {}).get(lang) == storage_path:
                    unchanged += 1
                    continue

                dst = FINAL_DIR / storage_path
                encode(src, dst, post)
                print(f"♪ {key}  take {choice['take']} → {dst.relative_to(vl.STUDIO)} ({dst.stat().st_size // 1024} KB)")
                if args.dry_run:
                    done += 1
                    continue
                if storage is None:
                    storage = Storage()
                    storage.ensure_bucket()
                storage.upload(storage_path, dst)
                print(f"  ↑ {BUCKET}/{storage_path}")
                step["voice"] = {**(step.get("voice") or {}), lang: storage_path}
                changed = True
                done += 1
        if changed:
            vl.write_manual(slug, manual)
            print(f"✎ {slug}.json updated")

    verb = "encoded (dry run)" if args.dry_run else "published"
    print(f"Voice: {done} {verb}, {unchanged} unchanged, {skipped} skipped.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

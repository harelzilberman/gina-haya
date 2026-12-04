"""Generate Chupchu voice takes locally with Chatterbox Multilingual.

  pnpm --filter @gina-haya/manual-studio voice:gen [-- --manual bd500 --step gather --lang he --force --takes 1]

Every line gets takesPerLine takes (one per seed) in
out/voice-takes/<manual>/<lang>/<step>/take-<n>.wav, plus meta.json with the
spoken text and the line hash. Lines whose hash (spoken text + reference clip +
all generation settings) did not change are skipped unless --force.
"""
from __future__ import annotations

import argparse
import json
import logging
import random
import sys
import time

import numpy as np
import soundfile as sf

import voicelib as vl

# Chatterbox tries dicta_onnx for Hebrew nikud and warns on every line when it is
# absent; nikud is ours to add (useNikud → phonikud), so keep the log quiet.
logging.getLogger("chatterbox.models.tokenizers.tokenizer").setLevel(logging.ERROR)


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--manual", help="manual slug (default: all in index.json)")
    p.add_argument("--step", help="step id (default: all steps)")
    p.add_argument("--lang", choices=vl.LANGS, help="he | en (default: config languages)")
    p.add_argument("--force", action="store_true", help="regenerate even when the hash is unchanged")
    p.add_argument("--takes", type=int, help="override takesPerLine for this run")
    p.add_argument("--ref", help='override the reference clip path; "builtin" = the model\'s default voice (pipeline test only)')
    p.add_argument("--out-root", help="write takes under this folder instead of out/voice-takes (voice tests)")
    return p.parse_args()


def seed_everything(seed: int) -> None:
    import torch

    random.seed(seed)
    np.random.seed(seed)
    torch.manual_seed(seed)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(seed)


class Model:
    """Loads Chatterbox once, on first use (skipped entirely when everything is cached)."""

    def __init__(self) -> None:
        self._m = None

    def get(self):
        if self._m is None:
            import torch
            from chatterbox.mtl_tts import ChatterboxMultilingualTTS

            device = "cuda" if torch.cuda.is_available() else "cpu"
            if device == "cpu":
                print("⚠ CUDA not available — running on CPU (slow).")
            t = time.time()
            print(f"Loading Chatterbox Multilingual on {device}…", flush=True)
            self._m = ChatterboxMultilingualTTS.from_pretrained(device=device)
            print(f"  model ready in {time.time() - t:.1f}s", flush=True)
        return self._m


def main() -> int:
    vl.utf8_stdio()
    args = parse_args()
    cfg = vl.load_config()
    if args.out_root:
        vl.TAKES_DIR = vl.Path(args.out_root).resolve()

    if args.ref == "builtin":
        ref, ref_hash = None, "builtin"
        print("⚠ Using the model's built-in voice, not Chupchu's reference clip (pipeline test only).")
    else:
        ref = vl.reference_clip(cfg) if not args.ref else vl.Path(args.ref).resolve()
        if not ref.exists():
            print(f"✖ Reference clip not found: {ref}\n  Put a 10–20 s clean clip there (see voice-local/voices/README.md).")
            return 1
        ref_hash = vl.file_hash(ref)

    slugs = [args.manual] if args.manual else vl.manual_slugs()
    langs = [args.lang] if args.lang else list(cfg.get("languages", vl.LANGS))

    # Collect the work first so we can print "i/N".
    jobs = []
    for slug in slugs:
        if not vl.manual_path(slug).exists():
            print(f"✖ No manual {slug}")
            return 1
        manual = vl.read_manual(slug)
        steps = [s for s in manual["steps"] if not args.step or s["id"] == args.step]
        if args.step and not steps:
            print(f"✖ No step {args.step} in {slug}")
            return 1
        for step in steps:
            for lang in langs:
                settings = vl.lang_settings(cfg, lang)
                if args.takes:
                    settings["takesPerLine"] = args.takes
                spoken = vl.spoken_text(step, lang, settings)
                if not spoken:
                    continue
                jobs.append((slug, step["id"], lang, spoken, settings))

    model = Model()
    started = time.time()
    generated = skipped = 0
    for i, (slug, step_id, lang, spoken, settings) in enumerate(jobs, 1):
        h = vl.line_hash(spoken, ref_hash, settings)
        out = vl.line_dir(slug, lang, step_id)
        meta = vl.read_meta(slug, lang, step_id)
        seeds = vl.seeds_for(settings)
        label = f"[{i}/{len(jobs)}] {vl.line_key(slug, lang, step_id)}"
        cached = (
            meta is not None
            and meta.get("hash") == h
            and all((out / t["file"]).exists() for t in meta.get("takes", []))
        )
        if cached and not args.force:
            skipped += 1
            print(f"{label}  unchanged, skipped")
            continue

        tts = model.get()
        out.mkdir(parents=True, exist_ok=True)
        for old in out.glob("take-*.wav"):
            old.unlink()
        gen_kwargs = {k: settings[k] for k in vl.GEN_KEYS if k in settings}
        if ref is not None:  # voice conditionals once per line, reused for every chunk/take
            tts.prepare_conditionals(str(ref), exaggeration=gen_kwargs.get("exaggeration", 0.5))
        chunks = vl.split_sentences(spoken, settings) if settings.get("splitSentences", True) else [spoken]
        pause = np.zeros(int(tts.sr * settings.get("sentencePauseMs", 250) / 1000), dtype=np.float32)
        takes = []
        print(f"{label}  {len(seeds)} take(s), {len(chunks)} chunk(s): {spoken}", flush=True)
        for n, seed in enumerate(seeds, 1):
            t = time.time()
            seed_everything(seed)
            parts = []
            for c in chunks:
                wav = tts.generate(c, language_id=lang, **gen_kwargs)
                if parts:
                    parts.append(pause)
                parts.append(wav.squeeze(0).detach().cpu().numpy().astype(np.float32))
            audio = np.concatenate(parts)
            fname = f"take-{n}.wav"
            sf.write(str(out / fname), audio, tts.sr)
            dur = len(audio) / tts.sr
            takes.append({"n": n, "seed": seed, "file": fname, "seconds": round(dur, 2)})
            print(f"    take {n} (seed {seed}): {dur:.1f}s audio in {time.time() - t:.1f}s", flush=True)

        meta = {
            "hash": h,
            "manual": slug,
            "step": step_id,
            "lang": lang,
            "spokenText": spoken,
            "refHash": ref_hash[:12],
            "settings": {k: settings.get(k) for k in (*vl.GEN_KEYS, "useNikud")},
            "takes": takes,
            "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%S"),
        }
        (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        generated += 1

    total = time.time() - started
    print(f"Done: {generated} line(s) generated, {skipped} unchanged — {total:.1f}s total.")
    print(f"Takes: {vl.TAKES_DIR}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

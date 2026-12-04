"""Build candidate reference clips for Chupchu's voice from a video you own.

  pnpm --filter @gina-haya/manual-studio voice:ref -- --url <youtube url> [--out voices/candidates]
  pnpm --filter @gina-haya/manual-studio voice:ref -- --file <audio or video file>

Stages (each cached in out/voice-source/<video id>/, --force redoes them):
  1. yt-dlp: best audio only → source.<ext> → source.wav (44.1 kHz stereo)
     (--file: the local file is decoded to source.wav; work dir file-<name>-<hash>)
  2. demucs htdemucs --two-stems vocals (GPU) → vocals.wav + no_vocals.wav
  3. faster-whisper (language auto, word timestamps) on vocals.wav → transcript.json
  4. candidates: 10–20 s windows of whole sentences (word gaps < 0.6 s inside a sentence,
     pauses < 1.0 s between sentences and after commas), scored by
     narrator similarity (Chatterbox's speaker encoder; also catches a second voice
     inside the window), music bleed (no_vocals vs vocals energy), word confidence,
     calm pace and gap tightness
  5. each candidate: cut at word boundaries, 30 ms fades, gentle afftdn only if the
     noise floor needs it, -18 LUFS, mono 24 kHz WAV → <out>/cand-<n>.wav + .txt
     (+ candidates.json for the review page)

Needs the optional tools: setup.ps1 -Tools (requirements-tools.txt).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import soundfile as sf

import voicelib as vl

SOURCE_ROOT = vl.STUDIO / "out" / "voice-source"
DEFAULT_OUT = vl.HERE / "voices" / "candidates"

MAX_GAP = 0.6  # s between words inside a sentence
MAX_SENT_GAP = 1.0  # s pause between sentences / after a comma inside a candidate
CLAUSE_END = re.compile(r"[,;:—–]$")
SIM_MIN = 0.75  # narrator similarity below this = probably another voice


def log(msg: str) -> None:
    print(msg, flush=True)


def run(cmd: list[str], what: str) -> subprocess.CompletedProcess:
    p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if p.returncode != 0:
        raise RuntimeError(f"{what} failed:\n{(p.stdout + p.stderr)[-2000:]}")
    return p


def fmt_t(s: float) -> str:
    return f"{int(s // 60):02d}:{s % 60:05.2f}"


# ── 1. download ──────────────────────────────────────────────────────────────

def download(url: str, force: bool) -> tuple[Path, dict]:
    import yt_dlp

    opts = {"quiet": True, "no_warnings": True, "noprogress": True, "noplaylist": True, "skip_download": True,
            "js_runtimes": {"node": {}, "deno": {}}}
    with yt_dlp.YoutubeDL(opts) as y:
        info = y.extract_info(url, download=False)
    vid = info["id"]
    work = SOURCE_ROOT / vid
    work.mkdir(parents=True, exist_ok=True)
    meta = {k: info.get(k) for k in ("id", "title", "channel", "uploader", "duration", "webpage_url")}
    meta["kind"] = "url"
    (work / "info.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")

    wav = work / "source.wav"
    if wav.exists() and not force:
        log(f"1/5 download: cached ({meta['title']}, {meta['duration']} s)")
        return work, meta
    t = time.time()
    for old in work.glob("source.*"):
        old.unlink()
    opts = {**opts, "skip_download": False, "format": "bestaudio/best", "outtmpl": str(work / "source.%(ext)s")}
    with yt_dlp.YoutubeDL(opts) as y:
        y.download([url])
    src = next(p for p in work.glob("source.*") if p.suffix != ".wav")
    run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(src), "-ac", "2", "-ar", "44100", str(wav)], "ffmpeg decode")
    log(f"1/5 download: {meta['title']} ({meta['duration']} s) in {time.time() - t:.1f}s")
    return work, meta


def user_path(p: str) -> Path:
    """Relative paths are taken from where the user ran pnpm (INIT_CWD), not voice-local/."""
    path = Path(p).expanduser()
    return path if path.is_absolute() else Path(os.environ.get("INIT_CWD") or os.getcwd()) / path


def load_file(path: Path, force: bool) -> tuple[Path, dict]:
    """--file: a local audio/video file instead of a download (same pipeline afterwards)."""
    import hashlib

    path = path.resolve()
    if not path.exists():
        raise SystemExit(f"✖ No such file: {path}")
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    stem = re.sub(r"[^\w.-]+", "_", path.stem)[:40]
    work = SOURCE_ROOT / f"file-{stem}-{h.hexdigest()[:8]}"
    work.mkdir(parents=True, exist_ok=True)
    wav = work / "source.wav"
    if not wav.exists() or force:
        t = time.time()
        run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(path), "-vn", "-ac", "2", "-ar", "44100",
             str(wav)], "ffmpeg decode")
        log(f"1/5 file: decoded {path.name} in {time.time() - t:.1f}s")
    else:
        log(f"1/5 file: cached ({path.name})")
    duration = round(sf.info(str(wav)).duration, 1)
    meta = {"id": work.name, "title": path.name, "path": str(path), "duration": duration, "kind": "file"}
    (work / "info.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2), encoding="utf-8")
    return work, meta


def source_label(meta: dict) -> str:
    if meta.get("kind") == "file":
        return f"file {meta['path']}"
    return f"{meta.get('title')} ({meta.get('webpage_url') or meta.get('id')})"


# ── 2. separation ────────────────────────────────────────────────────────────

def separate(work: Path, force: bool) -> tuple[Path, Path]:
    out = work / "htdemucs" / "source"
    vocals, rest = out / "vocals.wav", out / "no_vocals.wav"
    if vocals.exists() and rest.exists() and not force:
        log("2/5 demucs: cached")
        return vocals, rest
    import torch

    t = time.time()
    device = "cuda" if torch.cuda.is_available() else "cpu"
    base = [sys.executable, "-m", "demucs", "--two-stems", "vocals", "-n", "htdemucs", "-o", str(work)]
    try:
        run(base + ["-d", device, str(work / "source.wav")], "demucs")
    except RuntimeError as e:
        if device != "cuda" or "out of memory" not in str(e).lower():
            raise
        log("   GPU out of memory — demucs on CPU")
        device = "cpu"
        run(base + ["-d", "cpu", str(work / "source.wav")], "demucs")
    log(f"2/5 demucs ({device}): vocals / no_vocals in {time.time() - t:.1f}s")
    return vocals, rest


# ── 3. transcription ─────────────────────────────────────────────────────────

def transcribe(work: Path, vocals: Path, model_name: str, force: bool) -> dict:
    cache = work / "transcript.json"
    if cache.exists() and not force:
        data = json.loads(cache.read_text(encoding="utf-8"))
        if data.get("model") == model_name:
            log(f"3/5 whisper: cached ({data['language']}, {len(data['segments'])} segments)")
            return data
    import torch  # puts torch/lib (cuBLAS, cuDNN) on the DLL path for CTranslate2

    if sys.platform == "win32":
        os.add_dll_directory(str(Path(torch.__file__).parent / "lib"))
    from faster_whisper import WhisperModel

    t = time.time()
    try:
        model = WhisperModel(model_name, device="cuda", compute_type="int8_float16")
        device = "cuda"
    except Exception as e:  # no CUDA for CTranslate2 → CPU
        log(f"   whisper on CPU ({e.__class__.__name__})")
        model = WhisperModel(model_name, device="cpu", compute_type="int8")
        device = "cpu"
    # Decoded here (faster-whisper's own PyAV decoding breaks with av>=15): 16 kHz mono float32.
    import librosa

    audio, sr = load_mono(vocals)
    audio = librosa.resample(audio, orig_sr=sr, target_sr=16000)
    segs, info = model.transcribe(audio, language=None, word_timestamps=True, vad_filter=True,
                                  beam_size=5, condition_on_previous_text=False)
    segments = []
    for s in segs:
        words = [{"start": w.start, "end": w.end, "word": w.word, "p": w.probability} for w in (s.words or [])]
        if not words:
            continue
        segments.append({"start": words[0]["start"], "end": words[-1]["end"], "text": s.text.strip(),
                         "avg_logprob": s.avg_logprob, "no_speech_prob": s.no_speech_prob, "words": words})
    data = {"model": model_name, "language": info.language, "language_probability": info.language_probability,
            "segments": segments}
    cache.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    log(f"3/5 whisper ({device}, {model_name}): {info.language} p={info.language_probability:.2f}, "
        f"{len(segments)} segments in {time.time() - t:.1f}s")
    return data


# ── 4. candidates ────────────────────────────────────────────────────────────

def rms_db(x: np.ndarray) -> float:
    return float(20 * np.log10(np.sqrt(np.mean(np.square(x))) + 1e-9)) if x.size else -120.0


def load_mono(path: Path) -> tuple[np.ndarray, int]:
    a, sr = sf.read(str(path), dtype="float32", always_2d=True)
    return a.mean(axis=1), sr


class Speaker:
    """Chatterbox's VoiceEncoder (weights already in the HF cache from voice:gen)."""

    def __init__(self) -> None:
        import torch
        from huggingface_hub import hf_hub_download
        from chatterbox.models.voice_encoder import VoiceEncoder

        self.ve = VoiceEncoder()
        self.ve.load_state_dict(torch.load(hf_hub_download("ResembleAI/chatterbox", "ve.pt"), map_location="cpu",
                                           weights_only=True))
        self.ve.to("cuda" if torch.cuda.is_available() else "cpu").eval()
        self.sr = self.ve.hp.sample_rate

    def embed(self, clips: list[np.ndarray], sr: int) -> np.ndarray:
        import librosa  # resample here: Chatterbox asks librosa for "kaiser_fast" (needs resampy)

        clips = [librosa.resample(c, orig_sr=sr, target_sr=self.sr) for c in clips] if sr != self.sr else clips
        return self.ve.embeds_from_wavs(clips, sample_rate=self.sr, trim_top_db=None)


def sentences(transcript: dict) -> list[dict]:
    """Whisper segments break mid-sentence; regroup the words into sentences
    (ending at . ! ? …, at a pause >= MAX_SENT_GAP, or at the end)."""
    words = [w for s in transcript["segments"] for w in s["words"]]
    out, cur = [], []
    for k, w in enumerate(words):
        cur.append(w)
        nxt = words[k + 1] if k + 1 < len(words) else None
        if nxt is None or re.search(r"[.!?…]$", w["word"].strip()) or nxt["start"] - w["end"] >= MAX_SENT_GAP:
            # A pause after a comma / semicolon / colon / dash is a clause pause (like
            # between sentences); only gaps between unpunctuated words count as "inner".
            inner = [b["start"] - a["end"] for a, b in zip(cur, cur[1:]) if not CLAUSE_END.search(a["word"].strip())]
            clause = [b["start"] - a["end"] for a, b in zip(cur, cur[1:]) if CLAUSE_END.search(a["word"].strip())]
            out.append({"start": cur[0]["start"], "end": cur[-1]["end"], "words": cur,
                        "text": "".join(x["word"] for x in cur).strip(), "maxGap": max(inner, default=0.0),
                        "maxPause": max(clause, default=0.0),
                        "conf": float(np.mean([x["p"] for x in cur]))})
            cur = []
    return out


def windows(sents: list[dict], lo: float, hi: float) -> list[tuple[int, int, float, float]]:
    """Runs of whole consecutive sentences, lo–hi s long. Inside a sentence every word gap
    is < MAX_GAP; the pause between sentences may be up to MAX_SENT_GAP (calm narration
    breathes ~0.6–0.7 s there). Returns (first, last, max gap inside, max pause between)."""
    out = []
    for i in range(len(sents)):
        if sents[i]["maxGap"] >= MAX_GAP or sents[i]["maxPause"] >= MAX_SENT_GAP:
            continue
        inner, between = sents[i]["maxGap"], sents[i]["maxPause"]
        for j in range(i, len(sents)):
            if j > i:
                pause = sents[j]["start"] - sents[j - 1]["end"]
                if pause >= MAX_SENT_GAP or sents[j]["maxGap"] >= MAX_GAP or sents[j]["maxPause"] >= MAX_SENT_GAP:
                    break
                inner, between = max(inner, sents[j]["maxGap"]), max(between, pause, sents[j]["maxPause"])
            dur = sents[j]["end"] - sents[i]["start"]
            if dur > hi:
                break
            if dur >= lo:
                out.append((i, j, inner, between))
    return out


def pick(transcript: dict, vocals: Path, rest: Path, lo: float, hi: float, count: int) -> list[dict]:
    sents = sentences(transcript)
    voc, sr = load_mono(vocals)
    nov, _ = load_mono(rest)
    cut = lambda a, s, e: a[int(max(0, s) * sr): int(e * sr)]

    speaker = Speaker()
    # The narrator = mean voice of all speech, weighted by sentence length.
    usable = [(k, cut(voc, x["start"], x["end"])) for k, x in enumerate(sents) if x["end"] - x["start"] >= 1.0]
    if not usable:
        return []
    emb = dict(zip([k for k, _ in usable], speaker.embed([a for _, a in usable], sr)))
    weights = np.array([sents[k]["end"] - sents[k]["start"] for k in emb])
    centroid = (np.stack(list(emb.values())) * weights[:, None]).sum(0)
    centroid /= np.linalg.norm(centroid)

    cands = []
    for i, j, inner, between in windows(sents, lo, hi):
        start, end = sents[i]["start"], sents[j]["end"]
        group = sents[i:j + 1]
        text = " ".join(x["text"] for x in group)
        v, n = cut(voc, start, end), cut(nov, start, end)
        bleed = rms_db(n) - rms_db(v)  # music/other energy relative to the voice (dB)
        sim = float(speaker.embed([v], sr)[0] @ centroid)
        sub = [float(emb[k] @ centroid) for k in range(i, j + 1) if k in emb]
        sim_min = min(sub) if sub else sim  # a second voice shows up as one low sentence
        conf = float(np.mean([w["p"] for x in group for w in x["words"]]))
        n_words = sum(len(x["words"]) for x in group)
        pace = n_words / (end - start)  # words/s; calm narration ≈ 2–2.8

        s_spk = np.clip((min(sim, sim_min) - 0.6) / 0.35, 0, 1)
        s_music = np.clip((-15 - bleed) / 25, 0, 1)  # ≤ -40 dB → 1, ≥ -15 dB → 0
        s_conf = np.clip((conf - 0.6) / 0.35, 0, 1)  # mean word probability
        s_pace = np.clip(1 - abs(pace - 2.4) / 1.6, 0, 1)
        s_gap = 0.5 * np.clip(1 - inner / MAX_GAP, 0, 1) + 0.5 * np.clip(1 - max(0.0, between - 0.4) / 0.6, 0, 1)
        score = 100 * (0.30 * s_spk + 0.25 * s_music + 0.20 * s_conf + 0.10 * s_pace + 0.15 * s_gap)
        cands.append({
            "start": start, "end": end, "duration": end - start, "text": text, "words": n_words,
            "score": round(float(score), 1), "similarity": round(sim, 3), "similarityMin": round(sim_min, 3),
            "musicBleedDb": round(bleed, 1), "wordConfidence": round(conf, 3), "pace": round(pace, 2),
            "maxGap": round(inner, 2), "maxPause": round(between, 2), "sameSpeaker": sim_min >= SIM_MIN,
            "overlapsOther": False,
        })

    def overlap(c: dict, o: dict) -> float:
        return (min(c["end"], o["end"]) - max(c["start"], o["start"])) / min(c["duration"], o["duration"])

    # Best first, windows that mostly overlap a chosen one skipped. A short video may not
    # have 3 separate windows: then fill up with overlapping ones that start or end at a
    # different sentence (flagged).
    cands.sort(key=lambda c: (c["sameSpeaker"], c["score"]), reverse=True)
    chosen: list[dict] = []
    for c in cands:
        if len(chosen) < count and all(overlap(c, o) < 0.5 for o in chosen):
            chosen.append(c)
    for c in cands:
        if len(chosen) >= min(3, count):
            break
        if c not in chosen and all(abs(c["start"] - o["start"]) > 1 or abs(c["end"] - o["end"]) > 1 for o in chosen):
            chosen.append({**c, "overlapsOther": True})
    return chosen


# ── 5. render ────────────────────────────────────────────────────────────────

def noise_floor_db(x: np.ndarray, sr: int) -> float:
    frame = int(sr * 0.05)
    levels = sorted(rms_db(x[k:k + frame]) for k in range(0, len(x) - frame, frame))
    return float(np.mean(levels[: max(1, len(levels) // 10)])) if levels else -120.0


def render(c: dict, n: int, work: Path, vocals: Path, out_dir: Path, meta: dict) -> dict:
    # Mostly music-free → the original mix (no separation artifacts); else the vocals stem.
    use_source = c["musicBleedDb"] <= -40
    src = work / "source.wav" if use_source else vocals
    start = max(0.0, c["start"] - 0.06)
    dur = c["end"] + 0.12 - start
    x, sr = load_mono(src)
    floor = noise_floor_db(x[int(start * sr): int((start + dur) * sr)], sr)
    denoise = floor > -55
    fades = f"afade=t=in:st=0:d=0.03,afade=t=out:st={dur - 0.03:.3f}:d=0.03"
    chain = ["aformat=channel_layouts=mono"] + (["afftdn=nr=6:nf=-50:tn=1"] if denoise else []) + [fades]
    base = ["ffmpeg", "-hide_banner", "-nostats", "-ss", f"{start:.3f}", "-t", f"{dur:.3f}", "-i", str(src)]
    # -18 LUFS: measured gain (keeps the dynamics — linear loudnorm backs off when the
    # peaks have no headroom), then a gentle limiter at -1 dBFS for the few peaks.
    p = run(base + ["-af", ",".join(chain + ["loudnorm=print_format=json"]), "-f", "null", "-"], "loudness")
    m = json.loads(re.search(r"\{[^{}]*\"input_i\"[^{}]*\}", p.stderr).group(0))
    gain = -18.0 - float(m["input_i"])
    level = [f"volume={gain:.2f}dB", "alimiter=limit=0.891:attack=5:release=50:level=disabled"]
    wav = out_dir / f"cand-{n}.wav"
    run(base[:2] + ["-loglevel", "error", "-y"] + base[3:] + ["-af", ",".join(chain + level), "-ac", "1", "-ar", "24000",
                                                               "-c:a", "pcm_s16le", "-map_metadata", "-1", str(wav)], "render")
    c = {**c, "file": wav.name, "sourceStem": "original mix" if use_source else "demucs vocals",
         "noiseFloorDb": round(floor, 1), "denoised": denoise}
    (out_dir / f"cand-{n}.txt").write_text(
        f"{c['text']}\n\nsource: {source_label(meta)}\n"
        f"range: {fmt_t(c['start'])}–{fmt_t(c['end'])} ({c['duration']:.1f} s), "
        f"{c['sourceStem']}{', afftdn' if denoise else ''}\n"
        f"score {c['score']} · narrator similarity {c['similarity']} (min {c['similarityMin']}) · music bleed "
        f"{c['musicBleedDb']} dB · word confidence {c['wordConfidence']} · {c['pace']} words/s · max gap {c['maxGap']} s, "
        f"max pause between sentences {c['maxPause']} s{' · overlaps another candidate' if c['overlapsOther'] else ''}\n",
        encoding="utf-8")
    return c


def main() -> int:
    vl.utf8_stdio()
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--url", help="video to download (your own content)")
    src.add_argument("--file", help="local audio/video file")
    ap.add_argument("--out", default=str(DEFAULT_OUT), help="candidate folder (default voices/candidates)")
    ap.add_argument("--count", type=int, default=5, help="max candidates (3–5)")
    ap.add_argument("--min", type=float, default=10.0, dest="lo")
    ap.add_argument("--max", type=float, default=20.0, dest="hi")
    ap.add_argument("--whisper", default="large-v3-turbo", help="faster-whisper model")
    ap.add_argument("--force", action="store_true", help="redo download / separation / transcription")
    a = ap.parse_args()
    if not shutil.which("ffmpeg"):
        log("✖ ffmpeg not found on PATH")
        return 1
    out_dir = Path(a.out)
    out_dir = out_dir if out_dir.is_absolute() else (vl.HERE / out_dir)
    t0 = time.time()

    work, meta = download(a.url, a.force) if a.url else load_file(user_path(a.file), a.force)
    vocals, rest = separate(work, a.force)
    tr = transcribe(work, vocals, a.whisper, a.force)
    speech = sum(s["end"] - s["start"] for s in tr["segments"])
    log(f"   speech: {speech:.1f} s of {meta['duration']} s")
    for s in tr["segments"]:
        log(f"   {fmt_t(s['start'])}–{fmt_t(s['end'])}  {s['text']}")

    log("4/5 candidates: scoring windows")
    chosen = pick(tr, vocals, rest, a.lo, a.hi, a.count)
    if not chosen:
        log(f"✖ No {a.lo:g}–{a.hi:g} s stretch of continuous speech (gaps < {MAX_GAP} s) — nothing to cut.")
        return 2

    out_dir.mkdir(parents=True, exist_ok=True)
    index = vl.read_cand_index(out_dir)
    # Re-running a source replaces its own candidates; others stay. New ones are numbered
    # after the highest existing number (cand-4, cand-5, …).
    keep = []
    for c in index:
        if c.get("source", {}).get("id") == meta["id"]:
            for ext in (".wav", ".txt"):
                (out_dir / c["file"]).with_suffix(ext).unlink(missing_ok=True)
        else:
            keep.append(c)
    first = max((vl.cand_number(c["file"]) for c in keep), default=0) + 1
    rendered = [{**render(c, n, work, vocals, out_dir, meta), "source": meta, "language": tr["language"]}
                for n, c in enumerate(chosen, first)]
    index = sorted(keep + rendered, key=lambda c: vl.cand_number(c["file"]))
    (out_dir / "candidates.json").write_text(json.dumps({"candidates": index}, ensure_ascii=False, indent=2) + "\n",
                                             encoding="utf-8")
    log(f"5/5 rendered {len(rendered)} candidate(s) → {out_dir}  ({time.time() - t0:.1f}s total)\n")

    log(f"{'cand':<5}{'range':<20}{'dur':>6}{'score':>7}{'sim':>7}{'music':>8}  transcript")
    for c in rendered:
        n = vl.cand_number(c["file"])
        flag = ("" if c["sameSpeaker"] else "  ⚠ other voice?") + ("  (overlaps)" if c["overlapsOther"] else "")
        log(f"{n:<5}{fmt_t(c['start']) + '–' + fmt_t(c['end']):<20}{c['duration']:>5.1f}s{c['score']:>7}"
            f"{c['similarityMin']:>7}{c['musicBleedDb']:>6}dB  {c['text']}{flag}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Shared helpers for the local Chupchu voice pipeline (generate / review / finalize)."""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
STUDIO = HERE.parent
REPO = STUDIO.parent.parent
MANUALS_DIR = STUDIO.parent / "shared" / "data" / "manuals"
TAKES_DIR = STUDIO / "out" / "voice-takes"
CHOICES_FILE = TAKES_DIR / "choices.json"
CONFIG_FILE = HERE / "voice.config.json"
MODEL_ID = "chatterbox-multilingual/chatterbox-tts-0.1.7"
LANGS = ("he", "en")

# Keys of "generation" that are passed to the model (seeds / takesPerLine are not).
GEN_KEYS = ("exaggeration", "cfg_weight", "temperature", "repetition_penalty", "min_p", "top_p")


def utf8_stdio() -> None:
    for s in (sys.stdout, sys.stderr):
        try:
            s.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


# ── config ───────────────────────────────────────────────────────────────────

def load_config() -> dict:
    return json.loads(CONFIG_FILE.read_text(encoding="utf-8"))


def lang_settings(cfg: dict, lang: str) -> dict:
    """generation + top-level useNikud, with perLanguage[lang] overrides applied."""
    s = dict(cfg.get("generation", {}))
    s["useNikud"] = bool(cfg.get("useNikud", False))
    s.update(cfg.get("perLanguage", {}).get(lang, {}))
    return s


def reference_clip(cfg: dict) -> Path:
    return (HERE / cfg["referenceClip"]).resolve()


def file_hash(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def line_hash(spoken: str, ref_hash: str, settings: dict) -> str:
    """Changes whenever the spoken text, the reference clip or any generation setting changes."""
    payload = {
        "text": spoken,
        "ref": ref_hash,
        "model": MODEL_ID,
        "settings": {k: settings.get(k) for k in GEN_KEYS},
        "useNikud": settings.get("useNikud", False),
        "split": [settings.get(k) for k in ("splitSentences", "maxChunkChars", "sentencePauseMs")],
        "takesPerLine": settings.get("takesPerLine"),
        "seeds": seeds_for(settings),
    }
    return hashlib.sha256(json.dumps(payload, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]


def split_sentences(text: str, settings: dict) -> list[str]:
    """Sentence chunks for the TTS (long inputs make Chatterbox cut off early).
    Sentences end at . ! ? ; short neighbours are merged up to maxChunkChars."""
    limit = int(settings.get("maxChunkChars", 120))
    sentences = [s.strip() for s in re.split(r"(?<=[.!?…])\s+", text) if s.strip()]
    chunks: list[str] = []
    for s in sentences:
        if chunks and len(chunks[-1]) + 1 + len(s) <= limit:
            chunks[-1] += " " + s
        else:
            chunks.append(s)
    return chunks or [text]


def seeds_for(settings: dict) -> list[int]:
    n = int(settings.get("takesPerLine", 3))
    seeds = list(settings.get("seeds") or [])
    while len(seeds) < n:
        seeds.append(1000 + len(seeds) * 7919)
    return seeds[:n]


# ── manuals ──────────────────────────────────────────────────────────────────

def manual_slugs() -> list[str]:
    index = json.loads((MANUALS_DIR / "index.json").read_text(encoding="utf-8"))
    return [e["slug"] for e in index]


def manual_path(slug: str) -> Path:
    return MANUALS_DIR / f"{slug}.json"


def read_manual(slug: str) -> dict:
    return json.loads(manual_path(slug).read_text(encoding="utf-8"))


def _inline(v) -> str:
    """One-line form used by the hand-written manuals: { "a": 1 } and ["x", "y"]."""
    if isinstance(v, dict):
        return "{ " + ", ".join(f"{json.dumps(k, ensure_ascii=False)}: {_inline(x)}" for k, x in v.items()) + " }" if v else "{}"
    if isinstance(v, list):
        return "[" + ", ".join(_inline(x) for x in v) + "]"
    return json.dumps(v, ensure_ascii=False)


def _format(v, original: str, indent: int = 0) -> str:
    """2-space JSON (like JSON.stringify(v, null, 2)), except containers that were
    on one line in the original file stay on one line — keeps diffs to real changes."""
    if not isinstance(v, (dict, list)) or not v:
        return _inline(v)
    one_line = _inline(v)
    if indent and one_line in original:
        return one_line
    pad, inner = " " * indent, " " * (indent + 2)
    if isinstance(v, dict):
        items = [f"{inner}{json.dumps(k, ensure_ascii=False)}: {_format(x, original, indent + 2)}" for k, x in v.items()]
        return "{\n" + ",\n".join(items) + f"\n{pad}}}"
    items = [f"{inner}{_format(x, original, indent + 2)}" for x in v]
    return "[\n" + ",\n".join(items) + f"\n{pad}]"


def write_json(path: Path, data) -> None:
    """Write JSON keeping the file's one-line containers (see _format)."""
    original = path.read_text(encoding="utf-8") if path.exists() else ""
    path.write_text(_format(data, original) + "\n", encoding="utf-8", newline="\n")


def write_manual(slug: str, data: dict) -> None:
    write_json(manual_path(slug), data)


def display_text(step: dict, lang: str) -> str:
    return (step.get("chupchuLine") or {}).get(lang, "") or ""


def source_text(step: dict, lang: str) -> str:
    """voiceText[lang] when present, else the displayed chupchuLine."""
    vt = (step.get("voiceText") or {}).get(lang)
    return vt if vt and vt.strip() else display_text(step, lang)


# ── spoken text ──────────────────────────────────────────────────────────────

EMOJI_RE = re.compile(
    "["
    "\U0001F000-\U0001FAFF"  # emoji, pictographs, symbols
    "←-⇿"  # arrows
    "⌀-⏿"  # technical (⏳ …)
    "☀-➿"  # misc symbols + dingbats (✦ ✨ ☀ …)
    "⬀-⯿"
    "️‍"
    "]",
    flags=re.UNICODE,
)
HE_PREFIX = "[והבלמשכ]{0,2}"
_dict_cache: dict[str, list[tuple[re.Pattern, str]]] = {}


def pronunciation_rules(lang: str) -> list[tuple[re.Pattern, str]]:
    if lang in _dict_cache:
        return _dict_cache[lang]
    path = HERE / f"pronunciation.{lang}.json"
    rules: list[tuple[re.Pattern, str]] = []
    if path.exists():
        entries = json.loads(path.read_text(encoding="utf-8"))
        for word in sorted(entries, key=len, reverse=True):  # longest first: 501 before 50
            spoken = entries[word]
            if re.fullmatch(r"[\w'׳״\"-]+", word):
                prefix = HE_PREFIX if lang == "he" else ""
                pat = re.compile(rf"(?<![\w'׳])({prefix}){re.escape(word)}(?![\w'׳])")
                rules.append((pat, rf"\g<1>{spoken}"))
            else:
                rules.append((re.compile(re.escape(word)), spoken))
    _dict_cache[lang] = rules
    return rules


def apply_pronunciation(text: str, lang: str) -> str:
    for pat, repl in pronunciation_rules(lang):
        text = pat.sub(lambda m, r=repl: m.expand(r), text)
    return text


_nikud_model = None


def add_nikud(text: str) -> str:
    """Hebrew diacritics with phonikud-onnx (model from the Hugging Face cache)."""
    global _nikud_model
    if _nikud_model is None:
        from huggingface_hub import hf_hub_download
        from phonikud_onnx import Phonikud

        model_path = hf_hub_download("thewh1teagle/phonikud-onnx", "phonikud-1.0.int8.onnx")
        _nikud_model = Phonikud(model_path)
    # phonikud marks prefix boundaries with "|" (הַ|זְּמַן) — not something to read aloud.
    # The stress mark (U+05AB) is kept: it is in Chatterbox's vocabulary and fixes stress.
    return _nikud_model.add_diacritics(text).replace("|", "")


def spoken_text(step: dict, lang: str, settings: dict | None = None, nikud: bool | None = None) -> str:
    """What the TTS reads: voiceText or chupchuLine → pronunciation dict → no emoji → nikud (opt.)."""
    text = apply_pronunciation(source_text(step, lang), lang)
    text = EMOJI_RE.sub("", text)
    text = re.sub(r"\s+", " ", text).strip()
    use_nikud = nikud if nikud is not None else bool((settings or {}).get("useNikud"))
    if lang == "he" and use_nikud and text:
        text = add_nikud(text)
    return text


# ── takes on disk ────────────────────────────────────────────────────────────

def line_dir(slug: str, lang: str, step_id: str) -> Path:
    return TAKES_DIR / slug / lang / step_id


def read_meta(slug: str, lang: str, step_id: str) -> dict | None:
    p = line_dir(slug, lang, step_id) / "meta.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


def line_key(slug: str, lang: str, step_id: str) -> str:
    return f"{slug}/{lang}/{step_id}"


def read_choices() -> dict:
    return json.loads(CHOICES_FILE.read_text(encoding="utf-8")) if CHOICES_FILE.exists() else {}


def write_choices(choices: dict) -> None:
    CHOICES_FILE.parent.mkdir(parents=True, exist_ok=True)
    CHOICES_FILE.write_text(json.dumps(choices, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


# ── reference candidates (voices/candidates/candidates.json) ──────────────────

def cand_number(name: str) -> int:
    m = re.match(r"cand-(\d+)\.wav$", name)
    return int(m.group(1)) if m else 0


def read_cand_index(out_dir: Path) -> list[dict]:
    """candidates.json → list of candidates, each with its own source. Older files kept
    one top-level source for all; those are migrated. Entries whose wav is gone are dropped."""
    f = out_dir / "candidates.json"
    if not f.exists():
        return []
    data = json.loads(f.read_text(encoding="utf-8"))
    cands = data.get("candidates", [])
    if "source" in data:
        src = {**data["source"], "kind": data["source"].get("kind", "url")}
        cands = [{**c, "source": c.get("source", src), "language": c.get("language", data.get("language"))}
                 for c in cands]
    return [c for c in cands if (out_dir / c["file"]).exists()]


# ── env (.env files, same order as scripts/lib.ts) ───────────────────────────

def load_env() -> None:
    for path in (STUDIO / ".env", STUDIO.parent / "api" / ".env"):
        if not path.exists():
            continue
        for raw in path.read_text(encoding="utf-8").splitlines():
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip().removeprefix("export ").strip()
            v = v.strip().strip('"').strip("'")
            if k and k not in os.environ:
                os.environ[k] = v

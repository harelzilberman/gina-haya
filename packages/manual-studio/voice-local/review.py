"""Review page for the voice takes: listen, choose, regenerate, edit voiceText.

  pnpm --filter @gina-haya/manual-studio voice:review [-- --port 8765]

Python stdlib only (the venv is used so "regenerate" can run generate.py). The page is
review_static/ (index.html, review.js, review.css); data comes from the JSON endpoints.
Self-check: voice:test (test_review.py, runs node --check on the served JS).
Choices → out/voice-takes/choices.json; voiceText edits → the manual JSON.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse

import voicelib as vl

GEN_LOCK = threading.Lock()  # one generation at a time (one GPU)
STATIC_DIR = vl.HERE / "review_static"
STATIC_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
}

# ── Reference voice (candidates from extract_reference.py) ────────────────────
CAND_DIR = vl.HERE / "voices" / "candidates"
REF_TEST_DIR = vl.STUDIO / "out" / "voice-ref-tests"
REF_TARGET = "voices/chupchu_ref.wav"
TEST_MANUAL = "bd500"  # "test this voice" = BD 500 step 1, Hebrew, 1 take
TEST_LANG = "he"


def test_step_id() -> str:
    return vl.read_manual(TEST_MANUAL)["steps"][0]["id"]


def candidate_path(name: str) -> vl.Path | None:
    p = (CAND_DIR / name).resolve()
    return p if p.parent == CAND_DIR.resolve() and p.suffix == ".wav" and p.exists() else None


def test_root(cand: vl.Path) -> vl.Path:
    # Keyed by the clip's content, so a re-extracted candidate never reuses an old test.
    return REF_TEST_DIR / f"{cand.stem}-{vl.file_hash(cand)[:8]}"


def ref_state() -> dict:
    cfg = vl.load_config()
    current = vl.reference_clip(cfg)
    cur_hash = vl.file_hash(current) if current.exists() else None
    step = test_step_id()
    cands = []
    for c in vl.read_cand_index(CAND_DIR):
        p = candidate_path(c["file"])
        if not p:
            continue
        root = test_root(p)
        take = root / TEST_MANUAL / TEST_LANG / step / "take-1.wav"
        tmeta = json.loads((take.parent / "meta.json").read_text(encoding="utf-8")) if take.exists() else None
        cands.append({
            **{k: c.get(k) for k in ("file", "text", "start", "end", "duration", "score", "similarityMin",
                                     "musicBleedDb", "sourceStem", "overlapsOther", "language")},
            "sourceTitle": (c.get("source") or {}).get("title"),
            "sourceKind": (c.get("source") or {}).get("kind"),
            "url": f"/refaudio/candidates/{c['file']}?h={vl.file_hash(p)[:8]}",
            "test": {"url": f"/refaudio/tests/{root.name}/{TEST_MANUAL}/{TEST_LANG}/{step}/take-1.wav?h={tmeta['hash']}",
                     "seconds": tmeta["takes"][0]["seconds"]} if tmeta else None,
            "isCurrent": cur_hash is not None and vl.file_hash(p) == cur_hash,
        })
    return {
        "current": {"clip": cfg["referenceClip"], "exists": current.exists(),
                    "source": cfg.get("referenceSource"),
                    "url": f"/refaudio/current?h={cur_hash[:8]}" if cur_hash else None},
        "testLine": {"manual": TEST_MANUAL, "step": step, "lang": TEST_LANG},
        "candidates": cands,
    }


def ref_test(name: str) -> tuple[bool, str]:
    p = candidate_path(name)
    if not p:
        return False, "no such candidate"
    cmd = [sys.executable, str(vl.HERE / "generate.py"), "--manual", TEST_MANUAL, "--step", test_step_id(),
           "--lang", TEST_LANG, "--takes", "1", "--ref", str(p), "--out-root", str(test_root(p))]
    with GEN_LOCK:
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           env={**os.environ, "PYTHONIOENCODING": "utf-8", "HF_HUB_DISABLE_SYMLINKS_WARNING": "1"})
    log = (r.stdout + r.stderr)[-4000:]
    print(log)
    return r.returncode == 0, log


def ref_use(name: str) -> tuple[bool, str]:
    """Copy the candidate to voices/chupchu_ref.wav and point referenceClip at it. Every
    line hash includes the clip's content hash, so all lines regenerate on voice:gen."""
    p = candidate_path(name)
    if not p:
        return False, "no such candidate"
    c = next((x for x in vl.read_cand_index(CAND_DIR) if x["file"] == name), {})
    src = c.get("source") or {}
    where = src.get("path") if src.get("kind") == "file" else src.get("webpage_url") or src.get("id", "?")
    shutil.copyfile(p, vl.HERE / REF_TARGET)
    cfg = vl.load_config()
    new = {}
    for k, v in cfg.items():  # keep key order; referenceSource right after referenceClip
        if k == "referenceSource":
            continue
        new[k] = REF_TARGET if k == "referenceClip" else v
        if k == "referenceClip":
            new["referenceSource"] = (f"{where} {c.get('start', 0):.2f}–{c.get('end', 0):.2f} s "
                                      f"({name}, {c.get('sourceStem', '')}): {c.get('text', '')}")
    vl.write_json(vl.CONFIG_FILE, new)
    return True, f"{name} → {REF_TARGET}"


def lines() -> list[dict]:
    cfg = vl.load_config()
    choices = vl.read_choices()
    out = []
    for slug in vl.manual_slugs():
        manual = vl.read_manual(slug)
        for step in manual["steps"]:
            for lang in cfg.get("languages", vl.LANGS):
                key = vl.line_key(slug, lang, step["id"])
                meta = vl.read_meta(slug, lang, step["id"]) or {}
                d = vl.line_dir(slug, lang, step["id"])
                takes = [
                    {**t, "url": f"/audio/{slug}/{lang}/{step['id']}/{t['file']}?h={meta.get('hash', '')}"}
                    for t in meta.get("takes", [])
                    if (d / t["file"]).exists()
                ]
                choice = choices.get(key)
                # Preview of the spoken text without nikud (nikud needs the model; the
                # generated text, nikud included, is meta.spokenText).
                preview = vl.spoken_text(step, lang, nikud=False)
                out.append({
                    "key": key,
                    "manual": slug,
                    "step": step["id"],
                    "lang": lang,
                    "title": (step.get("title") or {}).get(lang, ""),
                    "displayed": vl.display_text(step, lang),
                    "voiceText": (step.get("voiceText") or {}).get(lang, ""),
                    "spokenPreview": preview,
                    "spokenGenerated": meta.get("spokenText"),
                    "hash": meta.get("hash"),
                    "takes": takes,
                    "chosen": choice.get("take") if choice and choice.get("hash") == meta.get("hash") else None,
                    "staleChoice": bool(choice and choice.get("hash") != meta.get("hash")),
                    "published": (step.get("voice") or {}).get(lang),
                })
    return out


def save_voice_text(slug: str, step_id: str, lang: str, text: str) -> None:
    manual = vl.read_manual(slug)
    step = next(s for s in manual["steps"] if s["id"] == step_id)
    vt = dict(step.get("voiceText") or {})
    if text.strip():
        vt[lang] = text.strip()
    else:
        vt.pop(lang, None)
    # Keep key order stable: voiceText right after chupchuLine.
    if vt:
        new_step = {}
        for k, v in step.items():
            if k == "voiceText":
                continue
            new_step[k] = v
            if k == "chupchuLine":
                new_step["voiceText"] = vt
        step.clear()
        step.update(new_step)
    else:
        step.pop("voiceText", None)
    vl.write_manual(slug, manual)


def regenerate(slug: str, step_id: str, lang: str) -> tuple[bool, str]:
    cmd = [sys.executable, str(vl.HERE / "generate.py"), "--manual", slug, "--step", step_id, "--lang", lang, "--force"]
    with GEN_LOCK:
        p = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           env={**os.environ, "PYTHONIOENCODING": "utf-8"})
    log = (p.stdout + p.stderr)[-4000:]
    print(log)
    return p.returncode == 0, log


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):  # quieter
        pass

    def _send(self, code: int, body: bytes, ctype: str) -> None:
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _json(self, obj, code: int = 200) -> None:
        self._send(code, json.dumps(obj, ensure_ascii=False).encode(), "application/json; charset=utf-8")

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/" or path.startswith("/static/"):
            # The page is plain files in review_static/ (never Python string literals, so
            # Python escapes cannot break the JS); data comes only from the JSON endpoints.
            name = "index.html" if path == "/" else unquote(path[len("/static/"):])
            f = (STATIC_DIR / name).resolve()
            ctype = STATIC_TYPES.get(f.suffix)
            if f.parent != STATIC_DIR.resolve() or not ctype or not f.exists():
                return self._send(404, b"not found", "text/plain")
            return self._send(200, f.read_bytes(), ctype)
        if path == "/api/lines":
            return self._json(lines())
        if path.startswith("/audio/"):
            rel = unquote(path[len("/audio/"):])
            f = (vl.TAKES_DIR / rel).resolve()
            if vl.TAKES_DIR.resolve() not in f.parents or f.suffix != ".wav" or not f.exists():
                return self._send(404, b"not found", "text/plain")
            return self._send(200, f.read_bytes(), "audio/wav")
        if path == "/api/ref":
            return self._json(ref_state())
        if path.startswith("/refaudio/"):
            rel = unquote(path[len("/refaudio/"):])
            if rel == "current":
                f = vl.reference_clip(vl.load_config())
                root = f.parent
            else:
                kind, _, rest = rel.partition("/")
                root = {"candidates": CAND_DIR, "tests": REF_TEST_DIR}.get(kind)
                f = (root / rest).resolve() if root else None
            if not f or root.resolve() not in f.parents or f.suffix != ".wav" or not f.exists():
                return self._send(404, b"not found", "text/plain")
            return self._send(200, f.read_bytes(), "audio/wav")
        self._send(404, b"not found", "text/plain")

    def do_POST(self):
        path = urlparse(self.path).path
        n = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(n) or b"{}")
        if path in ("/api/ref/test", "/api/ref/use"):
            ok, log = (ref_test if path.endswith("test") else ref_use)(str(body.get("file", "")))
            return self._json({"ok": ok, "log": log}, 200 if ok else 500)
        slug, step_id, lang = body.get("manual"), body.get("step"), body.get("lang")
        if slug not in vl.manual_slugs() or lang not in vl.LANGS:
            return self._json({"error": "bad line"}, 400)
        key = vl.line_key(slug, lang, step_id)

        if path == "/api/choose":
            meta = vl.read_meta(slug, lang, step_id)
            take = body.get("take")
            choices = vl.read_choices()
            if take is None:
                choices.pop(key, None)
            else:
                if not meta or not any(t["n"] == take for t in meta.get("takes", [])):
                    return self._json({"error": "no such take"}, 400)
                t = next(t for t in meta["takes"] if t["n"] == take)
                choices[key] = {"take": take, "seed": t["seed"], "hash": meta["hash"]}
            vl.write_choices(choices)
            return self._json({"ok": True})

        if path == "/api/voicetext":
            try:
                save_voice_text(slug, step_id, lang, body.get("text", ""))
            except StopIteration:
                return self._json({"error": "no such step"}, 400)
            return self._json({"ok": True})

        if path == "/api/regenerate":
            ok, log = regenerate(slug, step_id, lang)
            return self._json({"ok": ok, "log": log}, 200 if ok else 500)

        self._json({"error": "not found"}, 404)


def main() -> int:
    vl.utf8_stdio()
    p = argparse.ArgumentParser()
    p.add_argument("--port", type=int, default=8765)
    p.add_argument("--no-open", action="store_true")
    a = p.parse_args()
    srv = ThreadingHTTPServer(("127.0.0.1", a.port), Handler)
    url = f"http://127.0.0.1:{a.port}/"
    print(f"Voice review on {url}  (Ctrl+C to stop)")
    if not a.no_open:
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())

"""Review page for the voice takes: listen, choose, regenerate, edit voiceText.

  pnpm --filter @gina-haya/manual-studio voice:review [-- --port 8765]

Python stdlib only (the venv is used so "regenerate" can run generate.py).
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
    meta = {}
    if (CAND_DIR / "candidates.json").exists():
        meta = json.loads((CAND_DIR / "candidates.json").read_text(encoding="utf-8"))
    step = test_step_id()
    cands = []
    for c in meta.get("candidates", []):
        p = candidate_path(c["file"])
        if not p:
            continue
        root = test_root(p)
        take = root / TEST_MANUAL / TEST_LANG / step / "take-1.wav"
        tmeta = json.loads((take.parent / "meta.json").read_text(encoding="utf-8")) if take.exists() else None
        cands.append({
            **{k: c.get(k) for k in ("file", "text", "start", "end", "duration", "score", "similarityMin",
                                     "musicBleedDb", "sourceStem", "overlapsOther")},
            "url": f"/refaudio/candidates/{c['file']}?h={vl.file_hash(p)[:8]}",
            "test": {"url": f"/refaudio/tests/{root.name}/{TEST_MANUAL}/{TEST_LANG}/{step}/take-1.wav?h={tmeta['hash']}",
                     "seconds": tmeta["takes"][0]["seconds"]} if tmeta else None,
            "isCurrent": cur_hash is not None and vl.file_hash(p) == cur_hash,
        })
    return {
        "current": {"clip": cfg["referenceClip"], "exists": current.exists(),
                    "source": cfg.get("referenceSource"),
                    "url": f"/refaudio/current?h={cur_hash[:8]}" if cur_hash else None},
        "source": meta.get("source"),
        "language": meta.get("language"),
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
    meta = json.loads((CAND_DIR / "candidates.json").read_text(encoding="utf-8"))
    c = next((x for x in meta["candidates"] if x["file"] == name), {})
    src = meta.get("source") or {}
    shutil.copyfile(p, vl.HERE / REF_TARGET)
    cfg = vl.load_config()
    new = {}
    for k, v in cfg.items():  # keep key order; referenceSource right after referenceClip
        if k == "referenceSource":
            continue
        new[k] = REF_TARGET if k == "referenceClip" else v
        if k == "referenceClip":
            new["referenceSource"] = (f"{src.get('id', '?')} {c.get('start', 0):.2f}–{c.get('end', 0):.2f} s "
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
        if path == "/":
            return self._send(200, PAGE.encode(), "text/html; charset=utf-8")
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


PAGE = r"""<!doctype html>
<html lang="he" dir="rtl">
<head>
<meta charset="utf-8">
<title>Chupchu voice review</title>
<style>
  :root { color-scheme: dark; --bg:#14161a; --card:#1d2026; --line:#2c313a; --fg:#e7e9ee; --dim:#8b93a3; --acc:#7cc79a; --warn:#e5b45a; }
  * { box-sizing: border-box; }
  body { margin:0; background:var(--bg); color:var(--fg); font:15px/1.5 system-ui, "Segoe UI", Arial, sans-serif; }
  header { position:sticky; top:0; z-index:2; background:var(--bg); border-bottom:1px solid var(--line); padding:12px 20px; display:flex; gap:16px; align-items:center; flex-wrap:wrap; }
  h1 { font-size:17px; margin:0; }
  .stats { color:var(--dim); font-size:13px; }
  select, button, textarea { font:inherit; color:var(--fg); background:#262a32; border:1px solid var(--line); border-radius:6px; }
  button { padding:4px 10px; cursor:pointer; }
  button:hover { border-color:var(--dim); }
  button.on { background:var(--acc); color:#0d1a12; border-color:var(--acc); font-weight:600; }
  main { padding:16px 20px; display:grid; gap:12px; max-width:1100px; }
  .card { background:var(--card); border:1px solid var(--line); border-radius:10px; padding:14px 16px; }
  .card.done { border-inline-start:4px solid var(--acc); }
  .head { display:flex; gap:10px; align-items:baseline; color:var(--dim); font-size:13px; }
  .head b { color:var(--fg); font-size:15px; }
  .tag { padding:0 6px; border-radius:4px; background:#2c313a; font-size:12px; }
  .warn { color:var(--warn); }
  .row { margin-top:8px; }
  .lbl { color:var(--dim); font-size:12px; display:block; }
  .spoken { color:#b9c8f0; }
  .takes { display:flex; flex-wrap:wrap; gap:10px; margin-top:10px; }
  .take { display:flex; align-items:center; gap:6px; background:#23272e; border:1px solid var(--line); border-radius:8px; padding:6px 8px; }
  .take.chosen { border-color:var(--acc); }
  audio { height:32px; width:240px; }
  textarea { width:100%; min-height:52px; padding:6px 8px; resize:vertical; }
  .actions { display:flex; gap:8px; margin-top:6px; align-items:center; }
  [dir=ltr] { text-align:left; }
  .busy { opacity:.5; pointer-events:none; }
  #ref { padding:16px 20px 0; max-width:1100px; }
  #ref h2 { font-size:16px; margin:0 0 4px; }
  #ref .card.current { border-inline-start:4px solid #8fb3ff; }
  .sub { color:var(--dim); font-size:13px; margin-bottom:10px; }
  .msg { font-size:12px; color:var(--dim); }
</style>
</head>
<body>
<header>
  <h1>🎙️ Chupchu voice review</h1>
  <label>שפה <select id="fl"><option value="">הכול</option><option>he</option><option>en</option></select></label>
  <label>מדריך <select id="fm"><option value="">הכול</option></select></label>
  <label><input type="checkbox" id="fu"> רק בלי בחירה</label>
  <span class="stats" id="stats"></span>
</header>
<section id="ref"></section>
<main id="list"></main>
<script>
let data = [];
const $ = s => document.querySelector(s);
const esc = s => (s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function api(path, body) {
  const r = await fetch(path, {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)});
  return r.json();
}
async function load() {
  data = await (await fetch('/api/lines')).json();
  const ms = [...new Set(data.map(l => l.manual))];
  const fm = $('#fm'); const cur = fm.value;
  fm.innerHTML = '<option value="">הכול</option>' + ms.map(m => `<option>${esc(m)}</option>`).join('');
  fm.value = cur;
  render();
}
function render() {
  const fl = $('#fl').value, fm = $('#fm').value, fu = $('#fu').checked;
  const shown = data.filter(l => (!fl || l.lang === fl) && (!fm || l.manual === fm) && (!fu || l.chosen == null));
  const chosen = data.filter(l => l.chosen != null).length;
  $('#stats').textContent = `${chosen}/${data.length} שורות נבחרו`;
  $('#list').innerHTML = shown.map(card).join('');
}
function card(l) {
  const dir = l.lang === 'he' ? 'rtl' : 'ltr';
  const spoken = l.spokenGenerated ?? l.spokenPreview;
  const changed = l.spokenGenerated && l.spokenGenerated.replace(/[֑-ׇ]/g,'') !== l.spokenPreview;
  const takes = l.takes.length
    ? l.takes.map(t => `<div class="take ${l.chosen === t.n ? 'chosen' : ''}">
        <span>#${t.n}</span><audio controls preload="none" src="${t.url}"></audio>
        <span class="msg">${t.seconds}s · seed ${t.seed}</span>
        <button class="${l.chosen === t.n ? 'on' : ''}" onclick="choose('${l.key}', ${l.chosen === t.n ? 'null' : t.n})">${l.chosen === t.n ? '✓ נבחר' : 'בחירה'}</button>
      </div>`).join('')
    : '<span class="msg">אין טייקים עדיין — "יצירה מחדש" או voice:gen</span>';
  return `<section class="card ${l.chosen != null ? 'done' : ''}" id="c-${esc(l.key)}">
    <div class="head"><b>${esc(l.title)}</b><span class="tag">${l.manual} / ${l.step}</span><span class="tag">${l.lang}</span>
      ${l.staleChoice ? '<span class="warn">הבחירה הקודמת כבר לא תקפה (הטקסט/ההגדרות השתנו)</span>' : ''}
      ${l.published ? '<span class="tag">מפורסם</span>' : ''}</div>
    <div class="row" dir="${dir}"><span class="lbl">מוצג</span>${esc(l.displayed)}</div>
    <div class="row spoken" dir="${dir}"><span class="lbl">נאמר${changed ? ' <span class="warn">(הטקסט השתנה מאז היצירה)</span>' : ''}</span>${esc(spoken)}</div>
    <div class="takes">${takes}</div>
    <div class="row"><span class="lbl">voiceText (ריק = קוראים את השורה המוצגת)</span>
      <textarea dir="${dir}" id="t-${esc(l.key)}">${esc(l.voiceText)}</textarea>
      <div class="actions">
        <button onclick="saveText('${l.key}')">שמירת voiceText</button>
        <button onclick="regen('${l.key}')">↻ יצירה מחדש</button>
        <span class="msg" id="m-${esc(l.key)}"></span>
      </div></div>
  </section>`;
}
const byKey = k => data.find(l => l.key === k);
const msg = (k, s) => { const e = document.getElementById('m-' + k); if (e) e.textContent = s; };
async function choose(k, n) {
  const l = byKey(k); await api('/api/choose', {manual:l.manual, step:l.step, lang:l.lang, take:n}); await load();
}
async function saveText(k) {
  const l = byKey(k); const text = document.getElementById('t-' + k).value;
  await api('/api/voicetext', {manual:l.manual, step:l.step, lang:l.lang, text}); msg(k, 'נשמר ✓'); await load(); msg(k, 'נשמר ✓');
}
async function regen(k) {
  const l = byKey(k); const c = document.getElementById('c-' + k);
  const text = document.getElementById('t-' + k).value;
  if (text !== (l.voiceText ?? '')) await api('/api/voicetext', {manual:l.manual, step:l.step, lang:l.lang, text});
  c.classList.add('busy'); msg(k, 'מייצר… (טעינת המודל לוקחת זמן)');
  const r = await api('/api/regenerate', {manual:l.manual, step:l.step, lang:l.lang});
  await load();
  msg(k, r.ok ? 'נוצר ✓' : 'שגיאה — ראו את הטרמינל');
}
['#fl', '#fm', '#fu'].forEach(s => $(s).addEventListener('change', render));
// ── Reference voice ──
async function loadRef() {
  const r = await (await fetch('/api/ref')).json();
  const cur = r.current;
  const src = r.source ? `${esc(r.source.title)} (${esc(r.source.id)}, ${r.language || '?'})` : '';
  const curHtml = cur.exists
    ? `<div class="card current"><div class="head"><b>הקול הנוכחי</b><span class="tag" dir="ltr">${esc(cur.clip)}</span></div>
        <div class="row"><audio controls preload="none" src="${cur.url}"></audio></div>
        ${cur.source ? `<div class="row msg" dir="ltr">${esc(cur.source)}</div>` : ''}</div>`
    : `<div class="card"><span class="warn">אין עדיין קול ייחוס (${esc(cur.clip)}) — בחרו מועמד למטה.</span></div>`;
  const cands = r.candidates.length ? r.candidates.map(c => `
    <div class="card ${c.isCurrent ? 'current' : ''}">
      <div class="head"><b>${esc(c.file)}</b>
        <span class="tag" dir="ltr">${c.start.toFixed(1)}–${c.end.toFixed(1)} s · ${c.duration.toFixed(1)} s</span>
        <span class="tag">ציון ${c.score}</span><span class="tag" dir="ltr">sim ${c.similarityMin} · music ${c.musicBleedDb} dB</span>
        ${c.overlapsOther ? '<span class="tag">חופף מועמד אחר</span>' : ''}${c.isCurrent ? '<span class="tag">✓ בשימוש</span>' : ''}</div>
      <div class="row" dir="auto">${esc(c.text)}</div>
      <div class="takes"><div class="take"><span>מקור</span><audio controls preload="none" src="${c.url}"></audio></div>
        ${c.test ? `<div class="take"><span>בדיקה (${r.testLine.manual}/${r.testLine.step}, ${r.testLine.lang})</span><audio controls preload="none" src="${c.test.url}"></audio><span class="msg">${c.test.seconds}s</span></div>` : ''}</div>
      <div class="actions">
        <button onclick="testRef('${esc(c.file)}', this)">▶ בדיקת הקול הזה</button>
        <button onclick="useRef('${esc(c.file)}', this)" ${c.isCurrent ? 'disabled' : ''}>זה הקול של צ'ופצ'ו</button>
        <span class="msg"></span></div>
    </div>`).join('') : '<div class="card msg">אין מועמדים — הריצו voice:ref -- --url &lt;youtube&gt;</div>';
  $('#ref').innerHTML = `<h2>🎤 קול הייחוס</h2><div class="sub">${src}</div><div style="display:grid;gap:10px">${curHtml}${cands}</div>`;
}
async function testRef(file, btn) {
  const card = btn.closest('.card'); const m = card.querySelector('.actions .msg');
  card.classList.add('busy'); m.textContent = 'מייצר שלב 1 בעברית עם הקול הזה…';
  const r = await (await fetch('/api/ref/test', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({file})})).json();
  await loadRef();
  if (!r.ok) alert('שגיאה:
' + r.log.slice(-800));
}
async function useRef(file, btn) {
  if (!confirm(`להשתמש ב-${file} כקול של צ'ופצ'ו? כל השורות ייוצרו מחדש ב-voice:gen הבא.`)) return;
  const r = await (await fetch('/api/ref/use', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({file})})).json();
  await loadRef(); await load();
  if (!r.ok) alert('שגיאה: ' + r.log);
}
loadRef();
load();
</script>
</body>
</html>
"""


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

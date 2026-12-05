"""
comfy_batch.py - batch-generate the manual sounds through a running ComfyUI.

Setup (once):
  In ComfyUI, open the "audio_stable_audio_3_medium" workflow, then
  Workflow menu -> Export (API) -> save as  sound/comfy_workflow_api.json
  (leave the prompt box as it is: the script finds the prompt by its text).

Use (from packages/manual-studio/sound):
  python comfy_batch.py --inspect              # show what it found in the workflow, generates nothing
  python comfy_batch.py --only dawn-chorus     # one sound, 4 versions
  python comfy_batch.py                        # every sound not yet in source/
  python comfy_batch.py --more 4               # 4 extra versions of every sound, for variety
  python comfy_batch.py --only bees-garden --more 3
  python comfy_batch.py --pick dawn-chorus=2   # copy candidate v2 to source/dawn-chorus.mp3
  python comfy_batch.py --review               # listening page with Keep / Delete buttons

Candidates go to sound/candidates/<name>/v1.mp3 ... Standard library only.
"""

import argparse, json, random, shutil, sys, time, uuid, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "source"
CAND = HERE / "candidates"
CATEGORIES = {"Music", "Instrument", "SFX", "One-shot"}
DEFAULT_MARKER = "calm acoustic ambient garden music"


# ---------- ComfyUI API ----------
def api(server, path, data=None):
    req = urllib.request.Request(server + path,
                                 data=json.dumps(data).encode() if data is not None else None,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def queue(server, graph):
    body = api(server, "/prompt", {"prompt": graph, "client_id": str(uuid.uuid4())})
    res = json.loads(body)
    if res.get("node_errors"):
        raise RuntimeError(json.dumps(res["node_errors"], indent=1))
    return res["prompt_id"]


def wait(server, pid, timeout=1800):
    t0 = time.time()
    while time.time() - t0 < timeout:
        hist = json.loads(api(server, f"/history/{pid}"))
        if pid in hist:
            h = hist[pid]
            status = h.get("status", {})
            if status.get("status_str") == "error":
                raise RuntimeError("ComfyUI error: " + json.dumps(status.get("messages", [])[-1:]))
            files = []
            for out in h.get("outputs", {}).values():
                files += out.get("audio", [])
            if files or status.get("completed"):
                return files
        time.sleep(2)
    raise TimeoutError("ComfyUI did not finish in time")


def download(server, f, dest):
    q = urllib.parse.urlencode({"filename": f["filename"], "subfolder": f.get("subfolder", ""),
                                "type": f.get("type", "output")})
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(api(server, "/view?" + q))


# ---------- workflow patching ----------
def scan(graph, marker):
    """Find the inputs we need to change, without knowing node class names."""
    found = {"prompt": [], "seconds": [], "seed": [], "category": [], "reprompt": [],
             "prefix": [], "negative": [], "steps": [], "cfg": []}

    def add(key, nid, k):
        if (nid, k) not in found[key]:
            found[key].append((nid, k))

    def prim(v):
        """If v links to a Primitive* node, return that node's id."""
        if isinstance(v, list) and v and str(v[0]) in graph:
            src = str(v[0])
            if graph[src].get("class_type", "").startswith("Primitive"):
                return src
        return None

    # Stable Audio 3 template: values come from Primitive nodes via links
    for nid, node in graph.items():
        ct, ins = node.get("class_type", ""), node.get("inputs", {})
        if ct == "EmptyLatentAudio" and prim(ins.get("seconds")):
            add("seconds", prim(ins["seconds"]), "value")
        if ct == "ComfySwitchNode" and prim(ins.get("switch")):
            add("reprompt", prim(ins["switch"]), "value")
            for side in ("on_false", "on_true"):
                p = prim(ins.get(side))
                if p and graph[p]["class_type"] == "PrimitiveStringMultiline":
                    add("prompt", p, "value")
        if ct == "CustomCombo" and isinstance(ins.get("choice"), str):
            add("category", nid, "choice")
        if ct.startswith("TextGenerate") and isinstance(ins.get("sampling_mode.seed"), int):
            add("seed", nid, "sampling_mode.seed")

    for nid, node in graph.items():
        ins = node.get("inputs", {})
        for k, v in ins.items():
            kl = k.lower()
            if node.get("class_type") == "CustomCombo":
                continue
            if isinstance(v, str) and marker.lower() in v.lower():
                add("prompt", nid, k)
            elif kl in ("seconds", "duration") and isinstance(v, (int, float)):
                found["seconds"].append((nid, k))
            elif kl in ("seed", "noise_seed") and isinstance(v, int):
                found["seed"].append((nid, k))
            elif isinstance(v, str) and v in CATEGORIES:
                found["category"].append((nid, k))
            elif "reprompt" in kl and isinstance(v, bool):
                found["reprompt"].append((nid, k))
            elif kl == "filename_prefix":
                found["prefix"].append((nid, k))
            elif kl == "steps" and isinstance(v, int):
                found["steps"].append((nid, k))
            elif kl == "cfg" and isinstance(v, (int, float)):
                found["cfg"].append((nid, k))
            elif kl == "negative" and isinstance(v, list) and v and str(v[0]) in graph:
                src = graph[str(v[0])].get("inputs", {})
                for tk in ("text", "prompt", "tags"):
                    if isinstance(src.get(tk), str):
                        found["negative"].append((str(v[0]), tk))
    return found


def patch(graph, found, sound, seed, prefix, negative, args):
    g = json.loads(json.dumps(graph))
    def setall(key, value):
        for nid, k in found[key]:
            g[nid]["inputs"][k] = value
    setall("prompt", sound["prompt"])
    setall("seconds", sound["seconds"])
    setall("seed", seed)
    setall("prefix", prefix)
    setall("category", sound.get("category", "SFX"))
    for nid, k in found["category"]:  # keep the combo's index in step with its choice
        ins = g[nid]["inputs"]
        if "index" in ins:
            opts = [ins.get(f"option{i}") for i in range(1, 10) if f"option{i}" in ins]
            if ins[k] in opts:
                ins["index"] = opts.index(ins[k])
    if negative is not None:
        setall("negative", negative)
    if args.no_reprompt:
        setall("reprompt", False)
    if args.steps:
        setall("steps", args.steps)
    if args.cfg:
        setall("cfg", args.cfg)
    return g


# ---------- review page ----------
def write_index():
    if not CAND.exists():
        return
    (CAND / "index.html").write_text(render_index(), encoding="utf-8")


def kept_files(name):
    """All kept versions of a sound in source/: name.mp3, name-2.mp3, name-3.mp3 ..."""
    if not SOURCE.exists():
        return []
    out = []
    for f in SOURCE.iterdir():
        stem = f.stem
        if f.is_file() and (stem == name or (stem.startswith(name + "-") and stem[len(name) + 1:].isdigit())):
            out.append(f)
    return sorted(out, key=lambda f: int(f.stem[len(name) + 1:] or 1) if f.stem != name else 1)


def _kept_map(name):
    f = CAND / name / "kept.json"
    try:
        return json.loads(f.read_text(encoding="utf-8"))
    except Exception:
        return {}


def _save_kept_map(name, m):
    d = CAND / name
    if d.exists():
        (d / "kept.json").write_text(json.dumps(m, indent=1), encoding="utf-8")


def render_index():
    rows = []
    names = set()
    if CAND.exists():
        names |= {p.name for p in CAND.iterdir() if p.is_dir()}
    try:
        cfg = json.loads((HERE / "sounds.json").read_text(encoding="utf-8"))
        order = [s["name"] for s in cfg["sounds"]]
    except Exception:
        order = []
    names |= {n for n in order if kept_files(n)}
    for name in sorted(names, key=lambda n: (order.index(n) if n in order else 999, n)):
        d = CAND / name
        kmap = _kept_map(name)
        clips = sorted(d.glob("v*.*"), key=lambda c: int(c.stem[1:]) if c.stem[1:].isdigit() else 0) if d.exists() else []
        cards = []
        for c in clips:
            kept_as = kmap.get(c.stem)
            if kept_as and not (SOURCE / kept_as).exists():
                kept_as = None
            badge = f'<i>✓ kept as {kept_as}</i>' if kept_as else ""
            keep_btn = "" if kept_as else f'<button onclick="act(\'keep\',\'{name}\',\'{c.stem}\')">Keep</button>'
            cards.append(
                f'<div class="c{" k" if kept_as else ""}"><b>{c.stem}</b> {badge}'
                f'<audio controls preload="none" src="{name}/{c.name}"></audio>'
                f'<div class="b">{keep_btn}'
                f'<button class="del" onclick="act(\'delete\',\'{name}\',\'{c.stem}\')">Delete</button></div></div>')
        kept = kept_files(name)
        kept_html = "".join(
            f'<div class="c s"><b>{f.name}</b><audio controls preload="none" src="/source/{f.name}"></audio>'
            f'<div class="b"><button class="del" onclick="act(\'unkeep\',\'{name}\',\'{f.name}\')">Remove from source</button></div></div>'
            for f in kept)
        rest = (f'<button onclick="act(\'deleterest\',\'{name}\',\'\')">Delete all versions not kept</button>'
                if any(not kmap.get(c.stem) for c in clips) else "")
        rows.append(f"<h2>{name}<span>{len(kept)} kept</span> {rest}</h2>"
                    + (f"<div class='r'>{kept_html}</div>" if kept_html else "")
                    + (f"<div class='r'>{''.join(cards)}</div>" if cards else ""))
    return ("<!doctype html><meta charset='utf-8'><title>Manual sounds</title><style>"
            "body{background:#16130f;color:#eadfc8;font:15px system-ui;margin:24px}"
            "h2{font-size:17px;margin:26px 0 8px;display:flex;gap:12px;align-items:center}"
            "h2 span{color:#e0a84a;font-size:13px;font-weight:400}"
            ".r{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:10px}.c{background:#241f18;padding:10px;border-radius:8px}"
            ".c.k{outline:1px solid #e0a84a}.c.s{background:#2c3322}i{color:#e0a84a;font-size:12px}"
            ".b{display:flex;gap:6px;margin-top:6px}button{background:#3a3125;color:#eadfc8;border:0;"
            "border-radius:5px;padding:5px 9px;cursor:pointer;font-size:13px}button:hover{background:#4d4130}"
            "button.del{background:#5a2a22}#note{color:#e0a84a}</style>"
            "<h1>Manual sound candidates</h1><p>Green cards are the versions in <code>source/</code> that the manuals use. "
            "Keep as many versions of a sound as you like: they're saved as name.mp3, name-2.mp3, name-3.mp3 …</p>"
            "<p id='note'></p>" + "".join(rows) +
            "<script>"
            "if(location.protocol==='file:')document.getElementById('note').textContent="
            "'Buttons work only when opened with: python comfy_batch.py --review';"
            "const Q={delete:'Delete this version?',deleterest:'Delete every version of this sound that is not kept?',"
            "unkeep:'Remove this file from source/? (the manuals stop using it)'};"
            "async function act(a,n,v){if(Q[a]&&!confirm(n+': '+Q[a]))return;"
            "const r=await fetch('/api/'+a+'?name='+encodeURIComponent(n)+'&v='+encodeURIComponent(v),{method:'POST'});"
            "if(!r.ok){alert(await r.text());return}location.reload()}"
            "</script>")


def _safe_name(name):
    return bool(name) and not any(ch in name for ch in "/\\") and ".." not in name


def _clip(name, v):
    """Return the candidate file for name/vN, only if it really sits inside candidates/."""
    if not _safe_name(name) or not v.startswith("v") or not v[1:].isdigit():
        return None
    m = list((CAND / name).glob(v + ".*"))
    return m[0] if m and m[0].resolve().parent.parent == CAND.resolve() else None


def do_keep(name, v):
    """Add a candidate to source/ as the next free slot: name, name-2, name-3 ..."""
    src = _clip(name, v)
    if not src:
        raise ValueError(f"No candidate {name} {v}")
    kmap = _kept_map(name)
    if kmap.get(v) and (SOURCE / kmap[v]).exists():
        return SOURCE / kmap[v]
    SOURCE.mkdir(exist_ok=True)
    taken = {f.stem for f in kept_files(name)}
    n = 1
    while (name if n == 1 else f"{name}-{n}") in taken:
        n += 1
    dst = SOURCE / ((name if n == 1 else f"{name}-{n}") + src.suffix)
    shutil.copy2(src, dst)
    kmap[v] = dst.name
    _save_kept_map(name, kmap)
    return dst


def do_unkeep(name, filename):
    if not _safe_name(name) or not _safe_name(filename):
        raise ValueError("bad name")
    f = SOURCE / filename
    if f not in kept_files(name):
        raise ValueError(f"{filename} is not a version of {name}")
    f.unlink()
    kmap = {k: v for k, v in _kept_map(name).items() if v != filename}
    _save_kept_map(name, kmap)


def do_delete(name, v):
    src = _clip(name, v)
    if not src:
        raise ValueError(f"No candidate {name} {v}")
    src.unlink()
    kmap = _kept_map(name)
    if v in kmap:  # the kept copy in source/ stays; just forget the link
        del kmap[v]
        _save_kept_map(name, kmap)
    _cleanup(name)


def do_deleterest(name, _v=""):
    if not _safe_name(name):
        raise ValueError("bad name")
    kmap = _kept_map(name)
    for c in list((CAND / name).glob("v*.*")):
        if not (kmap.get(c.stem) and (SOURCE / kmap[c.stem]).exists()):
            c.unlink()
    _cleanup(name)


def _cleanup(name):
    d = CAND / name
    if d.exists() and not list(d.glob("v*.*")):
        for f in d.iterdir():
            f.unlink()
        d.rmdir()


def pick(arg):
    name, _, n = arg.partition("=")
    try:
        print(f"Kept -> {do_keep(name, 'v' + n)}")
    except ValueError as e:
        sys.exit(str(e))
    write_index()


def review(port):
    import http.server, webbrowser
    actions = {"keep": do_keep, "delete": do_delete, "deleterest": do_deleterest, "unkeep": do_unkeep}

    class H(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=str(CAND), **kw)

        def log_message(self, *a):
            pass

        def do_GET(self):
            if self.path in ("/", "/index.html"):
                body = render_index().encode()
                self.send_response(200)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            elif self.path.startswith("/source/"):
                fname = urllib.parse.unquote(self.path[8:])
                f = SOURCE / fname
                if not _safe_name(fname) or not f.is_file():
                    self.send_error(404); return
                body = f.read_bytes()
                self.send_response(200)
                self.send_header("Content-Type", "audio/mpeg" if f.suffix == ".mp3" else "audio/wav")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)
            else:
                super().do_GET()

        def do_POST(self):
            u = urllib.parse.urlparse(self.path)
            q = urllib.parse.parse_qs(u.query)
            act = actions.get(u.path.removeprefix("/api/"))
            try:
                if not act:
                    raise ValueError("unknown action")
                act(q.get("name", [""])[0], q.get("v", [""])[0])
                print(f"  {u.path[5:]} {q.get('name', [''])[0]} {q.get('v', [''])[0]}")
                self.send_response(200); self.end_headers(); self.wfile.write(b"ok")
            except Exception as e:
                self.send_response(400); self.end_headers(); self.wfile.write(str(e).encode())
            write_index()

    CAND.mkdir(exist_ok=True)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), H)
    url = f"http://127.0.0.1:{port}/"
    print(f"Review page: {url}   (Ctrl+C to stop)")
    webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


# ---------- main ----------
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--server", default="http://127.0.0.1:8188")
    ap.add_argument("--workflow", default=str(HERE / "comfy_workflow_api.json"))
    ap.add_argument("--list", default=str(HERE / "sounds.json"))
    ap.add_argument("--marker", default=DEFAULT_MARKER, help="text currently in the workflow's prompt box")
    ap.add_argument("--variants", type=int, default=4)
    ap.add_argument("--only", nargs="*", help="sound names to run")
    ap.add_argument("--force", action="store_true", help="also run sounds already kept in source/")
    ap.add_argument("--more", type=int, help="make N extra versions (new numbers), even for sounds already kept")
    ap.add_argument("--no-reprompt", action="store_true", help="send the prompt as is, skip Qwen rewriting")
    ap.add_argument("--steps", type=int)
    ap.add_argument("--cfg", type=float)
    ap.add_argument("--inspect", action="store_true")
    ap.add_argument("--pick")
    ap.add_argument("--review", action="store_true", help="open the listening page with keep/delete buttons")
    ap.add_argument("--port", type=int, default=8765)
    args = ap.parse_args()

    if args.review:
        return review(args.port)
    if args.pick:
        return pick(args.pick)

    wf = Path(args.workflow)
    if not wf.exists():
        sys.exit(f"Missing {wf}\nIn ComfyUI: Workflow menu -> Export (API), save it there.")
    graph = json.loads(wf.read_text(encoding="utf-8"))
    if "nodes" in graph and "links" in graph:
        sys.exit("That is the normal workflow file, not the API export. Use Workflow -> Export (API).")
    cfg = json.loads(Path(args.list).read_text(encoding="utf-8"))
    found = scan(graph, args.marker)

    print("Found in workflow:")
    for k, v in found.items():
        print(f"  {k:9} {v if v else '-'}")
    if not found["prompt"]:
        sys.exit(f'\nPrompt box not found. Pass --marker "<first words of the text in the prompt box>".')
    for need in ("seconds", "seed", "prefix"):
        if not found[need]:
            print(f"  ! warning: no '{need}' input found; ComfyUI defaults will be used")
    if args.inspect:
        return

    # check ComfyUI is up
    try:
        api(args.server, "/system_stats")
    except Exception as e:
        sys.exit(f"Can't reach ComfyUI at {args.server}: {e}")

    sounds = cfg["sounds"]
    if args.only:
        sounds = [s for s in sounds if s["name"] in args.only]
    more = args.more or 0
    todo = [s for s in sounds if args.force or args.only or more or not kept_files(s["name"])]
    skipped = [s["name"] for s in sounds if s not in todo]
    if skipped:
        print(f"\nSkipping (already kept in source/): {', '.join(skipped)}")
        print("  for extra versions of those: --more 4  (or --only <name> --more 4)")

    def versions(name):
        d = CAND / name
        used = {int(c.stem[1:]) for c in d.glob("v*.*") if c.stem[1:].isdigit()} if d.exists() else set()
        used |= {int(k[1:]) for k in _kept_map(name) if k[1:].isdigit()}
        if more:  # brand-new numbers after everything made so far
            top = max(used, default=0)
            return list(range(top + 1, top + 1 + more))
        return [v for v in range(1, args.variants + 1) if v not in used]

    plan = [(s, versions(s["name"])) for s in todo]
    total = sum(len(v) for _, v in plan)
    print(f"\n{len(todo)} sounds, {total} runs\n")

    for i, (s, vers) in enumerate(plan, 1):
        neg_base = cfg["negative_music"] if s.get("negative") == "music" else cfg["negative_nature"]
        neg = neg_base + (", " + s["negative_extra"] if s.get("negative_extra") else "")
        if not vers:
            print(f"[{i}/{len(plan)}] {s['name']}: all {args.variants} versions exist, skip")
        for v in vers:
            seed = random.randint(1, 2**50)
            g = patch(graph, found, s, seed, f"manual-sounds/{s['name']}_v{v}",
                      neg if found["negative"] else None, args)
            t0 = time.time()
            print(f"[{i}/{len(todo)}] {s['name']} v{v} ({s['seconds']}s, seed {seed}) ...", end="", flush=True)
            try:
                files = wait(args.server, queue(args.server, g))
                if not files:
                    print(" no audio output")
                    continue
                ext = Path(files[0]["filename"]).suffix or ".mp3"
                download(args.server, files[0], CAND / s["name"] / f"v{v}{ext}")
                print(f" done in {time.time() - t0:.0f}s")
            except Exception as e:
                print(f" FAILED: {e}")
            write_index()

    write_index()
    print("\nListen, keep and delete:  python comfy_batch.py --review")


if __name__ == "__main__":
    main()

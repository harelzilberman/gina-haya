"""Self-check for the voice review page (Python stdlib + Node).

  pnpm --filter @gina-haya/manual-studio voice:test
  (or: python voice-local/test_review.py)

Starts review.py on a free port, fetches the page, its JS/CSS and the JSON
endpoints, and runs `node --check` on the served review.js, so a JavaScript
syntax error (the page silently showing only its header) fails the test.
"""
from __future__ import annotations

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import unittest
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class ReviewPageTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.port = free_port()
        cls.base = f"http://127.0.0.1:{cls.port}"
        cls.proc = subprocess.Popen(
            [sys.executable, str(HERE / "review.py"), "--port", str(cls.port), "--no-open"],
            cwd=HERE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
            env={**os.environ, "PYTHONIOENCODING": "utf-8"},
        )
        deadline = time.time() + 20
        while time.time() < deadline:
            if cls.proc.poll() is not None:
                raise RuntimeError(f"review.py exited: {cls.proc.stderr.read().decode(errors='replace')}")
            try:
                urllib.request.urlopen(cls.base + "/", timeout=1).close()
                return
            except OSError:
                time.sleep(0.2)
        cls.proc.kill()
        raise RuntimeError("review.py did not start within 20 s")

    @classmethod
    def tearDownClass(cls) -> None:
        cls.proc.kill()
        cls.proc.wait()

    def get(self, path: str) -> tuple[bytes, str]:
        with urllib.request.urlopen(self.base + path, timeout=30) as r:
            self.assertEqual(r.status, 200, path)
            return r.read(), r.headers.get("Content-Type", "")

    def test_page_uses_static_files_only(self) -> None:
        html, ctype = self.get("/")
        self.assertIn("text/html", ctype)
        self.assertIn("charset=utf-8", ctype)
        text = html.decode("utf-8")
        self.assertIn('src="/static/review.js"', text)
        self.assertIn('href="/static/review.css"', text)
        # No inline script bodies: all JS lives in review.js.
        self.assertNotRegex(text, r"<script>\s*\S")

    def test_js_parses_with_node(self) -> None:
        node = shutil.which("node")
        if not node:
            self.skipTest("node not on PATH")
        js, ctype = self.get("/static/review.js")
        self.assertIn("javascript", ctype)
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "review.js"
            f.write_bytes(js)
            p = subprocess.run([node, "--check", str(f)], capture_output=True, text=True, encoding="utf-8",
                               errors="replace")
        self.assertEqual(p.returncode, 0, f"review.js does not parse:\n{p.stderr}")

    def test_css_served(self) -> None:
        css, ctype = self.get("/static/review.css")
        self.assertIn("text/css", ctype)
        self.assertIn(b"--bg", css)

    def test_json_endpoints(self) -> None:
        for path in ("/api/lines", "/api/ref"):
            body, ctype = self.get(path)
            self.assertEqual(ctype, "application/json; charset=utf-8", path)
            json.loads(body.decode("utf-8"))

    def test_static_cannot_escape(self) -> None:
        for path in ("/static/..%2Freview.py", "/static/..%2F..%2Fpackage.json", "/static/nope.js"):
            with self.assertRaises(urllib.error.HTTPError, msg=path) as cm:
                urllib.request.urlopen(self.base + path, timeout=5)
            self.assertEqual(cm.exception.code, 404)


if __name__ == "__main__":
    unittest.main(verbosity=2)

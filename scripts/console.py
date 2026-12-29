#!/usr/bin/env python3
"""Amanu Intelligence console: a local, read-only web GUI on 127.0.0.1.

Usage: python3 scripts/console.py [--port 4747] [--no-open] [--self-check]
"""
import argparse
import http.client
import json
import os
import sys
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlsplit

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [os.path.join(REPO, "scripts"), os.path.join(REPO, "amanu")]
import audit  # noqa: E402

# Fixed allowlist: no generic file serving, so there is nothing to traverse.
FILES = {
    "/": ("console/index.html", "text/html; charset=utf-8"),
    "/assets/avatar.svg": ("assets/avatar.svg", "image/svg+xml"),
    "/assets/banner.svg": ("assets/banner.svg", "image/svg+xml"),
}
CSP = ("default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; "
       "img-src 'self' data:; font-src data:; connect-src 'self'; frame-ancestors 'none'")


def recall_api(path, params, root):
    try:
        import recall
        if path == "/api/stats":
            return recall.stats(root=root)
        q = params.get("q", [""])[0][:200]
        try:
            k = max(1, min(int(params.get("k", ["5"])[0]), 20))
        except ValueError:
            k = 5
        return recall.query(q, k=k, root=root) if q.strip() else []
    except Exception as e:  # the index is optional: the UI shows "not available"
        return {"error": f"{type(e).__name__}: {e}"}


class Handler(BaseHTTPRequestHandler):
    def send(self, status, ctype, body):
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Content-Security-Policy", CSP)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_GET(self):
        # A foreign Host header means DNS rebinding: a web page trying to read local notes.
        if self.headers.get("Host", "").rsplit(":", 1)[0] not in ("127.0.0.1", "localhost"):
            return self.send(403, "text/plain", b"forbidden")
        url = urlsplit(self.path)
        if url.path in FILES:
            name, ctype = FILES[url.path]
            try:
                with open(os.path.join(REPO, name), "rb") as f:
                    return self.send(200, ctype, f.read())
            except OSError:
                return self.send(404, "text/plain", b"not found")
        if url.path not in ("/api/audit", "/api/recall", "/api/stats"):
            return self.send(404, "text/plain", b"not found")
        try:
            if url.path == "/api/audit":
                data = audit.collect()
            else:
                data = recall_api(url.path, parse_qs(url.query), self.server.root)
            body = json.dumps(data)
        except Exception as e:
            body = json.dumps({"error": f"{type(e).__name__}: {e}"})
        self.send(200, "application/json", body.encode())

    do_HEAD = do_GET

    def log_message(self, *args):
        pass  # queries are private; don't echo them to the terminal


def serve(port):
    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.root = os.getcwd()
    return server


def self_check():
    server = serve(0)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    def get(path, method="GET"):
        conn = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=60)
        conn.request(method, path)  # sent verbatim, so "../" reaches the server
        res = conn.getresponse()
        return res.status, res.read()

    paths = ["/", "/api/audit", "/assets/avatar.svg", "/../README.md", "/assets/../setup.sh"]
    results = [get(p) for p in paths]
    head = [get(p, "HEAD") for p in ("/", "/../README.md")]
    server.shutdown()
    server.server_close()
    codes = [status for status, _ in results]
    assert codes == [200, 200, 200, 404, 404], codes
    assert head == [(200, b""), (404, b"")], head
    assert "prompts" in json.loads(results[1][1]), results[1][1][:200]
    now = time.time() * 1000
    days = audit.by_day([{"timestamp": now}, {"timestamp": now}, {"timestamp": now - 100 * 86400000}, {}])
    assert list(days.values()) == [2], days  # today counted, older than 84 days and unstamped dropped
    print("console self-check OK — allowlist serves 200, traversal 404, /api/audit is JSON")


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--port", type=int, default=4747)
    ap.add_argument("--no-open", action="store_true", help="don't open the browser")
    ap.add_argument("--self-check", action="store_true")
    args = ap.parse_args()
    if args.self_check:
        return self_check()
    try:
        server = serve(args.port)
    except OSError as e:
        sys.exit(f"cannot listen on port {args.port}: {e.strerror}. Try --port.")
    url = f"http://127.0.0.1:{server.server_port}"
    print(f"Amanu Intelligence console: {url}  (Ctrl-C to stop)", flush=True)
    if not args.no_open:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()

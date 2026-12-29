#!/usr/bin/env python3
"""
recall.py — a local index of a project's notes, session logs and code symbols,
so an agent can ask "where is X / what did we decide about Y" without grep sweeps.

SQLite FTS5 (BM25) plus a link graph ([[wikilinks]], markdown links, note->file
mentions) in <root>/.amanu/recall.db. Refreshes itself by mtime before reading.
Optional embeddings if $AMANU_EMBED_URL points at an Ollama-compatible endpoint.

    python3 recall.py index [root]
    python3 recall.py query "<text>" ["<other wording>" ...] [-k N] [--root R] [--json] [--budget CHARS]
    python3 recall.py neighbors <path> [--root R]
    python3 recall.py stats [--root R]
    python3 recall.py --self-check
"""
from __future__ import annotations

import argparse
import json
import math
import os
import re
import sqlite3
import sys
import urllib.request
from array import array
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path

SKIP_DIRS = {".git", "node_modules", ".venv", "venv", "dist", "build", "__pycache__",
             ".next", ".amanu", "graphify-out", ".gitnexus", "vendor"}
NOTE_EXT = {".md", ".mdx", ".txt"}
CODE_EXT = set(".py .js .jsx .ts .tsx .mjs .go .rs .java .rb .php .sh .sql .swift .kt .c .h .cpp .cs".split())
# This plugin's own skills. Where skills/THIRD_PARTY_NOTICES.md exists, the rest of skills/ is the
# bundled library: hundreds of docs that would drown a search of the project's own notes.
OWN_SKILLS = set("amanu amanu-watcher audit compress console dedupe gc goal preserve recall resume "
                 "skill-chooser start".split())
MAX_BYTES = 1_000_000
CHUNK_CHARS = 2000
PHRASINGS = 4  # most wordings of one question that a query fuses

# ponytail: line regexes, not a parser — keyword-less C/Java methods are missed;
# tree-sitter (or gitnexus) if symbol recall ever matters more than zero deps.
_DEFS = [re.compile(p) for p in (
    r"^\s*(?:export\s+(?:default\s+)?)?(?:pub(?:\([^)]*\))?\s+)?"
    r"(?:(?:public|private|protected|internal|static|final|abstract|async|open|override|data|sealed)\s+)*"
    r"(?:def|class|function\*?|func|fn|interface|type|struct|enum|trait|protocol|record)\s+"
    r"(?:\([^)]*\)\s*)?([A-Za-z_$][\w$]*)",
    r"^\s*export\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)",
    r"^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:function\b|\([^)]*\)\s*=>|\w+\s*=>)",
    r"(?i)^\s*create\s+(?:or\s+replace\s+)?(?:(?:temp|temporary|unique|virtual)\s+)?"
    r"(?:table|view|function|index|trigger|procedure|type)\s+(?:if\s+not\s+exists\s+)?([\w.\"]+)",
    r"^\s*([A-Za-z_]\w*)\s*\(\)\s*\{",  # shell function
)]
_STOP = set("a an the to of on in or and by for with at as is it this that we our do does did "
            "what where how when why which about".split())


def _db_path(root) -> Path:
    return Path(root) / ".amanu" / "recall.db"


def _connect(root) -> sqlite3.Connection:
    db = _db_path(root)
    db.parent.mkdir(parents=True, exist_ok=True)
    ignore = db.parent / ".gitignore"
    if not ignore.exists():
        ignore.write_text("*\n", encoding="utf-8")  # the index never belongs in a commit
    con = sqlite3.connect(db, timeout=10)
    con.executescript("""
        CREATE VIRTUAL TABLE IF NOT EXISTS chunks USING fts5(
            path, line UNINDEXED, kind UNINDEXED, heading, body, words, tokenize='porter unicode61');
        CREATE TABLE IF NOT EXISTS files(path TEXT PRIMARY KEY, mtime INTEGER);
        CREATE TABLE IF NOT EXISTS refs(src TEXT, type TEXT, target TEXT);
        CREATE TABLE IF NOT EXISTS links(src TEXT, dst TEXT, UNIQUE(src, dst));
        CREATE TABLE IF NOT EXISTS vecs(id INTEGER PRIMARY KEY, model TEXT, vec BLOB);
    """)
    return con


def _kind(rel: str) -> str | None:
    p = Path(rel)
    ext = p.suffix.lower()
    if ext in NOTE_EXT:
        session = ext != ".txt" and {".sessions", "11-Sessions"} & set(p.parts[:-1])
        return "session" if session else "note"
    return "code" if ext in CODE_EXT else None


def _walk(root: Path) -> dict[str, int]:
    """Repo-relative path -> mtime_ns. Symlinks are skipped: they can leave the repo."""
    out = {}
    for base, dirs, names in os.walk(root):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        if base == os.path.join(root, "skills") and "THIRD_PARTY_NOTICES.md" in names:
            dirs[:] = [d for d in dirs if d in OWN_SKILLS]
        for name in names:
            full = os.path.join(base, name)
            if not os.path.islink(full) and os.path.isfile(full):
                out[Path(os.path.relpath(full, root)).as_posix()] = os.stat(full).st_mtime_ns
    for full in Path(root).glob(".amanu/digest/*.md"):  # gc's session summaries, the one part of .amanu indexed
        if full.is_file() and not full.is_symlink():
            out[full.relative_to(root).as_posix()] = full.stat().st_mtime_ns
    return out


def _note_chunks(rel: str, text: str):
    """(line, heading, body) per heading section, long sections split."""
    heading, start, buf, size, fenced = Path(rel).stem, 1, [], 0, False
    for n, line in enumerate(text.splitlines(), 1):
        if line.lstrip().startswith("```"):
            fenced = not fenced
        m = None if fenced else re.match(r"#{1,6}\s+(.*)", line)
        if buf and (m or size + len(line) > CHUNK_CHARS):
            if "".join(buf).strip():
                yield start, heading, "\n".join(buf)
            start, buf, size = n, [], 0
        if m:
            heading, start = m.group(1).strip(), n
        buf.append(line[:CHUNK_CHARS])
        size += len(line) + 1
    if "".join(buf).strip():
        yield start, heading, "\n".join(buf)


def _code_chunks(rel: str, text: str):
    lines = text.splitlines()
    doc, start, quote = [], 1, ""
    for n, raw in enumerate(lines[:30], 1):
        s = raw.strip()
        opener = s[:3] if s[:3] in ('"""', "'''") else ""
        if quote or opener or s.startswith(("#", "//", "/*", "*", "--")):
            if s.startswith("#!"):
                continue
            if not doc:
                start = n
            if quote:
                quote = "" if quote in s else quote
            elif opener and s.count(opener) == 1:
                quote = opener
            doc.append(s)
            if len(doc) == 5:
                break
        elif doc:
            break
    yield start, rel, "\n".join(doc)
    for n, line in enumerate(lines, 1):
        for rx in _DEFS:
            m = rx.match(line)
            if m:
                yield n, m.group(1), "\n".join(x[:200] for x in lines[n - 1:n + 2])
                break


def _refs(text: str):
    """Raw link targets; resolved later, so a note can point at a file added after it."""
    for m in re.finditer(r"\[\[([^\]|#\n]+)", text):
        yield "wiki", m.group(1).strip()
    for m in re.finditer(r"\]\(([^)\s#]+)", text):
        if "://" not in m.group(1):
            yield "rel", m.group(1)
    for token in set(re.findall(r"[\w./-]*\w\.\w+", text)):
        yield "path", token.removeprefix("./")


def _relink(con: sqlite3.Connection, present: dict) -> None:
    stems: dict[str, str] = {}
    for path in sorted(present):
        if _kind(path) in ("note", "session"):
            stems.setdefault(Path(path).stem.lower(), path)
    con.execute("DELETE FROM links")
    for src, type_, target in con.execute("SELECT src, type, target FROM refs").fetchall():
        if type_ == "wiki":
            dst = stems.get(target.rsplit("/", 1)[-1].removesuffix(".md").lower())
        elif type_ == "rel":
            dst = os.path.normpath(os.path.join(os.path.dirname(src), target)).replace(os.sep, "/")
        else:
            dst = target
        if dst in present and dst != src:
            con.execute("INSERT OR IGNORE INTO links VALUES (?, ?)", (src, dst))


def _embed(text: str) -> list[float] | None:
    url = os.getenv("AMANU_EMBED_URL")
    if not url:
        return None
    try:
        body = json.dumps({"model": os.getenv("AMANU_EMBED_MODEL", "nomic-embed-text"),
                           "prompt": text}).encode()
        req = urllib.request.Request(url, body, {"Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=10) as res:
            return json.load(res)["embedding"] or None
    except Exception:
        return None  # any failure means plain BM25


def rrf(*rankings, k: int = 60) -> list[tuple]:
    """Reciprocal rank fusion: [(id, score)], best first."""
    scores: dict = {}
    for ranking in rankings:
        for rank, item in enumerate(ranking, 1):
            scores[item] = scores.get(item, 0.0) + 1.0 / (k + rank)
    return sorted(scores.items(), key=lambda kv: -kv[1])


# ponytail: brute-force cosine, fine to ~50k chunks; sqlite-vec if it grows
def _nearest(con: sqlite3.Connection, q: list[float], n: int = 50) -> list[int]:
    def cos(blob):
        v = array("f", blob)
        norm = math.sqrt(sum(a * a for a in v) * sum(b * b for b in q))
        return sum(a * b for a, b in zip(v, q)) / norm if norm else 0.0

    model = os.getenv("AMANU_EMBED_MODEL", "nomic-embed-text")
    rows = con.execute("SELECT id, vec FROM vecs WHERE model = ?", (model,))
    return [i for _, i in sorted(((cos(b), i) for i, b in rows), reverse=True)[:n]]


def _embed_missing(con: sqlite3.Connection) -> None:
    if not os.getenv("AMANU_EMBED_URL"):
        return
    model = os.getenv("AMANU_EMBED_MODEL", "nomic-embed-text")
    rows = con.execute("SELECT rowid, heading, body FROM chunks WHERE rowid NOT IN "
                       "(SELECT id FROM vecs WHERE model = ?)", (model,)).fetchall()
    for rowid, heading, body in rows:
        vec = _embed(f"{heading}\n{body}")
        if vec is None:
            break  # endpoint down: don't time out once per chunk
        con.execute("INSERT OR REPLACE INTO vecs VALUES (?, ?, ?)",
                    (rowid, model, array("f", vec).tobytes()))


def index(root=".") -> dict:
    """Incrementally (re)index `root`. Returns {indexed, removed, files}."""
    root = Path(root).resolve()
    if not root.is_dir():
        raise NotADirectoryError(root)
    present = _walk(root)
    wanted = {p: m for p, m in present.items() if _kind(p)}
    with closing(_connect(root)) as con, con:
        con.execute("BEGIN IMMEDIATE")  # lock before reading, or two runs at once insert the same file
        known = dict(con.execute("SELECT path, mtime FROM files"))
        changed = [p for p, m in wanted.items() if known.get(p) != m]
        removed = [p for p in known if p not in wanted]
        # ponytail: each delete scans the FTS table; add a path->rowid table if reindex drags.
        for path in removed + [p for p in changed if p in known]:
            con.execute("DELETE FROM vecs WHERE id IN (SELECT rowid FROM chunks WHERE path = ?)", (path,))
            for table, col in (("chunks", "path"), ("files", "path"), ("refs", "src")):
                con.execute(f"DELETE FROM {table} WHERE {col} = ?", (path,))
        for path in changed:
            con.execute("INSERT INTO files VALUES (?, ?)", (path, wanted[path]))
            try:
                if (root / path).stat().st_size > MAX_BYTES:
                    continue
                text = (root / path).read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            kind = _kind(path)
            chunker = _code_chunks if kind == "code" else _note_chunks
            for line, heading, body in chunker(path, text):
                # `words` makes camelCase names findable by their parts
                words = " ".join(re.findall(r"[A-Z]?[a-z]+|[A-Z]+(?![a-z])",
                                            " ".join(re.findall(r"\w*[a-z][A-Z]\w*", f"{heading} {body}"))))
                con.execute("INSERT INTO chunks VALUES (?, ?, ?, ?, ?, ?)",
                            (path, line, kind, heading, body, words))
            if kind != "code":
                con.executemany("INSERT INTO refs VALUES (?, ?, ?)",
                                [(path, t, v) for t, v in _refs(text)])
        if changed or removed:
            _relink(con, present)
        _embed_missing(con)
    return {"indexed": len(changed), "removed": len(removed), "files": len(wanted)}


def _neighbors(con: sqlite3.Connection, path: str) -> dict:
    return {"out": [r[0] for r in con.execute("SELECT dst FROM links WHERE src = ? ORDER BY dst", (path,))],
            "in": [r[0] for r in con.execute("SELECT src FROM links WHERE dst = ? ORDER BY src", (path,))]}


def neighbors(path: str, root=".") -> dict:
    index(root)
    base = Path(root).resolve()
    rel = Path(os.path.relpath(base / path, base)).as_posix()
    with closing(_connect(root)) as con:
        return _neighbors(con, rel)


def _rank(con: sqlite3.Connection, q: str, kind: str = "") -> tuple[list[tuple], dict]:
    """One phrasing: ([(rowid, score)] best first, {rowid: snippet})."""
    words = re.findall(r"\w+", q)
    words = [w for w in words if w.lower() not in _STOP] or words
    if not words:
        return [], {}
    match = " OR ".join(f'"{w}"' for w in words)  # quoted tokens can't be FTS syntax
    rows = con.execute(
        "SELECT rowid, -bm25(chunks, 2.0, 0, 0, 4.0, 1.0, 1.0), snippet(chunks, 4, '', '', '…', 24) "
        "FROM chunks WHERE chunks MATCH ? AND ? IN ('', kind) ORDER BY 2 DESC LIMIT 50", (match, kind)).fetchall()
    ranked = [(r[0], r[1]) for r in rows]
    vec = _embed(q)
    if vec:
        near = _nearest(con, vec)
        if kind:
            same = {r[0] for r in con.execute("SELECT rowid FROM chunks WHERE kind = ?", (kind,))}
            near = [i for i in near if i in same]
        ranked = rrf([i for i, _ in ranked], near)
    return ranked, {r[0]: r[2] for r in rows}


def query(q: str | list[str], k: int = 5, root=".", kind: str = "") -> list[dict]:
    """Top k chunks. Several phrasings of one question are each ranked, then fused into one list."""
    index(root)
    phrasings = list(dict.fromkeys([q] if isinstance(q, str) else q))[:PHRASINGS]
    if k < 1:
        return []
    with closing(_connect(root)) as con:
        results = [_rank(con, p, kind) for p in phrasings]
        snippets: dict = {}
        for _, found in results:
            for rowid, snippet in found.items():
                snippets.setdefault(rowid, snippet)  # the earliest phrasing's snippet wins
        rankings = [r for r, _ in results if r]
        ranked = rankings[0] if len(rankings) == 1 else rrf(*[[i for i, _ in r] for r in rankings])
        hits = []
        for rowid, score in ranked[:k]:
            path, line, kind, heading, body = con.execute(
                "SELECT path, line, kind, heading, body FROM chunks WHERE rowid = ?", (rowid,)).fetchone()
            near = _neighbors(con, path)
            snippet = " ".join(snippets.get(rowid, body).split())
            hits.append({"path": path, "line": line, "kind": kind, "heading": heading,
                         "snippet": snippet if len(snippet) <= 160 else snippet[:159] + "…",
                         "score": round(score, 4),
                         "links": list(dict.fromkeys(near["out"] + near["in"]))[:3]})
    return hits


def titles(root=".", limit: int = 5000) -> list[list]:
    """[kind, path, line, heading] of every section and symbol, to complete a search as it is typed."""
    index(root)
    # ponytail: the newest 5,000. A bigger project needs a prefix query per keystroke.
    with closing(_connect(root)) as con:
        return [list(r) for r in con.execute(
            "SELECT kind, path, MIN(line), heading FROM chunks GROUP BY path, heading ORDER BY MAX(rowid) DESC LIMIT ?", (limit,))]


def stats(root=".") -> dict:
    db = _db_path(root)
    if not db.exists():
        index(root)
    with closing(_connect(root)) as con:
        kinds = dict(con.execute("SELECT kind, COUNT(*) FROM chunks GROUP BY kind"))
        files = con.execute("SELECT COUNT(*) FROM files").fetchone()[0]
        links = con.execute("SELECT COUNT(*) FROM links").fetchone()[0]
    st = db.stat()
    return {"files": files, "chunks": kinds, "links": links, "db_bytes": st.st_size,
            "last_indexed": datetime.fromtimestamp(st.st_mtime, timezone.utc).isoformat(timespec="seconds")}


def render(hits: list[dict], budget: int = 1200) -> str:
    """One hit per line for an LLM's context; whole hits only, never over budget."""
    out = ""
    for h in hits:
        block = f"{h['path']}:{h['line']} [{h['kind']}] {h['heading'][:80]} — {h['snippet']}"
        if h["links"]:
            block += f"\n  ↔ linked: {', '.join(h['links'])}"
        joined = f"{out}\n{block}" if out else block
        if len(joined) > budget:
            break
        out = joined
    return out


def source(hits: list[dict], root=".", files: int = 3, lines: int = 24) -> str:
    """Numbered source of the first few symbols, so the reader need not open the files."""
    out = []
    # a hit headed by its own path is a whole file, not a symbol
    for h in [h for h in hits if h["kind"] == "code" and h["heading"] != h["path"]][:files]:
        try:
            text = (Path(root) / h["path"]).read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            continue
        body = text[h["line"] - 1:h["line"] - 1 + lines]
        out.append("\n".join([f"--- {h['path']}"] + [f"{h['line'] + i}\t{l[:200]}" for i, l in enumerate(body)]))
    return "\n".join(out)


def _end(text: list[str], start: int, is_note: bool) -> int:
    """The index after the last line of the section or symbol that begins at `start`."""
    if is_note:
        level = len(text[start]) - len(text[start].lstrip("#"))
        fenced = False
        for i in range(start + 1, len(text)):
            if text[i].lstrip().startswith("```"):
                fenced = not fenced
            depth = len(text[i]) - len(text[i].lstrip("#"))
            if level and not fenced and 0 < depth <= level and text[i][depth:depth + 1] == " ":
                return i
        return len(text)
    indent = len(text[start]) - len(text[start].lstrip())
    for i in range(start + 1, len(text)):
        line = text[i].strip()
        if not line or len(text[i]) - len(text[i].lstrip()) > indent:
            continue
        if line[0] not in "})]":
            return i
        if line[-1] not in "{(:[":
            return i + 1
    return len(text)


def blocks(spots: list[str], root=".", lines: int = 150) -> list[dict]:
    """The whole section or symbol at each `path:line`, read from disk now. Only places the index knows."""
    index(root)
    out = []
    with closing(_connect(root)) as con:
        for spot in spots:
            path, _, at = spot.rpartition(":")
            row = con.execute("SELECT kind, heading FROM chunks WHERE path = ? AND line = ? ORDER BY heading = path", (path, int(at) if at.isdigit() else 0)).fetchone()
            if not row:
                continue
            try:
                text = (Path(root) / path).read_text(encoding="utf-8", errors="replace").splitlines()
            except OSError:
                continue
            start = int(at) - 1
            if start >= len(text):
                continue
            end = len(text) if row[1] == path else _end(text, start, row[0] != "code")
            body = text[start:min(end, start + lines)]
            while body and not body[-1].strip():
                body.pop()
            last = start + len(body)
            head = f"--- {path}:{start + 1}-{last}" + (f" (cut, it runs to line {end})" if end > start + lines else "")
            out.append({"spot": spot, "text": "\n".join([head] + [f"{start + 1 + i}\t{l[:400]}" for i, l in enumerate(body)])})
    return out


def _self_check() -> None:
    import tempfile
    os.environ.pop("AMANU_EMBED_URL", None)
    with tempfile.TemporaryDirectory() as d:
        root = Path(d)

        def put(rel, text):
            f = root / rel
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(text, encoding="utf-8")

        put("docs/billing.md", "# Billing\n\n## Refund policy\nRefunds close after thirty days. See [[roadmap]].\n")
        put("docs/roadmap.md", "# Roadmap\nLogin lives in `src/auth.py`. More in [billing](billing.md).\n")
        put(".sessions/2026-01-01.md", "# Session\nWe decided to rotate tokens weekly.\n")
        put("src/auth.py", '"""Auth helpers."""\nimport os\n\n\ndef verify_token(tok):\n    return bool(tok)\n')
        put("node_modules/x.md", "refund refund refund\n")
        assert index(root) == {"indexed": 4, "removed": 0, "files": 4}
        assert index(root)["indexed"] == 0, "unchanged files are not re-read"

        top = query("what is the refund policy", root=root)[0]
        assert (top["path"], top["line"], top["kind"]) == ("docs/billing.md", 3, "note"), top
        assert query("rotate tokens", root=root)[0]["kind"] == "session"
        sym = query("verify_token", root=root)[0]
        assert (sym["path"], sym["line"], sym["kind"], sym["heading"]) == ("src/auth.py", 5, "code", "verify_token"), sym

        assert source([sym], root) == "--- src/auth.py\n5\tdef verify_token(tok):\n6\t    return bool(tok)"
        assert source([top, {**sym, "path": "gone.py"}], root) == "", "notes and missing files add nothing"

        assert {h["kind"] for h in query("tokens billing", root=root)} > {"session"}
        assert {h["kind"] for h in query("tokens billing", root=root, kind="session")} == {"session"}, "one kind only"
        assert ["code", "src/auth.py", 5, "verify_token"] in titles(root) and len(titles(root, 2)) == 2

        vague, sharp = "reimbursement window length", "refund days"
        assert not query(vague, root=root) and query([vague, sharp], root=root)[0]["path"] == "docs/billing.md"
        assert query([sharp], root=root) == query(sharp, root=root), "one phrasing ranks as before"
        assert not query(["zzz qqq", "vvv www"], root=root), "all miss"
        assert query(["zz1", "zz1", "zz2", "zz3", sharp], root=root), "duplicates dropped"
        assert not query(["zz1", "zz2", "zz3", "zz4", sharp], root=root), "at most four phrasings"

        assert "src/auth.py" in neighbors("docs/roadmap.md", root)["out"], "note->code edge"
        assert neighbors("src/auth.py", root)["in"] == ["docs/roadmap.md"]
        assert neighbors("./docs/billing.md", root) == {"out": ["docs/roadmap.md"], "in": ["docs/roadmap.md"]}

        put("docs/billing.md", "# Billing\n\n## Chargebacks\nDisputes go to finance.\n")
        assert query("chargebacks disputes", root=root)[0]["path"] == "docs/billing.md"
        assert not query("thirty days", root=root), "stale text gone"
        (root / "docs/billing.md").unlink()
        assert not query("chargebacks", root=root), "deleted file gone"
        assert neighbors("docs/roadmap.md", root)["out"] == ["src/auth.py"]

        for bad in ('foo AND ( OR *', '"foo AND ( OR *', 'NEAR( ^ : -', "", "   "):
            query(bad, root=root)
        hits = query("auth roadmap tokens", root=root)
        for budget in (0, 50, 150, 1200):
            out = render(hits, budget)
            assert len(out) <= budget, (budget, len(out))
            assert all(line in render(hits, 10**6).splitlines() for line in out.splitlines()), "cut mid-line"
        assert render(hits, 1200), "something fits the default budget"
        assert stats(root)["chunks"]["code"] == 2

        put("src/two.js", "export function one(\n  a,\n) {\n  if (a) {\n    return 1\n  }\n}\n\nexport function two() {\n  return 2\n}\n")
        [one] = blocks(["src/two.js:1"], root)
        assert one["text"].startswith("--- src/two.js:1-7\n1\texport function one(") and "two" not in one["text"][20:], one
        put("docs/cap.md", "# Cap\n\n## Daily\nTwo a day.\n\n## Weekly\nTen.\n")
        assert blocks(["docs/cap.md:3"], root)[0]["text"] == "--- docs/cap.md:3-4\n3\t## Daily\n4\tTwo a day."
        assert blocks(["../secret:1", "src/two.js:999", "junk"], root) == [], "only places the index knows"
        assert "cut, it runs to line 7" in blocks(["src/two.js:1"], root, lines=3)[0]["text"]
        put(".amanu/digest/2026-01.md", "# January\nWe adopted feature flags.\n")
        digest = query("feature flags", root=root)[0]
        assert (digest["path"], digest["kind"]) == (".amanu/digest/2026-01.md", "note"), digest

    with tempfile.TemporaryDirectory() as d:
        root = Path(d).resolve()
        for rel in ("skills/recall/SKILL.md", "skills/bundled/SKILL.md", "skills/THIRD_PARTY_NOTICES.md"):
            (root / rel).parent.mkdir(parents=True, exist_ok=True)
            (root / rel).write_text("# x\n", encoding="utf-8")
        assert set(_walk(root)) == {"skills/recall/SKILL.md", "skills/THIRD_PARTY_NOTICES.md"}, "bundled library"
        (root / "skills/THIRD_PARTY_NOTICES.md").unlink()
        assert "skills/bundled/SKILL.md" in _walk(root), "a project's own skills/ stays indexed"

    with tempfile.TemporaryDirectory() as d:
        for i in range(200):
            (Path(d) / f"n{i}.md").write_text(f"# note {i}\n", encoding="utf-8")
        _connect(Path(d).resolve()).close()
        with ThreadPoolExecutor(6) as pool:
            done = list(pool.map(lambda _: index(d), range(6)))  # raises if two runs insert the same file
        assert sum(r["indexed"] for r in done) == 200, "runs at the same time index each file once"

    assert [i for i, _ in rrf(["a", "b", "c"], ["b", "c", "d"])] == ["b", "c", "a", "d"]
    print("recall self-check OK — ranking, symbol lines, link graph, edit/delete reindex, "
          "hostile query, budget cap, rank fusion, phrasings")


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if "--self-check" in argv:
        _self_check()
        return 0
    ap = argparse.ArgumentParser(prog="recall.py", description="Query a project's notes, sessions and symbols.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("index").add_argument("root", nargs="?", default=".")
    qp = sub.add_parser("query")
    qp.add_argument("text", nargs="+", help=f"one question, up to {PHRASINGS} wordings of it")
    qp.add_argument("-k", type=int, default=5)
    qp.add_argument("--kind", choices=("code", "note", "session"), default="", help="search one kind only")
    qp.add_argument("--json", action="store_true")
    qp.add_argument("--budget", type=int, default=1200)
    qp.add_argument("--source", action="store_true", help="add the source of the top symbols")
    nb = sub.add_parser("neighbors")
    nb.add_argument("path")
    bp = sub.add_parser("blocks")
    bp.add_argument("spots", nargs="+", help="path:line, as query prints it")
    for p in (qp, nb, bp, sub.add_parser("stats"), sub.add_parser("titles")):
        p.add_argument("--root", default=".")
    args = ap.parse_args(argv)

    if args.cmd == "query":
        hits = query(args.text, args.k, args.root, args.kind)
        if args.json:
            print(json.dumps(hits, ensure_ascii=False))
        else:
            print(render(hits, args.budget) or ("no hits" if not hits else "hits exceed --budget; raise it"))
            if args.source:
                print(source(hits, args.root))
        return 0
    fn = {"index": lambda: index(args.root), "stats": lambda: stats(args.root), "titles": lambda: titles(args.root),
          "blocks": lambda: blocks(args.spots, args.root),
          "neighbors": lambda: neighbors(args.path, args.root)}[args.cmd]
    print(json.dumps(fn(), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

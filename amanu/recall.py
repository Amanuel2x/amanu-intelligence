#!/usr/bin/env python3
"""
recall.py — a local index of a project's notes, session logs and code symbols,
so an agent can ask "where is X / what did we decide about Y" without grep sweeps.

SQLite FTS5 (BM25) plus a link graph ([[wikilinks]], markdown links, note->file
mentions) in <root>/.amanu/recall.db. Refreshes itself by mtime before reading.
Optional embeddings if $AMANU_EMBED_URL points at an Ollama-compatible endpoint.

    python3 recall.py index [root]
    python3 recall.py query "<text>" ["<other wording>" ...] [-k N] [--root R] [--json] [--budget CHARS]
    python3 recall.py exact [-i] [-w] [-F] [-l] [-C N] [--glob G] [--path P] [--root R] -- '<regex>'
    python3 recall.py shell [--cwd DIR] [--root R] -- '<grep or rg command>'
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
import shlex
import signal
import sqlite3
import subprocess
import sys
import time
import urllib.request
from array import array
from concurrent.futures import ThreadPoolExecutor
from bisect import bisect_right
from contextlib import closing
from datetime import datetime, timezone
from fnmatch import fnmatch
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
SECONDS = 8  # one run indexes for this long, saves, and the next run goes on from there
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
    con = sqlite3.connect(db, timeout=12)
    try:
        con.execute("PRAGMA journal_mode=WAL")  # a search can read while another run is indexing
    except sqlite3.OperationalError:
        pass  # another run holds the file. It stays as it is.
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


def _second_checkout(repo: Path, root: Path) -> bool:
    """True for a linked git worktree whose main checkout is in `root` too. Its files would be found twice."""
    try:
        link = (repo / ".git").read_text(encoding="utf-8").strip().removeprefix("gitdir:").strip()
    except (OSError, UnicodeDecodeError):  # a real repo has a .git folder
        return False
    main, sep, _ = os.path.join(repo, link).partition("/.git/worktrees/")  # a submodule says /.git/modules/
    main = Path(main).resolve()
    return bool(sep) and main.is_dir() and root.resolve() in (main, *main.parents)


def _memory(root: Path) -> list[Path]:
    """The notes Claude Code saved about this folder, or about a folder around it below home."""
    home = Path.home().resolve()
    base = Path(os.path.expanduser(os.environ.get("CLAUDE_CONFIG_DIR") or "~/.claude")) / "projects"
    out: list[Path] = []
    for d in (root, *root.parents):
        if d != root and home not in d.parents:  # notes kept at home are about other projects
            break
        out += sorted((base / re.sub(r"[^A-Za-z0-9]", "-", str(d)) / "memory").glob("*.md"))
    return out


def _git_files(root: Path, depth: int = 0, top: Path | None = None) -> list[str] | None:
    """What git tracks or would track, nested repos included but not second checkouts of one. None when root is no repo and holds none."""
    top = top or root
    ran = subprocess.run(["git", "-C", str(root), "ls-files", "-coz", "--exclude-standard"], capture_output=True)
    is_repo = ran.returncode == 0
    out = [f for f in ran.stdout.decode("utf-8", "replace").split("\0") if f] if is_repo else []
    # git names a nested repo at most once, as a folder, and not at all when the outer repo ignores it
    inner = {f.rstrip("/") for f in out if f.endswith("/") or (root / f / ".git").exists()}
    if depth < 2:
        inner |= {p.parent.relative_to(root).as_posix() for pat in ("*/.git", "*/*/.git") for p in root.glob(pat)
                  if not any(part.startswith(".") or part in SKIP_DIRS for part in p.parent.relative_to(root).parts)}
        out = [f for f in out if f.rstrip("/") not in inner]
        for d in sorted(inner):
            if (root / d / ".git").exists() and not (root / d).is_symlink() and not _second_checkout(root / d, top):
                out += [f"{d}/{f}" for f in _git_files(root / d, depth + 1, top) or []]
    return sorted(set(out)) if is_repo else None


def _walk(root: Path) -> dict[str, int]:
    """Repo-relative path -> mtime_ns, without what git ignores. Symlinks are skipped: they can leave the repo."""
    listed = _git_files(root)
    names = []
    own = (root / "skills/THIRD_PARTY_NOTICES.md").is_file()
    # session logs are often ignored by git and are still this project's memory
    for base, dirs, files in os.walk(root) if listed is None else [x for d in (".sessions",) for x in os.walk(root / d)]:
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        names += [Path(os.path.relpath(os.path.join(base, f), root)).as_posix() for f in files]
    out = {}
    for rel in names + (listed or []):
        parts = rel.split("/")
        if SKIP_DIRS & set(parts[:-1]) or (own and parts[0] == "skills" and len(parts) > 2 and parts[1] not in OWN_SKILLS):
            continue
        full = os.path.join(root, rel)
        if not os.path.islink(full) and os.path.isfile(full):
            out[rel] = os.stat(full).st_mtime_ns
    for full in Path(root).glob(".amanu/digest/*.md"):  # gc's session summaries, the one part of .amanu indexed
        if full.is_file() and not full.is_symlink():
            out[full.relative_to(root).as_posix()] = full.stat().st_mtime_ns
    for full in _memory(Path(root).resolve()):  # outside the project, so kept under its full path
        if full.is_file() and not full.is_symlink():
            out[full.as_posix()] = full.stat().st_mtime_ns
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
    began, left = time.monotonic(), 0
    present = _walk(root)
    wanted = {p: m for p, m in present.items() if _kind(p)}
    with closing(_connect(root)) as con, con:
        try:
            con.execute("BEGIN IMMEDIATE")  # lock before reading, or two runs at once insert the same file
        except sqlite3.OperationalError:  # another run is still indexing. Search what it has saved.
            have = con.execute("SELECT COUNT(*) FROM files").fetchone()[0]
            return {"indexed": 0, "removed": 0, "files": len(wanted), "left": max(1, len(wanted) - have)}
        known = dict(con.execute("SELECT path, mtime FROM files"))
        changed = [p for p, m in wanted.items() if known.get(p) != m]
        removed = [p for p in known if p not in wanted]
        if len(removed) + sum(p in known for p in changed) > 200:  # each delete scans the whole table, so start over
            for table in ("vecs", "chunks", "files", "refs"):
                con.execute(f"DELETE FROM {table}")
            known, changed = {}, list(wanted)
            removed = []
        # ponytail: each delete scans the FTS table; add a path->rowid table if reindex drags.
        for path in removed + [p for p in changed if p in known]:
            con.execute("DELETE FROM vecs WHERE id IN (SELECT rowid FROM chunks WHERE path = ?)", (path,))
            for table, col in (("chunks", "path"), ("files", "path"), ("refs", "src")):
                con.execute(f"DELETE FROM {table} WHERE {col} = ?", (path,))
        for done, path in enumerate(changed):
            if time.monotonic() - began > SECONDS:
                left = len(changed) - done
                break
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
    return {"indexed": len(changed) - left, "removed": len(removed), "files": len(wanted), "left": left}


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


def query(q: str | list[str], k: int = 5, root=".", kind: str = "", fresh: bool = True) -> list[dict]:
    """Top k chunks. Several phrasings of one question are each ranked, then fused into one list."""
    if fresh:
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


IS_TEST = re.compile(r"(?:^|/)(?:tests?|__tests__|spec)/|(?:^|/)(?:test_|conftest)|[._-](?:test|spec)\.\w+$|_test\.\w+$|Tests?\.\w+$", re.I)


def _tests_for(path: str, name: str, root: Path, files: list[str]) -> str:
    """The test file named after `path`, with the lines that mention `name`."""
    def bare(f):
        return re.sub(r"[^a-z0-9]|tests?|spec", "", Path(f).name.rsplit(".", 1)[0].lower())
    stem, folder = bare(path), re.sub(r"[^a-z0-9]", "", Path(path).parent.name.lower())
    want = {folder} if stem in ("init", "index", "main", "mod", "") else {stem, folder + stem}
    found = sorted((f for f in files if f != path and IS_TEST.search(f) and _kind(f) == "code" and bare(f) in want), key=len)
    if not found:
        return ""
    try:
        text = (root / found[0]).read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return ""
    at = [str(i) for i, l in enumerate(text, 1) if re.search(rf"(?<!\w){re.escape(name)}(?!\w)", l)][:4]
    return f"tests: {found[0]}" + (f", {name} at line {', '.join(at)}" if at else "")


def _uses(path: str, line: int, name: str, root: Path, most: int = 6) -> str:
    """Where else `name` is defined and who uses it, tests left out. A fix often has to reach these too."""
    if not re.fullmatch(r"\w{4,}", name) or name.startswith("__"):
        return ""
    ran = subprocess.run(["git", "-C", str(root), "grep", "-nIwF", "--untracked", "-e", name], capture_output=True)
    if ran.returncode != 0 or len(ran.stdout) > 400_000:  # no repo, no match, or a word used everywhere
        return ""
    defs, uses = [], []
    for row in ran.stdout.decode("utf-8", "replace").splitlines():
        f, _, rest = row.partition(":")
        n, _, text = rest.partition(":")
        if _kind(f) != "code" or IS_TEST.search(f) or not n.isdigit() or (f == path and int(n) == line):
            continue
        s = text.strip()
        if any((m := rx.match(text)) and m[1] == name for rx in _DEFS):
            defs.append((f, int(n)))
        elif not s.startswith(("#", "//", "*", "import ", "from ", '"', "'")) and s.strip("\"', ") != name:
            uses.append((f, int(n)))
    near = lambda x: (x[0] != path, -len(os.path.commonprefix([x[0], path])), x)
    out = []
    for label, spots in ((f"{name} is also defined at", defs), (f"{name} is used at", uses)):
        if spots:
            spots.sort(key=near)
            rest = f" and {len(spots) - most} more" if len(spots) > most else ""
            by: dict[str, list[str]] = {}
            for f, n in spots[:most]:
                by.setdefault(f, []).append(str(n))
            out.append(f"{label} " + "; ".join(f"{f}:{','.join(n)}" for f, n in by.items()) + rest)
    return "\n".join(out)


def source(hits: list[dict], root=".", files: int = 3, lines: int = 90, budget: int = 180) -> str:
    """Numbered source of the first few symbols, whole when they fit, so the reader need not open the files."""
    out, root = [], Path(root)
    # a hit headed by its own path is a whole file, not a symbol. Tests come after the code they test.
    code = sorted((h for h in hits if h["kind"] == "code" and h["heading"] != h["path"]), key=lambda h: bool(IS_TEST.search(h["path"])))[:files]
    known = None
    for h in code:
        try:
            text = (root / h["path"]).read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            continue
        start = h["line"] - 1
        if start >= len(text):
            continue
        end = _end(text, start, False)
        # the first gets the most room. The others come whole when they fit, and as a look when they do not.
        room = min(budget, lines if not out else 60)
        body = text[start:end if end - start <= room else start + (room if not out else min(room, 24))]
        while body and not body[-1].strip():
            body.pop()
        budget -= len(body)
        if not body:
            continue
        cut = f" (cut, it runs to line {end})" if end > start + len(body) and any(l.strip() for l in text[start + len(body):end]) else ""
        out.append("\n".join([f"--- {h['path']}{cut}"] + [f"{h['line'] + i}\t{l[:200]}" for i, l in enumerate(body)]))
        if len(out) == 1 and not IS_TEST.search(h["path"]):
            if known is None:
                with closing(_connect(root)) as con:
                    known = [r[0] for r in con.execute("SELECT path FROM files")]
            found = _tests_for(h["path"], h["heading"], root, known)
            uses = "" if os.environ.get("AMANU_NO_USES") else _uses(h["path"], h["line"], h["heading"], root)
            out[0] += "".join("\n" + x for x in (found, uses) if x)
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


class AsWritten(Exception):
    """A search this cannot answer in full. The caller runs the original."""


TYPES = {"js": "js jsx mjs cjs", "ts": "ts tsx mts cts", "py": "py pyi", "python": "py pyi", "rust": "rs", "md": "md mdx",
         "markdown": "md mdx", "c": "c h", "cpp": "cpp cc hpp h", "sh": "sh bash zsh", "yaml": "yml yaml", "ruby": "rb"}
SHOWN, PER_FILE, WIDTH = 24, 5, 120  # matches printed with their text; the rest are listed by line number
POSIX = {"[:space:]": r"\s", "[:digit:]": r"\d", "[:alnum:]": "a-zA-Z0-9", "[:alpha:]": "a-zA-Z",
         "[:upper:]": "A-Z", "[:lower:]": "a-z", r"\<": r"\b", r"\>": r"\b"}


def _braces(glob: str) -> list[str]:
    m = re.search(r"\{([^{}]*)\}", glob)
    return [g for part in m[1].split(",") for g in _braces(glob[:m.start()] + part + glob[m.end():])] if m else [glob]


def _files(root: Path) -> list[str]:
    """Every file grep would be asked about: what git tracks or would track, else the walk."""
    found = _git_files(root)
    found = [f for f in _walk(root) if not os.path.isabs(f)] if found is None else found
    return sorted({f for f in found if f and not Path(f).name.startswith(".env")})


def _clip(line: str, rx: re.Pattern) -> str:
    """The line, or the part of a long one that holds the match."""
    if len(line) <= WIDTH:
        return line
    m = rx.search(line)
    at = max(0, m.start() - 40) if m and m.end() > WIDTH else 0
    return ("…" if at else "") + line[at:at + WIDTH] + ("…" if at + WIDTH < len(line) else "")


def exact(pattern: str, root=".", paths=(), globs=(), ignore=False, word=False, fixed=False, around=0, only_files=False) -> str:
    """Every line that matches, grouped by file. Nothing is dropped: matches past the cap keep their line numbers."""
    root = Path(root).resolve()
    if not fixed:
        for a, b in POSIX.items():
            pattern = pattern.replace(a, b)
    try:
        body = re.escape(pattern) if fixed else pattern
        # flags such as (?i) are only allowed at the start of the whole expression
        lead = re.match(r"\(\?[aimsx]+\)", body)
        head, body = (lead[0], body[lead.end():]) if lead and not fixed else ("", body)
        rx = re.compile(head + (rf"(?<!\w)(?:{body})(?!\w)" if word else body), re.I if ignore else 0)
    except (re.error, OverflowError) as err:
        raise AsWritten(f"not a pattern this can read: {err}") from err
    files = _files(root)
    wanted: set[str] = set()
    for raw in paths:
        for p in _braces(raw):
            spots = [x.resolve() for x in root.glob(p)] if re.search(r"[*?\[]", p) and not p.startswith("/") else [(root / os.path.expanduser(p)).resolve()]
            for spot in spots:
                if spot != root and root not in spot.parents:
                    raise AsWritten("outside this project")
                rel = spot.relative_to(root).as_posix()
                hits = set(files) if rel == "." else {f for f in files if f == rel or f.startswith(rel + "/")}
                if not hits:
                    raise AsWritten(f"{rel} is ignored by git, is a second checkout or does not exist")
                wanted |= hits
            if not spots:
                raise AsWritten(f"{p} matches no file")
    keep = [g for raw in globs if not raw.startswith("!") for g in _braces(raw)]
    drop = [g for raw in globs if raw.startswith("!") for g in _braces(raw[1:])]

    def fits(f: str, g: str) -> bool:
        g = g.strip("/")
        return fnmatch(f, g) or fnmatch(f, g.replace("**/", "")) or any(fnmatch(part, g) for part in (Path(f).parts if "/" not in g else ())) or f.startswith(g.removesuffix("/**") + "/")
    found, skipped = [], []
    for f in files:
        if (paths and f not in wanted) or (keep and not any(fits(f, g) for g in keep)) or any(fits(f, g) for g in drop):
            continue
        full = root / f
        try:
            if full.is_symlink() or not full.is_file():
                continue
            data = full.read_bytes()
        except OSError:
            skipped.append(f)
            continue
        if b"\0" in data[:8000]:
            continue
        lines = data.decode("utf-8", "replace").split("\n")
        at = [n for n, line in enumerate(lines, 1) if rx.search(line.rstrip("\r")) and (line or n < len(lines))]
        if at:
            found.append((_kind(f) != "code", f, at, lines))
    total = sum(len(x[2]) for x in found)
    note = f"\nCould not read {', '.join(skipped)}." if skipped else ""
    if not total:
        return "No matches in the project's files. Files git ignores are not searched." + note
    found.sort(key=lambda x: x[:2])
    count = lambda n, thing: f"{n} {thing}" + ("" if n == 1 else "es" if thing.endswith("ch") else "s")
    out = [f"{count(total, 'match')} in {count(len(found), 'file')}"]
    if only_files:
        return "\n".join(out + [f"{f} ({len(at)})" for _, f, at, _ in found]) + note
    room = SHOWN
    for _, f, at, lines in found:
        show = at[:min(PER_FILE if len(found) > 1 else SHOWN, room)]
        room -= len(show)
        out.append(f)
        names = sorted((n, name) for n, name, _ in _code_chunks(f, "\n".join(lines))) if show and _kind(f) == "code" else []
        starts, last = [n for n, _ in names], ""
        printed = 0
        for n in show:
            name = names[i][1] if (i := bisect_right(starts, n) - 1) >= 0 else ""
            label = f" [{name}]" if name not in ("", f, last) and name not in lines[n - 1] else ""
            last = name
            for m in range(max(1, n - around, printed + 1), min(len(lines), n + around) + 1):
                m_hit = m in at
                out.append(f"{m}{label if m == n else ''}{':' if m_hit else '-'} {_clip(lines[m - 1].rstrip() if around else lines[m - 1].strip(), rx)}")
                printed = m
        if rest := at[len(show):]:
            out.append(f"{'also ' if show else ''}line{'s' if len(rest) > 1 else ''} " + ", ".join(map(str, rest)))
    return "\n".join(out) + note


def _bre(p: str) -> str:
    """grep's basic pattern as an extended one: there \\| \\( \\+ are the operators and | ( + are plain."""
    parts = re.split(r"(\[\^?\]?(?:\[:\w+:\]|[^\]])*\])", p)  # leave [...] alone
    return "".join(x if i % 2 else re.sub(r"\\([|(){}+?])|([|(){}+?])", lambda m: m[1] or "\\" + m[2], x) for i, x in enumerate(parts))


def shell(command: str, root=".", cwd=".") -> str:
    """Answers a command that is one grep, rg or git grep of this project. Anything else raises AsWritten."""
    text = command.strip()
    text = re.sub(r"\s*\|\|\s*true$", "", text)
    text = re.sub(r"(\s*\|\s*(?:head(?:\s+-(?:n\s*)?\d+)?|sort(?:\s+-u)?|cat))+$", "", text)
    text = re.sub(r"\s*2>\s*(?:/dev/null|&1)", "", text)
    bare = re.sub(r"'[^']*'", "''", text)
    if re.search(r"[$`][\w({]|\\\$", bare):
        raise AsWritten("it expands a variable")
    try:
        lex = shlex.shlex(text, posix=True, punctuation_chars=True)
        lex.whitespace_split, lex.commenters = True, ""
        words = list(lex)
    except ValueError as err:
        raise AsWritten(str(err)) from err
    here = Path(cwd)
    if len(words) > 3 and words[0] == "cd" and words[2] in ("&&", ";"):
        here, words = here / os.path.expanduser(words[1]), words[3:]
    # an operator left over means more than one command
    if any(w and set(w) <= set("();<>|&") and w not in ("",) for w in words) and re.search(r"[();<>|&]", re.sub(r'"(?:\\.|[^"\\])*"', "", bare)):
        raise AsWritten("it does more than search")
    tool = words.pop(0) if words else ""
    if tool == "git" and words[:1] == ["grep"]:
        tool = words.pop(0)
        is_git = True
    else:
        is_git = False
    if tool not in ("grep", "rg"):
        raise AsWritten("not a search")
    opts = {"ignore": False, "word": False, "fixed": False, "only_files": False, "around": 0}
    globs, plain, given, mode, recursive = [], [], None, "E" if tool == "rg" else "G", tool == "rg" or is_git
    while words:
        w = words.pop(0)
        if w == "--":
            plain += words
            break
        if not w.startswith("-") or w == "-":
            plain.append(w)
            continue
        if w.startswith("--"):
            name, has, value = w[2:].partition("=")
            takes = {"include": "", "exclude": "!", "exclude-dir": "!", "glob": ""}
            if name in takes:
                globs.append(takes[name] + (value if has else words.pop(0) if words else ""))
            elif name in ("ignore-case", "recursive", "word-regexp", "fixed-strings", "extended-regexp", "perl-regexp", "files-with-matches"):
                words.insert(0, "-" + {"ignore-case": "i", "recursive": "r", "word-regexp": "w", "fixed-strings": "F", "extended-regexp": "E", "perl-regexp": "P", "files-with-matches": "l"}[name])
            elif name not in ("line-number", "no-heading", "heading", "color", "colour", "hidden", "with-filename", "no-filename", "no-messages"):
                raise AsWritten(f"--{name}")
            continue
        flags = w[1:]
        while flags:
            c, flags = flags[0], flags[1:]
            if c in "ABCmegt":
                value, flags = flags or (words.pop(0) if words else ""), ""
                if c in "ABC":
                    if not value.isdigit():
                        raise AsWritten(w)
                    opts["around"] = max(opts["around"], int(value))
                elif c == "e":
                    if given is not None:
                        raise AsWritten("more than one pattern")
                    given = value
                elif c == "g":
                    globs.append(value)
                elif c == "t":
                    globs += [f"*.{x}" for x in TYPES.get(value, value).split()]
            elif c in "rR":
                recursive = True
            elif c == "i":
                opts["ignore"] = True
            elif c == "S" and tool == "rg":
                opts["ignore"] = None
            elif c == "w":
                opts["word"] = True
            elif c == "l":
                opts["only_files"] = True
            elif c in "EFPG":
                mode = c
            elif c not in "nHhIs":
                raise AsWritten(f"-{c}")
    pattern = given if given is not None else plain.pop(0) if plain else ""
    if not pattern or (not plain and not recursive):
        raise AsWritten("nothing to search")
    if opts["ignore"] is None:
        opts["ignore"] = pattern == pattern.lower()
    base = Path(root).resolve()
    paths = []
    for p in plain or ["."]:
        full = here / os.path.expanduser(p)
        full = Path(os.path.normpath(full if full.is_absolute() else base / full))
        full = full.parent.resolve() / full.name if full.name else full
        if full != base and base not in full.parents:
            raise AsWritten("outside this project")
        paths.append(full.relative_to(base).as_posix())
    opts["fixed"] = mode == "F"
    return exact(_bre(pattern) if mode == "G" else pattern, root, [p for p in paths if p != "."] if "." not in paths else [], globs, **opts)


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
        assert index(root) == {"indexed": 4, "removed": 0, "files": 4, "left": 0}
        assert index(root)["indexed"] == 0, "unchanged files are not re-read"

        top = query("what is the refund policy", root=root)[0]
        assert (top["path"], top["line"], top["kind"]) == ("docs/billing.md", 3, "note"), top
        assert query("rotate tokens", root=root)[0]["kind"] == "session"
        sym = query("verify_token", root=root)[0]
        assert (sym["path"], sym["line"], sym["kind"], sym["heading"]) == ("src/auth.py", 5, "code", "verify_token"), sym

        assert source([sym], root) == "--- src/auth.py\n5\tdef verify_token(tok):\n6\t    return bool(tok)"
        assert source([top, {**sym, "path": "gone.py"}], root) == "", "notes and missing files add nothing"
        assert _tests_for("Lib/http/cookies.py", "x", root, ["Lib/test/test_http_cookies.py"]) == "", "a file that is gone is not named"
        put("tests/test_auth.py", "from auth import verify_token\n\n\ndef test_ok():\n    assert verify_token(1)\n")
        index(root)
        assert source([sym], root).endswith("tests: tests/test_auth.py, verify_token at line 1, 5"), source([sym], root)
        put("src/long.py", "def long_one():\n" + "    x = 1\n" * 120 + "\n\ndef after():\n    pass\n")
        got = source([{**sym, "path": "src/long.py", "line": 1}], root)
        assert "(cut, it runs to line 123)" in got and "after" not in got, got[:80]
        for rel in ("tests/test_auth.py", "src/long.py"):
            (root / rel).unlink()
        index(root)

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

    with tempfile.TemporaryDirectory() as d:
        root = Path(d).resolve()
        (root / "src").mkdir()
        (root / "src/a.py").write_text("def cap(x):\n    return x | 1\n" + "cap(2)\n" * 60, encoding="utf-8")
        (root / "b.md").write_text("the cap (daily)\n", encoding="utf-8")
        (root / ".env").write_text("cap=secret\n", encoding="utf-8")
        got = exact(r"\bcap\b", root)
        assert got.startswith("62 matches in 2 files") and ".env" not in got and "2 [cap]" not in got
        listed = set(map(int, re.findall(r"\d+", got.split("also lines")[1].split("\n")[0])))
        assert listed == set(range(7, 63)), "a match past the cap keeps its line number"
        assert "b.md" not in exact("cap", root, globs=["*.{py,ts}"]) and "a.py" not in exact("cap", root, globs=["!src"])
        assert "1 match in" in shell(r'grep -rn "x | 1" .', root, root), "a plain | in a basic pattern"
        assert "2 matches in 2" in shell(r"grep -rn 'def cap\|daily' . | head -5", root, root)
        assert "1 match in" in shell("cd src && grep -nE 'def (cap|x)' a.py 2>/dev/null", root, root)
        def git(*a, at=root):
            subprocess.run(["git", "-C", str(at), *a], check=True, capture_output=True)
        git("init", "-q")
        (root / ".gitignore").write_text("data/\ninner/\n.sessions/\n", encoding="utf-8")
        for rel in ("data/dump.py", "inner/app.py", "loose/lib.py", ".sessions/log.md"):
            (root / rel).parent.mkdir(exist_ok=True)
            (root / rel).write_text("# Log\ndef capped():\n    pass\n", encoding="utf-8")
        for repo in ("inner", "loose"):
            git("init", "-q", at=root / repo)
        assert {"inner/app.py", "loose/lib.py"} <= set(_files(root)) and "data/dump.py" not in _files(root), "nested repos count, ignored folders do not"
        assert "inner/app.py" in exact("capped", root) and {".sessions/log.md", "inner/app.py"} <= set(_walk(root)) and "data/dump.py" not in _walk(root)
        global SECONDS
        was, SECONDS = SECONDS, -1
        first = index(root)
        SECONDS = was
        assert first["left"] == first["files"] and index(root)["left"] == 0, "a run out of time saves, and the next one goes on"
        git("add", ".", at=root / "inner")
        git("-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-qm", "x", at=root / "inner")
        git("worktree", "add", "-q", str(root / "copy"), at=root / "inner")
        assert "inner/app.py" in _walk(root) and not any(f.startswith("copy/") for f in _walk(root)), "a worktree beside its main checkout is not indexed twice"
        assert "app.py" in _walk((root / "copy").resolve()), "working inside the worktree still indexes it"
        config, before = root / "data/claude", os.environ.get("CLAUDE_CONFIG_DIR")
        os.environ["CLAUDE_CONFIG_DIR"] = str(config)
        try:
            here = str(root.resolve())
            for name, text in ((here, "We chose zebra pricing.\n"), (here + "-other", "Private walrus note.\n")):
                saved = config / "projects" / re.sub(r"[^A-Za-z0-9]", "-", name) / "memory/note.md"
                saved.parent.mkdir(parents=True)
                saved.write_text("# Saved\n" + text, encoding="utf-8")
            assert query("zebra pricing", root=root)[0]["path"].endswith("memory/note.md"), "Claude's saved notes are found"
            assert not query("walrus", root=root), "another project's notes are not"
            assert not any(os.path.isabs(f) for f in _files(root)), "exact search stays in the project"
        finally:
            if before is None:
                del os.environ["CLAUDE_CONFIG_DIR"]
            else:
                os.environ["CLAUDE_CONFIG_DIR"] = before
        with closing(_connect(root)) as busy:  # a search while another run holds the lock
            busy.execute("BEGIN IMMEDIATE")
            assert query("capped", root=root, fresh=False)
        for no in ("npm test && grep -rn cap .", "grep -rn cap /etc", "grep -rvn cap .", "grep -rn cap . > out", 'grep -rn "$X" .',
                   "cat a | grep cap", "grep -rn cap .; rm b.md", "grep -rn '(' . -E", "grep cap", "grep -c cap src/a.py", "grep -n cap ../x"):
            try:
                shell(no, root, root)
            except AsWritten:
                continue
            raise AssertionError(f"must run as written: {no}")

    assert [i for i, _ in rrf(["a", "b", "c"], ["b", "c", "d"])] == ["b", "c", "a", "d"]
    print("recall self-check OK — ranking, symbol lines, link graph, edit/delete reindex, "
          "hostile query, budget cap, rank fusion, phrasings, exact search")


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
    ep = sub.add_parser("exact")
    ep.add_argument("pattern")
    ep.add_argument("--path", action="append", default=[])
    ep.add_argument("--glob", action="append", default=[])
    ep.add_argument("--type", default="")
    ep.add_argument("-C", type=int, default=0)
    for flag in "iwFl":
        ep.add_argument(f"-{flag}", action="store_true")
    sp = sub.add_parser("shell")
    sp.add_argument("command")
    sp.add_argument("--cwd", default=".")
    for p in (qp, nb, bp, ep, sp, sub.add_parser("stats"), sub.add_parser("titles")):
        p.add_argument("--root", default=".")
    args = ap.parse_args(argv)

    if args.cmd in ("exact", "shell"):
        if hasattr(signal, "SIGALRM"):  # a pattern that backtracks for ever ends here
            signal.signal(signal.SIGALRM, lambda *_: os._exit(4))
            signal.alarm(8)
        try:
            print(shell(args.command, args.root, args.cwd) if args.cmd == "shell" else exact(
                args.pattern, args.root, args.path, args.glob + [f"*.{x}" for x in TYPES.get(args.type, args.type).split()],
                args.i, args.w, args.F, args.C, args.l))
        except AsWritten as why:
            print(why, file=sys.stderr)
            return 3
        return 0
    if args.cmd == "query":
        left = index(args.root)["left"]
        hits = query(args.text, args.k, args.root, args.kind, fresh=False)
        if args.json:
            print(json.dumps(hits, ensure_ascii=False))
        else:
            print(render(hits, args.budget) or ("no hits" if not hits else "hits exceed --budget; raise it"))
            if args.source:
                print(source(hits, args.root))
            if left:
                print(f"The index is still being built, with {left} files to go. Ask again for the rest, or pass exact, which needs no index.")
        return 0
    fn = {"index": lambda: index(args.root), "stats": lambda: stats(args.root), "titles": lambda: titles(args.root),
          "blocks": lambda: blocks(args.spots, args.root),
          "neighbors": lambda: neighbors(args.path, args.root)}[args.cmd]
    print(json.dumps(fn(), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

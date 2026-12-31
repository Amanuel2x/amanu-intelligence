#!/usr/bin/env python3
"""
state.py — a short, generated brief of what a project holds, kept current in
<repo>/.amanu/ (STATE.md, state.json), plus a garbage collector for the index.

It writes only under <repo>/.amanu/ and one `.amanu/` line in .git/info/exclude.
No network, no git hooks, no model.

    python3 state.py refresh|brief [--root R]
    python3 state.py gc [--apply] [--json] [--root R]
    python3 state.py --self-check
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sqlite3
import subprocess
import sys
import time
from collections import Counter
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import unquote

sys.path.insert(0, str(Path(__file__).resolve().parent))
import recall  # noqa: E402

CAP = 1500             # characters of STATE.md
INLINE_FILES = 2_000   # up to this many tracked files, brief() refreshes in the foreground
MAX_FILES = 50_000     # beyond this, do nothing at all
LOCK_STALE_S = 120
DAY = 86_400
MARKERS = ("package.json", "pyproject.toml", "requirements.txt", "go.mod", "Cargo.toml",
           "wrangler.toml", "Dockerfile", "docs/ARCHI.md", "docs/adr")
OLD_FOOTER = "Query recall (/amanu-intelligence:recall) for details before grepping."  # still in briefs written before 2.0


def _git(root, *args) -> str:
    """stdout of a read-only git command, "" on any failure."""
    env = {k: v for k, v in os.environ.items() if k not in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE")}
    # a repo's own config must not make a read run a program (fsmonitor, gpg)
    cmd = ["git", "-C", str(root), "-c", "core.fsmonitor=false", "-c", "core.quotepath=off",
           "-c", "log.showSignature=false", *args]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, errors="replace", timeout=20, env=env)
    except (OSError, subprocess.TimeoutExpired):
        return ""
    return r.stdout.rstrip("\n") if r.returncode == 0 else ""


def _repo(root) -> tuple[Path, list[str]] | None:
    """(work tree top, tracked files), or None wherever this must do nothing."""
    if os.environ.get("AMANU_NO_STATE"):
        return None
    start = Path(root).expanduser().resolve()
    forbidden = {Path.home().resolve(), Path(start.anchor)}
    if not start.is_dir() or start in forbidden:
        return None
    out = _git(start, "rev-parse", "--show-toplevel")
    if not out:
        return None
    top = Path(out).resolve()
    if top in forbidden or (top / ".amanu").is_symlink():  # a symlink could lead writes anywhere
        return None
    tracked = [p for p in _git(top, "ls-files", "-z").split("\0") if p]
    if len(tracked) > MAX_FILES or any(p == ".amanu" or p.startswith(".amanu/") for p in tracked):
        return None  # a project that commits .amanu/ owns it
    return top, tracked


def _head(root: Path) -> tuple[str, str]:
    return _git(root, "rev-parse", "HEAD"), _git(root, "branch", "--show-current") or "detached"


def _read(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        return ""


def _load(root: Path) -> dict:
    try:
        data = json.loads(_read(root / ".amanu" / "state.json"))
        return data if isinstance(data, dict) else {}
    except ValueError:
        return {}


def _write(path: Path, text: str) -> None:
    tmp = path.with_name(f"{path.name}.{os.getpid()}.amanu-tmp")
    tmp.write_text(text, encoding="utf-8")
    os.replace(tmp, path)


def _lock(root: Path) -> Path | None:
    lock = root / ".amanu" / "refresh.lock"
    lock.parent.mkdir(exist_ok=True)
    for _ in range(2):
        try:
            os.close(os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY))
            return lock
        except FileExistsError:
            try:
                if time.time() - lock.stat().st_mtime < LOCK_STALE_S:
                    return None
                lock.unlink()
            except OSError:
                pass
    return None


def _exclude(root: Path) -> None:
    """Keep .amanu/ out of git without touching the project's .gitignore."""
    r = subprocess.run(["git", "-C", str(root), "check-ignore", "-q", ".amanu"], capture_output=True)
    rel = _git(root, "rev-parse", "--git-path", "info/exclude")
    if r.returncode != 1 or not rel:  # 0 = already ignored, other = git error
        return
    path = root / rel  # absolute in linked worktrees, which `/` keeps as is
    old = path.read_bytes() if path.exists() else b""
    if b".amanu/" in old.splitlines():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("ab") as f:
        f.write((b"" if not old or old.endswith(b"\n") else b"\n") + b".amanu/\n")


def _clean(text: str, limit: int = 80) -> str:
    """Repo text is untrusted: no control characters or backticks, bounded length."""
    text = "".join(c if c.isprintable() else " " for c in text).replace("`", "")
    return " ".join(text.split())[:limit]


def _heading(path: Path) -> str:
    try:
        with path.open(encoding="utf-8", errors="replace") as f:
            for line in f.read(4000).splitlines():
                m = re.match(r"#{1,6}\s+(.*)", line)
                if m:
                    return _clean(m.group(1), 60)
    except OSError:
        pass
    return ""


def _state_md(root: Path, tracked: list[str], head: str, branch: str) -> str:
    st = recall.stats(root)
    chunks = st["chunks"]
    lines = [f"# {_clean(root.name)} — project state",
             f"Branch {_clean(branch)} at {head[:7] or 'no commits'}",
             f"Indexed: {st['files']} files, {chunks.get('note', 0)} note / {chunks.get('session', 0)} session / "
             f"{chunks.get('code', 0)} code chunks, {st['links']} links"]
    stack = [m for m in MARKERS if (root / m).exists()]
    if stack:
        lines.append("Stack: " + ", ".join(stack))
    dirs = Counter(p.split("/", 1)[0] for p in tracked if "/" in p)
    if dirs:
        lines.append("Layout: " + ", ".join(f"{_clean(d, 40)}/ ({n})" for d, n in dirs.most_common(8)))
    subjects = _git(root, "log", "-5", "--format=%s")
    if subjects:
        lines += ["Recent commits:", *(f"- {_clean(s)}" for s in subjects.split("\n"))]
    churn = Counter(p for p in _git(root, "log", "-30", "--name-only", "--format=").split("\n") if p)
    if churn:
        lines += ["Most changed (last 30 commits):",
                  *(f"- {_clean(p)} ({n})" for p, n in churn.most_common(5))]
    with closing(sqlite3.connect(root / ".amanu" / "recall.db", timeout=10)) as con:
        paths = [r[0] for r in con.execute("SELECT path FROM files ORDER BY mtime DESC, path")]
    notes = [p for p in paths if recall._kind(p) in ("note", "session")][:3]
    if notes:
        lines.append("Latest notes:")
        for p in notes:
            title = _heading(root / p)
            lines.append(f"- {_clean(p)}" + (f": {title}" if title else ""))
    out = ""
    for line in lines:
        if len(out) + len(line) + 1 > CAP:
            break
        out += line + "\n"
    return out


def refresh(root=".") -> dict:
    """Reindex and rewrite STATE.md/state.json. {} when skipped or already running."""
    repo = _repo(root)
    if not repo:
        return {}
    root, tracked = repo
    lock = _lock(root)
    if not lock:
        return {}
    try:
        _exclude(root)  # after the lock made .amanu/, so a `.amanu/` ignore rule can match it
        head, branch = _head(root)
        t0 = time.perf_counter()
        recall.index(root)
        ms = round((time.perf_counter() - t0) * 1000)
        state = {"head": head, "branch": branch,
                 "indexed_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                 "index_ms": ms, "files": recall.stats(root)["files"]}
        _write(root / ".amanu" / "STATE.md", _state_md(root, tracked, head, branch))
        old = _load(root)
        if "nudged_at" in old:
            state["nudged_at"] = old["nudged_at"]
        _write(root / ".amanu" / "state.json", json.dumps(state) + "\n")
        return state
    finally:
        lock.unlink(missing_ok=True)


def _spawn(root: Path) -> None:
    subprocess.Popen([sys.executable, str(Path(__file__).resolve()), "refresh", "--root", str(root)],
                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                     start_new_session=True)


def brief(root=".", budget_s: float = 1.5) -> str:
    """STATE.md, refreshed first when HEAD or the branch moved."""
    repo = _repo(root)
    if not repo:
        return ""
    root, tracked = repo
    md = root / ".amanu" / "STATE.md"
    state, text = _load(root), _read(md)
    if text and (state.get("head"), state.get("branch")) == _head(root):
        return text
    # ponytail: file count plus the last index time stand in for a real deadline
    cold_and_big = not state and len(tracked) > 500  # a first index that size would hold up session start
    if len(tracked) <= INLINE_FILES and state.get("index_ms", 0) <= budget_s * 1000 and not cold_and_big:
        if refresh(root):
            return _read(md)
    else:
        _spawn(root)
    return f"(This brief is out of date and being refreshed.)\n{text}" if text else ""


def checks(root=".") -> str:
    """How this project runs its tests, read from its own files. Empty when it does not say."""
    if os.environ.get("AMANU_NO_STATE"):
        return ""
    top = _git(Path(root), "rev-parse", "--show-toplevel")
    root = Path(top) if top else Path(root)
    found = []
    try:
        scripts = json.loads(_read(root / "package.json") or "{}").get("scripts", {})
        runner = next((r for f, r in (("pnpm-lock.yaml", "pnpm"), ("yarn.lock", "yarn"), ("bun.lock", "bun")) if (root / f).exists()), "npm")
        found += [f"{runner} run {name}" for name in ("test", "typecheck", "lint") if name in scripts and "no test specified" not in scripts[name]]
    except (ValueError, AttributeError, TypeError):
        pass
    m = re.search(r"^(test|check):.*\n((?:\t.*\n?)*)", _read(root / "Makefile"), re.M)
    if m:
        # a variable the recipe reads but the file never sets has to be passed
        need = [v for v in dict.fromkeys(re.findall(r"\$[({](\w+)[)}]", m[2])) if not re.search(rf"^{v}\s*[:?]?=", _read(root / "Makefile"), re.M)]
        found.append(" ".join([f"make {m[1]}", *(f"{v}=..." for v in need[:2])]) + (f"  (runs {_clean(m[2], 90)})" if need else ""))
    if re.search(r"\[tool\.pytest|\bpytest\b", _read(root / "pyproject.toml")) or (root / "pytest.ini").exists():
        found.append("uv run pytest" if (root / "uv.lock").exists() else "pytest")
    found += [cmd for f, cmd in (("go.mod", "go test ./..."), ("Cargo.toml", "cargo test"), ("test.sh", "bash test.sh")) if (root / f).exists()]
    return "Checks: " + "; ".join(_clean(c, 140) for c in found[:4]) if found else ""


def _session_age_days(root: Path, rel: str) -> float:
    """From a date in the file name (clones reset mtimes), else from mtime."""
    m = re.search(r"\d{4}-\d{2}-\d{2}", Path(rel).name)
    try:
        then = datetime.fromisoformat(m.group()).timestamp() if m else (root / rel).stat().st_mtime
    except (ValueError, OSError):
        return 0
    return (time.time() - then) / DAY


def _dead_links(root: Path, rel: str, text: str) -> list[str]:
    """Markdown links, plus bare `dir/file.ext` mentions whose top directory still exists.

    ponytail: narrow on purpose, to avoid flagging "e.g" or domain names; a mention
    under a directory that was removed entirely is missed.
    """
    out = []
    for kind, target in recall._refs(text):
        if kind == "wiki" or target.startswith(("/", "~", "mailto:", "<")):
            continue
        target = unquote(target)
        suffix = Path(target).suffix.lower()
        if kind == "path" and ("/" not in target or suffix not in recall.NOTE_EXT | recall.CODE_EXT
                               or not (root / target.split("/", 1)[0]).is_dir()):
            continue
        if not suffix:
            continue
        near = os.path.normpath(os.path.join(os.path.dirname(rel), target))
        if near.startswith(".."):
            continue
        if not (root / near).exists() and not (root / target).exists():
            out.append(target)
    return sorted(set(out))


def gc(root=".", apply: bool = False) -> dict:
    """Report stale material. apply=True only reindexes, vacuums and drops our temp files."""
    repo = _repo(root)
    if not repo:
        return {}
    root, _ = repo
    home = root / ".amanu"
    db = home / "recall.db"
    if apply:
        lock = _lock(root)
        if lock:
            try:
                _exclude(root)
                recall.index(root)
                with closing(sqlite3.connect(db, timeout=10, isolation_level=None)) as con:
                    free, total = (con.execute(f"PRAGMA {p}").fetchone()[0]
                                   for p in ("freelist_count", "page_count"))
                    if free > total * 0.2:
                        con.execute("VACUUM")
                for tmp in home.glob("*.amanu-tmp"):
                    tmp.unlink(missing_ok=True)
            finally:
                lock.unlink(missing_ok=True)

    present = recall._walk(root)
    report = {"orphans": 0, "db_bytes": 0, "reclaimable_bytes": 0,
              "old_session_logs": [], "duplicate_notes": [], "dead_links": []}
    if db.exists():
        with closing(sqlite3.connect(db, timeout=10)) as con:
            # recall.index prunes rows of deleted files, so this is 0 right after an index
            report["orphans"] = sum(p not in present for (p,) in con.execute("SELECT path FROM files"))
            size, free = (con.execute(f"PRAGMA {p}").fetchone()[0] for p in ("page_size", "freelist_count"))
        report["db_bytes"] = db.stat().st_size
        report["reclaimable_bytes"] = size * free

    hashes: dict[str, list[str]] = {}
    for rel in sorted(present):
        kind = recall._kind(rel)
        if kind not in ("note", "session"):
            continue
        if kind == "session" and _session_age_days(root, rel) > 30:
            report["old_session_logs"].append(rel)
        try:
            if (root / rel).stat().st_size > recall.MAX_BYTES:
                continue
            raw = (root / rel).read_bytes()
        except OSError:
            continue
        if raw.strip():
            hashes.setdefault(hashlib.sha256(raw).hexdigest(), []).append(rel)
        for target in _dead_links(root, rel, raw.decode("utf-8", "replace")):
            if len(report["dead_links"]) < 50:
                report["dead_links"].append({"note": rel, "target": target})
    report["duplicate_notes"] = [g for g in hashes.values() if len(g) > 1]
    return report


def nudge(root=".") -> str:
    """One line when there is enough to collect; looks at most once every 7 days."""
    repo = _repo(root)
    if not repo:
        return ""
    root, _ = repo
    state = _load(root)
    if not state or time.time() - state.get("nudged_at", 0) < 7 * DAY:
        return ""
    # ponytail: reads every note, weekly; cache hashes in the db if that ever drags
    r = gc(root)
    state["nudged_at"] = int(time.time())
    _write(root / ".amanu" / "state.json", json.dumps(state) + "\n")
    old, dup, dead = (len(r[k]) for k in ("old_session_logs", "duplicate_notes", "dead_links"))
    if old <= 20 and not dup and dead <= 10:
        return ""
    return (f"[amanu-intelligence] {old} session logs older than 30 days, {dup} duplicate note groups, "
            f"{dead} dead links: run /amanu-intelligence:gc")


def _self_check() -> None:
    import tempfile

    saved = {k: os.environ.pop(k, None) for k in ("AMANU_NO_STATE", "AMANU_EMBED_URL")}
    home_env = os.environ.get("HOME")
    with tempfile.TemporaryDirectory() as d, tempfile.TemporaryDirectory() as plain:
        root = Path(d).resolve()

        def git(*args):
            subprocess.run(["git", "-C", str(root), *args], check=True, capture_output=True)

        def put(rel, text):
            f = root / rel
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(text, encoding="utf-8")

        def snapshot():
            return {p.relative_to(root).as_posix(): hashlib.sha256(p.read_bytes()).hexdigest()
                    for p in root.rglob("*")
                    if p.is_file() and p.relative_to(root).parts[0] not in (".amanu", ".git")}

        def excluded():
            return (root / ".git/info/exclude").read_text().splitlines().count(".amanu/")

        git("init", "-q")
        for key, value in (("user.name", "t"), ("user.email", "t@example.invalid"), ("commit.gpgsign", "false"),
                           ("core.hooksPath", os.devnull), ("core.excludesFile", os.devnull)):
            git("config", key, value)
        put("package.json", "{}\n")
        put("src/app.py", "def main():\n    pass\n")
        git("add", "-A")
        git("commit", "-qm", "first")
        put("docs/a.md", "# Twin\nsame text, see [gone](missing.md) and src/removed.py\n")
        put("docs/b.md", (root / "docs/a.md").read_text())
        put(".sessions/2020-01-01.md", "# Old session\nwe chose sqlite\n")
        git("add", "-A")
        git("commit", "-qm", "evil ``` \\n \x1b[31m " + "x" * 500)

        before = snapshot()
        state = refresh(root)
        md = (root / ".amanu/STATE.md").read_text()
        assert state == json.loads((root / ".amanu/state.json").read_text()) and state["files"] >= 4, state
        assert len(md) <= CAP and OLD_FOOTER not in md and "package.json" in md, md
        assert "`" not in md and "\x1b" not in md and "x" * 81 not in md, md
        assert excluded() == 1
        assert brief(root) == md
        assert checks(root) == ""
        put("package.json", '{"scripts": {"test": "vitest", "build": "x"}}')
        put("Makefile", "PY = python3\ntest:\n\t$(PY) -m unittest $(T)\n")
        assert checks(root) == "Checks: npm run test; make test T=... (runs $(PY) -m unittest $(T))", checks(root)
        put("package.json", "{}\n")
        (root / "Makefile").unlink()
        report = gc(root)
        assert report["duplicate_notes"] == [["docs/a.md", "docs/b.md"]], report
        assert {x["target"] for x in report["dead_links"]} == {"missing.md", "src/removed.py"}, report
        assert report["old_session_logs"] == [".sessions/2020-01-01.md"], report
        leftover = root / ".amanu/x.amanu-tmp"
        leftover.write_text("x")
        assert gc(root, apply=True)["orphans"] == 0 and not leftover.exists()
        assert "duplicate" in nudge(root) and nudge(root) == "", "nudge is weekly"
        assert refresh(root)["nudged_at"], "refresh keeps the nudge time"
        assert excluded() == 1
        assert snapshot() == before, "project files must not change"

        lock = _lock(root)
        assert lock and refresh(root) == {}, "a held lock stops a second refresh"
        os.utime(lock, (0, 0))
        assert refresh(root), "a stale lock is taken over"
        git("commit", "-qm", "third", "--allow-empty")
        assert _git(root, "rev-parse", "HEAD")[:7] in brief(root), "brief follows HEAD"

        os.environ["AMANU_NO_STATE"] = "1"
        assert (refresh(root), brief(root), gc(root), nudge(root)) == ({}, "", {}, "")
        del os.environ["AMANU_NO_STATE"]
        os.environ["HOME"] = str(root)
        assert (refresh(root), brief(root), gc(root)) == ({}, "", {}), "home dir is left alone"
        if home_env is None:
            del os.environ["HOME"]
        else:
            os.environ["HOME"] = home_env
        assert (refresh(plain), brief(plain), gc(plain), nudge(plain)) == ({}, "", {}, "")
        assert not list(Path(plain).iterdir())
    os.environ.update({k: v for k, v in saved.items() if v is not None})
    print("state self-check OK — brief size and cleaning, project files untouched, single exclude line, "
          "HEAD follow, lock, gc findings, weekly nudge, no-op outside repos, at home and when disabled")


def main(argv: list[str] | None = None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    if "--self-check" in argv:
        _self_check()
        return 0
    ap = argparse.ArgumentParser(prog="state.py", description="Keep a project's state brief current.")
    ap.add_argument("cmd", choices=("refresh", "brief", "gc"))
    ap.add_argument("--root", default=".")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args(argv)
    if a.cmd == "refresh":
        print(json.dumps(refresh(a.root)))
    elif a.cmd == "brief":
        print(brief(a.root), end="")
    else:
        report = gc(a.root, a.apply)
        if a.json:
            print(json.dumps(report))
        else:
            for key, value in report.items():
                print(f"{key}: {len(value) if isinstance(value, list) else value}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

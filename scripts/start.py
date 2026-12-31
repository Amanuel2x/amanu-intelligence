#!/usr/bin/env python3
"""One short report on your own project: the brief, the index, recall against grep,
your settings, duplicate skills and three things to try.

  python3 start.py [--root R]
  python3 start.py --self-check

It writes only what recall already writes, under <repo>/.amanu/. It prints no prompt text.
"""
import argparse
import json
import os
import re
import sqlite3
import subprocess
import sys
import tempfile
import time
from contextlib import closing
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "amanu")]
import bench  # noqa: E402
import dedupe  # noqa: E402
import recall  # noqa: E402
import state  # noqa: E402

BUDGET_S = 10
INDEX_WAIT_S = 6
NOISE = {"add", "added", "fix", "fixed", "update", "updated", "merge", "pull", "request", "branch", "release",
         "from", "into", "make", "use", "new", "not", "now", "its", "are", "was", "all", "more", "readme"}


def _index(root: Path) -> tuple[str, dict]:
    """("done"|"slow"|"busy", state). A slow first index is left running in the background."""
    with tempfile.TemporaryFile("w+") as out:
        p = subprocess.Popen([sys.executable, state.__file__, "refresh", "--root", str(root)],
                             stdin=subprocess.DEVNULL, stdout=out, stderr=subprocess.DEVNULL, start_new_session=True)
        try:
            p.wait(timeout=INDEX_WAIT_S)
        except subprocess.TimeoutExpired:
            return "slow", {}
        out.seek(0)
        try:
            got = json.loads(out.read())
        except ValueError:
            got = {}
    return ("done" if got else "busy"), got


def questions(root: Path) -> list[str]:
    """Keyword queries from the project's own recent commit subjects, then note headings."""
    sources = state._git(root, "log", "-30", "--no-merges", "--format=%s").split("\n")
    try:
        with closing(sqlite3.connect(root / ".amanu" / "recall.db", timeout=2)) as con:
            sources += [r[0] for r in con.execute(
                "SELECT heading FROM chunks WHERE kind = 'note' AND path NOT LIKE '.amanu/%' LIMIT 40")]
    except sqlite3.Error:
        pass
    out = []
    for text in sources:
        text = re.sub(r"^\w+(\([^)]*\))?!?:\s*", "", state._clean(text, 120))
        words = list(dict.fromkeys(w for w in bench.terms(text) if w not in NOISE))[:4]
        if len(words) >= 2 and " ".join(words) not in out:
            out.append(" ".join(words))
    return out


def compare(root: Path, qs: list[str], deadline: float) -> tuple[list[str], str]:
    lines, done, asked = [], 0, ""
    for q in qs:
        if done == 3:
            break
        if time.monotonic() > deadline:
            lines.append(f"  (time limit reached, {3 - done} comparisons skipped)")
            break
        _, chars, _, _, both, *_ = bench.run(root, {q: None})[0]
        if not chars or not both:  # nothing to compare on one side
            continue
        hit = recall.query(q, k=1, root=root)[0]
        ratio = both / chars
        lines.append(f'  "{q}"')
        lines.append(f"    recall {bench.tok(chars):,} tokens, grep then read 3 files {bench.tok(both):,} tokens "
                     f"({ratio:.{0 if ratio >= 10 else 1}f}x). Top hit {state._clean(hit['path'])}:{hit['line']}")
        done, asked = done + 1, asked or q
    return lines, asked


def settings_changes(root: Path, timeout: float) -> list[str]:
    """The top two from the audit's rules, as counts."""
    code = "import json,sys; sys.path.insert(0, sys.argv[1]); import audit; print(json.dumps(audit.collect()))"
    try:
        r = subprocess.run([sys.executable, "-c", code, str(HERE)], cwd=root, capture_output=True,
                           text=True, timeout=timeout, check=True)
        d = json.loads(r.stdout)
    except (OSError, ValueError, subprocess.SubprocessError):
        return ["  skipped, your history is too big to count in time. Run /amanu-intelligence:audit"]
    out = []
    if not d["subagent_model"]:
        out.append("  Set env.CLAUDE_CODE_SUBAGENT_MODEL to sonnet in settings.json (unset now)")
    if d["prompts"] and d["model_effort_switches"] > 0.02 * d["prompts"]:
        out.append(f"  Pick model and effort once per session ({d['model_effort_switches']} switches "
                   f"in {d['prompts']} prompts)")
    if d["skills_used_60d"] < 0.1 * d["skills_installed"]:
        out.append(f"  Disable plugins you never use ({d['skills_used_60d']} of {d['skills_installed']} "
                   "skills used in 60 days)")
    for md in d["claude_md_kb"]:
        if md["kb"] > 8:
            out.append(f"  Trim a CLAUDE.md that is loaded every turn ({md['kb']:.0f} KB)")
    return out[:2] or ["  Nothing stands out."]


def _brief(root: Path) -> list[str]:
    text = state._read(root / ".amanu" / "STATE.md")
    lines = [f"  {x}" for x in text.splitlines() if x != state.OLD_FOOTER and not x.startswith(("#", "Indexed:"))][:10]
    return lines[:-1] if lines and lines[-1].endswith(":") else lines  # no heading with nothing under it


def report(root=".") -> str:
    deadline = time.monotonic() + BUDGET_S
    repo = state._repo(root)
    out, asked, top = ["Amanu Intelligence quick start"], "", Path(root).resolve()
    if repo:
        top = repo[0]
        first = not (top / ".amanu" / "recall.db").exists()
        t0 = time.perf_counter()
        status, got = _index(top)
        ms = (time.perf_counter() - t0) * 1000
        if status == "done":
            st = recall.stats(top)
            out += ["", "Project brief", *_brief(top), "",
                    f"Index: {st['files']} files, {sum(st['chunks'].values())} chunks, {st['links']} links, "
                    f"{'built' if first else 'refreshed'} in {got['index_ms']} ms ({ms:.0f} ms with startup)"]
            lines, asked = compare(top, questions(top), deadline - 2)
            out += ["", "Recall against grep, on this project"]
            out += lines or ["  No question from your commits or notes matched, so nothing to compare."]
            if lines:
                out.append("  Tokens are characters / 4. This measures context size, not answer quality.")
        elif status == "slow":
            out += ["", "Big project. The first index is still running in the background, so the brief and the",
                    "comparison were skipped. Run /amanu-intelligence:start again in a minute."]
        else:
            out += ["", "The index is busy, so the brief and the comparison were skipped. Run this again shortly."]
    else:
        why = ("AMANU_NO_STATE is set" if os.environ.get("AMANU_NO_STATE") else "This folder is not a git project")
        out += ["", f"{why}, so the brief and comparison are skipped."]
    out += ["", "Settings that would save tokens", *settings_changes(top, max(2, deadline - time.monotonic()))]
    if repo:
        try:
            config = Path(os.environ.get("CLAUDE_CONFIG_DIR") or "~/.claude").expanduser().resolve()
            names = {n for r in dedupe.scan(config) for n in r["skills"]}
            if names:
                out += ["", f"{len(names)} skills are installed twice. Run /amanu-intelligence:dedupe"]
        except OSError:
            pass
    out += ["", "Try next",
            f"  /amanu-intelligence:recall {asked or 'what did we decide last'}",
            "  /amanu-intelligence:skill-chooser <your next real task>",
            "  /amanu-intelligence:audit"]
    return "\n".join(x[:200] for x in out)


def _self_check() -> None:
    saved = dict(os.environ)
    for key in ("AMANU_NO_STATE", "AMANU_EMBED_URL", "CLAUDE_CODE_SUBAGENT_MODEL"):
        os.environ.pop(key, None)
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        d = Path(d).resolve()
        root, plain, cfg = d / "repo", d / "plain", d / "cfg"
        for p in (root / "docs", plain, cfg):
            p.mkdir(parents=True)
        os.environ["CLAUDE_CONFIG_DIR"] = str(cfg)
        (cfg / "history.jsonl").write_text(json.dumps({"display": "SECRET PROMPT", "timestamp": 1}) + "\n")
        (root / "docs" / "pay.md").write_text("# Refund window policy\n" + "Refunds close after thirty days.\n" * 200)
        for args in (("init", "-q"), ("add", "-A"),
                     ("-c", "user.name=t", "-c", "user.email=t@example.invalid", "-c", "commit.gpgsign=false",
                      "-c", f"core.hooksPath={os.devnull}", "commit", "-qm", "docs: add refund window policy")):
            subprocess.run(["git", "-C", str(root), *args], check=True, capture_output=True)
        full, bare = report(root), report(plain)
        assert len(full.splitlines()) < 40 and "Project brief" in full and '"refund window policy"' in full, full
        assert "x). Top hit docs/pay.md:1" in full and "SUBAGENT_MODEL" in full, full
        assert "SECRET" not in full + bare
        assert "not a git project" in bare and "Project brief" not in bare and "Try next" in bare, bare
        assert not list(plain.iterdir()), "a plain folder is left alone"
    os.environ.clear()
    os.environ.update(saved)
    print("start self-check OK — brief, index, comparison, settings, under 40 lines, "
          "no prompt text, plain folder untouched")


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=".")
    ap.add_argument("--self-check", action="store_true")
    a = ap.parse_args()
    _self_check() if a.self_check else print(report(a.root))

#!/usr/bin/env python3
"""Benchmark: what a lookup costs with recall versus a grep sweep.

  python3 scripts/bench.py                 # this repo, built-in questions
  python3 scripts/bench.py --root ~/proj "where is auth" "retry policy"
  python3 scripts/bench.py --markdown      # table for a README
  python3 scripts/bench.py --questions scripts/bench-questions.json
  python3 scripts/bench.py --questions scripts/bench-questions.json --rephrased scripts/bench-rephrasings.json

A model wrote bench-rephrasings.json from the questions alone, without seeing the repo.
  python3 scripts/bench.py --state         # cost of the project state brief and its hooks

For each question it measures three ways an agent could find the answer:
  recall      one recall query, output capped at 1,200 chars
  grep        one case-insensitive `git grep -n` for the question's rarest keyword
  grep+read   that grep, then reading the three files with the most matches
Lines are clipped at 200 chars and file reads at 2,000 lines, as agent tools do.

Tokens are estimated as chars / 4. Only context size and latency are measured.
It does not run a model, so it says nothing about answer quality beyond the
"found" column and the rank line, which check where the expected file lands in recall's top five.
"""
import argparse
import json
import os
import re
import statistics
import subprocess
import sys
import tempfile
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "amanu"))
import recall  # noqa: E402
import state  # noqa: E402

# question -> file a correct answer must cite (this repo only)
DEFAULT = {
    "daily cap claim": "persistent/sentry-agent/worker.js",
    "verify sentry signature": "persistent/sentry-agent/worker.js",
    "reciprocal rank fusion": "amanu/recall.py",
    "task card done when": "skills/skill-chooser/SKILL.md",
    "prompt gate acknowledgement": "hooks/prompt-gate.py",
    "content security policy console": "scripts/console.py",
    "model effort switches": "scripts/audit.py",
    "subagent model sonnet tune": "setup.sh",
}
WIDTH = 200  # chars kept per line, in grep output and in file reads
STOP = {"the", "and", "for", "with", "when", "what", "where", "this", "that", "how", "did"}


def terms(q):
    return [w for w in re.findall(r"[A-Za-z_]{3,}", q.lower()) if w not in STOP]


def _git_grep(root, term):
    out = subprocess.run(["git", "-C", str(root), "grep", "-n", "-i", "-I", "-e", term],
                         capture_output=True, text=True, errors="replace").stdout
    return [line[:WIDTH] for line in out.splitlines()]


def grep(root, q, want=None):
    # ponytail: the baseline is generous to grep. It uses the single keyword with the
    # fewest matches, as a careful agent would, and clips long lines like a grep tool does.
    t0 = time.perf_counter()
    lines = min((m for m in (_git_grep(root, t) for t in terms(q)) if m), key=len, default=[])
    ms = (time.perf_counter() - t0) * 1000
    out = sum(len(x) + 1 for x in lines)
    files = Counter(x.split(":", 1)[0] for x in lines if ":" in x)
    read = 0
    for path, _ in files.most_common(3):
        try:
            text = (Path(root) / path).read_text(errors="replace").splitlines()[:2000]
            read += sum(len(x[:WIDTH]) + 1 for x in text)
        except OSError:
            pass
    # the benchmark's own files quote the questions, so they don't take up grep's places
    top = [f for f, _ in files.most_common() if not f.startswith("scripts/bench")][:5]
    return out, out + read, ms, want in top


def run(root, questions, rephrased=None):
    recall.index(root)
    rows = []
    for q, want in questions.items():
        times = []
        asked = [q, *(rephrased or {}).get(q, [])]
        for _ in range(5):
            t0 = time.perf_counter()
            hits = recall.query(asked, k=5, root=root)
            times.append((time.perf_counter() - t0) * 1000)
        # rank of the expected file among the top five hits, 0 when absent
        found = None if want is None else next((i for i, h in enumerate(hits, 1) if h["path"] == want), 0)
        g, gr, gms, gfound = grep(root, q, want)
        rows.append((q, len(recall.render(hits)), statistics.median(times), g, gr, gms, found, gfound))
    return rows


def tok(chars):
    return round(chars / 4)


def state_rows(root):
    """Timed in a throwaway clone, so the real project and its index are not touched."""
    env = {k: v for k, v in os.environ.items() if k not in ("AMANU_NO_STATE", "CLAUDE_PROJECT_DIR")}
    hooks = Path(__file__).resolve().parent.parent / "hooks"
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as d:
        clone = Path(d).resolve() / "clone"
        subprocess.run(["git", "clone", "-q", "--local", str(root), str(clone)], check=True)
        tracked = [p for p in state._git(clone, "ls-files", "-z").split("\0") if p]

        def refresh_ms():
            t0 = time.perf_counter()
            if not state.refresh(clone):
                sys.exit("state refresh was skipped (see the guards in amanu/state.py)")
            return (time.perf_counter() - t0) * 1000

        def hook_ms(name, stdin=""):
            times = []
            for _ in range(5):
                t0 = time.perf_counter()
                subprocess.run([sys.executable, str(hooks / name)], input=stdin, text=True, cwd=clone,
                               env={**env, "CLAUDE_PROJECT_DIR": str(clone)}, capture_output=True, check=True)
                times.append((time.perf_counter() - t0) * 1000)
            return statistics.median(times)

        cold = refresh_ms()
        touched = next((p for p in tracked if recall._kind(p) and (clone / p).is_file()), None)
        if touched:
            os.utime(clone / touched)
        warm = refresh_ms()
        size = len((clone / ".amanu" / "STATE.md").read_text(encoding="utf-8"))
        brief = hook_ms("state-brief.py")
        git_cmd = hook_ms("state-refresh.py", json.dumps({"tool_input": {"command": "git commit -m x"}}))
        other = hook_ms("state-refresh.py", json.dumps({"tool_input": {"command": "ls -la"}}))
        time.sleep(1)  # let the detached refreshes finish before the clone is removed
    return [("tracked files", str(len(tracked))),
            ("cold refresh (full index)", f"{cold:.0f} ms"),
            ("refresh after one file changed", f"{warm:.0f} ms"),
            ("STATE.md size", f"{size} chars, about {tok(size)} tokens"),
            ("state-brief.py, brief fresh", f"{brief:.0f} ms"),
            ("state-refresh.py, git command", f"{git_cmd:.0f} ms"),
            ("state-refresh.py, other command", f"{other:.0f} ms")]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("questions", nargs="*")
    ap.add_argument("--questions", dest="file", help='JSON list of {"q", "expect"}')
    ap.add_argument("--rephrased", help="JSON of {question: [other wordings]}, asked in the same recall call")
    ap.add_argument("--root", default=".")
    ap.add_argument("--markdown", action="store_true")
    ap.add_argument("--state", action="store_true")
    a = ap.parse_args()
    root = Path(a.root).expanduser().resolve()
    if a.state:
        rows = [("measure", "value"), *state_rows(root)]
        w0, w1 = (max(len(r[i]) for r in rows) for i in (0, 1))
        for i, (name, value) in enumerate(rows):
            line = f"{name.ljust(w0)} {'|' if a.markdown else ' '} {value.ljust(w1)}"
            print(f"| {line} |" if a.markdown else line)
            if a.markdown and i == 0:
                print(f"|{'-' * (w0 + 2)}|{'-' * (w1 + 2)}|")
        return
    questions = {q: None for q in a.questions} or DEFAULT
    if a.file:
        questions = {x["q"]: x["expect"] for x in json.loads(Path(a.file).read_text(encoding="utf-8"))}
    rephrased = json.loads(Path(a.rephrased).read_text(encoding="utf-8")) if a.rephrased else None
    rows = run(root, questions, rephrased)

    head = ["question", "recall tok", "recall ms", "grep tok", "grep+read tok", "found"]
    body = [[q, tok(r), f"{ms:.0f}", tok(g), tok(gr), "-" if f is None else "yes" if f else "no"]
            for q, r, ms, g, gr, _, f, _ in rows]
    sep = " | " if a.markdown else "  "
    widths = [max(len(str(x)) for x in col) for col in zip(head, *body)]
    line = lambda cells: sep.join(str(c).ljust(w) for c, w in zip(cells, widths))  # noqa: E731
    print(("| " + line(head) + " |") if a.markdown else line(head))
    if a.markdown:
        print("|" + "|".join("-" * (w + 2) for w in widths) + "|")
    for b in body:
        print(("| " + line(b) + " |") if a.markdown else line(b))

    r = statistics.median(x[1] for x in rows)
    g = statistics.median(x[3] for x in rows)
    gr = statistics.median(x[4] for x in rows)
    ms = statistics.median(x[2] for x in rows)
    checked = [x[6] for x in rows if x[6] is not None]
    print()
    print(f"median per lookup: recall {tok(r)} tokens in {ms:.0f} ms, "
          f"grep {tok(g)} tokens, grep+read {tok(gr)} tokens")
    if r:
        print(f"grep output is {g / r:.1f}x the size of recall's answer, "
              f"grep plus reading three files is {gr / r:.0f}x")
    if checked:
        n = len(checked)
        top1, top3 = (sum(0 < f <= k for f in checked) for k in (1, 3))
        mrr = sum(1 / f for f in checked if f) / n
        print(f"expected file ranked: top-1 {top1}, top-3 {top3} of {n}, MRR {mrr:.3f}")
        print(f"expected file in recall's top five: {sum(map(bool, checked))} of {n}, "
              f"in grep's five files with the most matches: {sum(x[7] for x in rows if x[6] is not None)} of {n}")


if __name__ == "__main__":
    main()

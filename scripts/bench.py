#!/usr/bin/env python3
"""Benchmark: what a lookup costs with recall versus a grep sweep.

  python3 scripts/bench.py                 # this repo, built-in questions
  python3 scripts/bench.py --root ~/proj "where is auth" "retry policy"
  python3 scripts/bench.py --markdown      # table for a README

For each question it measures three ways an agent could find the answer:
  recall      one recall query, output capped at 1,200 chars
  grep        one case-insensitive `git grep -n` for the question's rarest keyword
  grep+read   that grep, then reading the three files with the most matches
Lines are clipped at 200 chars and file reads at 2,000 lines, as agent tools do.

Tokens are estimated as chars / 4. Only context size and latency are measured.
It does not run a model, so it says nothing about answer quality beyond the
"found" column, which checks that the expected file is in recall's top five.
"""
import argparse
import re
import statistics
import subprocess
import sys
import time
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "amanu"))
import recall  # noqa: E402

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


def grep(root, q):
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
    return out, out + read, ms


def run(root, questions):
    recall.index(root)
    rows = []
    for q, want in questions.items():
        times = []
        for _ in range(5):
            t0 = time.perf_counter()
            hits = recall.query(q, k=5, root=root)
            times.append((time.perf_counter() - t0) * 1000)
        found = None if want is None else any(h["path"] == want for h in hits)
        g, gr, gms = grep(root, q)
        rows.append((q, len(recall.render(hits)), statistics.median(times), g, gr, gms, found))
    return rows


def tok(chars):
    return round(chars / 4)


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("questions", nargs="*")
    ap.add_argument("--root", default=".")
    ap.add_argument("--markdown", action="store_true")
    a = ap.parse_args()
    root = Path(a.root).expanduser().resolve()
    questions = {q: None for q in a.questions} or DEFAULT
    rows = run(root, questions)

    head = ["question", "recall tok", "recall ms", "grep tok", "grep+read tok", "found"]
    body = [[q, tok(r), f"{ms:.0f}", tok(g), tok(gr), {True: "yes", False: "no", None: "-"}[f]]
            for q, r, ms, g, gr, _, f in rows]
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
        print(f"expected file in recall's top five: {sum(checked)} of {len(checked)}")


if __name__ == "__main__":
    main()

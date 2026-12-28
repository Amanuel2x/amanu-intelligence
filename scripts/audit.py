#!/usr/bin/env python3
"""Read-only usage audit for Claude Code. Prints counts only, never prompt text."""
import glob
import json
import os
import re
import statistics
import time

HOME = os.path.expanduser("~/.claude")


def prompts():
    out = []
    try:
        with open(os.path.join(HOME, "history.jsonl"), errors="ignore") as f:
            for line in f:
                try:
                    out.append(json.loads(line).get("display") or "")
                except ValueError:
                    pass
    except OSError:
        pass
    return out


def pct(n, total):
    return f"{n} ({100 * n / total:.1f}%)" if total else "0"


def count(ps, pattern):
    rx = re.compile(pattern, re.I)
    return sum(1 for p in ps if rx.search(p))


def skills_installed():
    pats = ["skills/*/SKILL.md", "plugins/cache/*/*/*/skills/*/SKILL.md", "plugins/cache/*/*/*/commands/*.md"]
    return sum(len(glob.glob(os.path.join(HOME, p))) for p in pats)


def skills_used(days=60):
    # ponytail: scans recent transcripts line by line, cap the window if this gets slow
    cutoff = time.time() - days * 86400
    rx = re.compile(r'"name":"Skill","input":\{"skill":"([^"]+)"')
    used = set()
    for path in glob.glob(os.path.join(HOME, "projects", "*", "*.jsonl")):
        try:
            if os.path.getmtime(path) < cutoff:
                continue
            with open(path, errors="ignore") as f:
                for line in f:
                    if '"Skill"' in line:
                        used.update(rx.findall(line))
        except OSError:
            pass
    return len(used)


def collect():
    """Counts only, never prompt text."""
    ps = prompts()
    md = [os.path.join(HOME, "CLAUDE.md"), "CLAUDE.md"]
    try:
        env = json.load(open(os.path.join(HOME, "settings.json"))).get("env", {})
    except (OSError, ValueError):
        env = {}
    return {
        "prompts": len(ps),
        "median_len": int(statistics.median(len(p) for p in ps)) if ps else 0,
        "model_effort_switches": count(ps, r"^/(model|effort)"),
        "clear": count(ps, r"^/clear"),
        "compact": count(ps, r"^/compact"),
        "make_sure": count(ps, r"make sure"),
        "still_again": count(ps, r"still") + count(ps, r"again"),
        "skills_installed": skills_installed(),
        "skills_used_60d": skills_used(),
        "claude_md_kb": [{"path": p, "kb": os.path.getsize(p) / 1024} for p in md if os.path.exists(p)],
        "subagent_model": env.get("CLAUDE_CODE_SUBAGENT_MODEL") or os.environ.get("CLAUDE_CODE_SUBAGENT_MODEL"),
    }


def main():
    d = collect()
    n = d["prompts"]
    print(f"prompts analysed: {n}")
    if n:
        print(f"median prompt length: {d['median_len']} chars")
        print(f"/model + /effort: {pct(d['model_effort_switches'], n)}")
        print(f"/clear: {d['clear']}   /compact: {d['compact']}")
        print(f'"make sure": {pct(d["make_sure"], n)}')
        print(f'"still" + "again": {pct(d["still_again"], n)}')
    print(f"skills and commands installed: {d['skills_installed']}")
    print(f"distinct skills used in last 60 days: {d['skills_used_60d']}")
    for md in d["claude_md_kb"]:
        print(f"{md['path']}: {md['kb']:.1f} KB")
    print(f"CLAUDE_CODE_SUBAGENT_MODEL: {d['subagent_model'] or 'unset'}")


if __name__ == "__main__":
    main()

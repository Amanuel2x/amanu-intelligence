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


def main():
    ps = prompts()
    n = len(ps)
    print(f"prompts analysed: {n}")
    if n:
        print(f"median prompt length: {int(statistics.median(len(p) for p in ps))} chars")
        print(f"/model + /effort: {pct(count(ps, r'^/(model|effort)'), n)}")
        print(f"/clear: {count(ps, r'^/clear')}   /compact: {count(ps, r'^/compact')}")
        print(f'"make sure": {pct(count(ps, r"make sure"), n)}')
        print(f'"still" + "again": {pct(count(ps, r"still") + count(ps, r"again"), n)}')
    installed = skills_installed()
    print(f"skills and commands installed: {installed}")
    print(f"distinct skills used in last 60 days: {skills_used()}")
    for path in [os.path.join(HOME, "CLAUDE.md"), "CLAUDE.md"]:
        if os.path.exists(path):
            print(f"{path}: {os.path.getsize(path) / 1024:.1f} KB")
    try:
        env = json.load(open(os.path.join(HOME, "settings.json"))).get("env", {})
    except (OSError, ValueError):
        env = {}
    sub = env.get("CLAUDE_CODE_SUBAGENT_MODEL") or os.environ.get("CLAUDE_CODE_SUBAGENT_MODEL")
    print(f"CLAUDE_CODE_SUBAGENT_MODEL: {sub or 'unset'}")


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Read-only usage audit for Claude Code. Prints counts only, never prompt text."""
import glob
import json
import os
import re
import statistics
import sys
import tempfile
import time
from collections import Counter
from datetime import date, datetime, timedelta

HOME = os.path.expanduser(os.environ.get("CLAUDE_CONFIG_DIR") or "~/.claude")
# Blocks and records Claude Code writes into the "user" role that nobody typed.
WRAPPERS = re.compile(r"<(system-reminder|artifact-view-context|artifact-content[\w-]*)\b[^>]*>.*?</\1[^>]*>", re.S)
INJECTED = (
    "<local-command-", "<bash-stdout", "<bash-stderr", "<task-notification", "<side-sessions-event", "[Request interrupted",
    "Another Claude session sent", "This session is being continued", "Base directory for this skill", "Caveat:",
)


def history():
    out = []
    try:
        with open(os.path.join(HOME, "history.jsonl"), errors="ignore") as f:
            for line in f:
                try:
                    record = json.loads(line)
                    if isinstance(record, dict):
                        out.append(record)
                except ValueError:
                    pass
    except OSError:
        pass
    return out


def typed(record):
    """The text the person typed for one transcript record, or None if they did not type it."""
    if record.get("type") != "user" or any(record.get(k) for k in ("isMeta", "isSidechain", "isCompactSummary", "hostSaysNotTyped")):
        return None
    if "toolUseResult" in record or record.get("entrypoint") == "sdk-cli":
        return None
    origin = record.get("origin")
    if (isinstance(origin, dict) and origin.get("kind") != "human") or record.get("turnOrigin") not in (None, "human") or record.get("promptSource") == "system":
        return None
    content = (record.get("message") or {}).get("content")
    if isinstance(content, list):
        blocks = [b for b in content if isinstance(b, dict)]
        if any(b.get("type") == "tool_result" for b in blocks):
            return None
        content = "\n".join(b.get("text", "") for b in blocks if b.get("type") == "text")
    if not isinstance(content, str):
        return None
    text = WRAPPERS.sub("", content).strip()
    command = re.search(r"<command-name>(.*?)</command-name>", text, re.S)
    if command and text.startswith("<command-"):  # history.jsonl stores these as "/name args"
        args = re.search(r"<command-args>(.*?)</command-args>", text, re.S)
        return f"/{command[1].strip().lstrip('/')} {args[1].strip() if args else ''}".strip()
    if text.startswith("<bash-input>"):
        return "!" + text[len("<bash-input>"):].split("</bash-input>")[0]
    return None if not text or text.startswith(INJECTED) else text


def transcripts():
    """Typed prompts from the session transcripts, in the shape of history.jsonl records."""
    seen = {}
    # */*.jsonl only: subagent transcripts sit in deeper folders and are not typed by anyone.
    for path in glob.glob(os.path.join(HOME, "projects", "*", "*.jsonl")):
        try:
            with open(path, errors="ignore") as f:
                for line in f:
                    if '"user"' not in line or '"tool_result"' in line:  # tool output is most of the bytes
                        continue
                    try:
                        record = json.loads(line)
                        text = typed(record)
                        if text is None:
                            continue
                        ms = datetime.fromisoformat(record["timestamp"].replace("Z", "+00:00")).timestamp() * 1000
                    except (ValueError, KeyError, AttributeError, TypeError):
                        continue
                    # a resumed or forked session copies earlier records into a new file
                    seen.setdefault((int(ms // 1000), text[:80]), {"display": text, "timestamp": ms, "sessionId": record.get("sessionId")})
        except OSError:
            pass
    return list(seen.values())


def prompts():
    """history.jsonl plus the transcript prompts it lacks. The desktop app writes only transcripts."""
    records = history()
    # The two files stamp one prompt a moment apart and may store pasted text differently, so match on
    # time (5 s) plus either the session or the first 80 chars. Each history record matches once.
    near = {}
    for i, r in enumerate(records):
        if isinstance(r.get("timestamp"), (int, float)):
            near.setdefault(int(r["timestamp"] // 5000), []).append(i)
    used, extra = set(), []
    for t in sorted(transcripts(), key=lambda r: r["timestamp"]):
        slot = int(t["timestamp"] // 5000)
        matches = [
            i for s in (slot - 1, slot, slot + 1) for i in near.get(s, [])
            if i not in used and abs(records[i]["timestamp"] - t["timestamp"]) <= 5000
            and ((t["sessionId"] and records[i].get("sessionId") == t["sessionId"]) or (records[i].get("display") or "")[:80].strip() == t["display"][:80].strip())
        ]
        if matches:
            used.add(min(matches, key=lambda i: abs(records[i]["timestamp"] - t["timestamp"])))
        else:
            extra.append(t)
    return records + extra


def by_day(records, days=84):
    """ISO date -> prompt count for the last `days` days (local time). Days with none are left out."""
    today = date.today()
    first = today - timedelta(days=days - 1)
    stamps = (r.get("timestamp") for r in records)  # milliseconds
    seen = Counter(datetime.fromtimestamp(t / 1000).date() for t in stamps if isinstance(t, (int, float)) and 0 < t < 4e12)
    return {d.isoformat(): n for d, n in sorted(seen.items()) if first <= d <= today}


def newest_day(records):
    """ISO date of the newest stamped record, or None. History can stop long before today."""
    stamps = [r["timestamp"] for r in records if isinstance(r.get("timestamp"), (int, float)) and 0 < r["timestamp"] < 4e12]
    return datetime.fromtimestamp(max(stamps) / 1000).date().isoformat() if stamps else None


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
    records = prompts()
    ps = [r.get("display") or "" for r in records]
    md = [os.path.join(HOME, "CLAUDE.md"), "CLAUDE.md"]
    try:
        env = json.load(open(os.path.join(HOME, "settings.json"))).get("env", {})
    except (OSError, ValueError):
        env = {}
    return {
        "prompts": len(ps),
        "by_day": by_day(records),
        "history_through": newest_day(records),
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


def self_check():
    global HOME
    at = time.time() - 3600

    def iso(t):
        return datetime.fromtimestamp(t).astimezone().isoformat()

    def turn(text, t, **more):
        return {"type": "user", "sessionId": "s", "timestamp": iso(t), "message": {"role": "user", "content": text}, **more}

    def seen(history_rows, transcript_rows):
        global HOME
        with tempfile.TemporaryDirectory() as HOME:
            os.makedirs(os.path.join(HOME, "projects", "p"))
            for name, rows in (("history.jsonl", history_rows), ("projects/p/s.jsonl", transcript_rows)):
                with open(os.path.join(HOME, name), "w") as f:
                    f.write("".join(json.dumps(r) + "\n" for r in rows))
            return [r["display"] for r in prompts()]

    old = HOME
    h = [{"display": "make sure", "timestamp": at * 1000, "sessionId": "s"}]
    assert seen(h, []) == ["make sure"]
    assert seen([], [turn("make sure", at), turn("<system-reminder>x</system-reminder>\nagain", at + 60)]) == ["make sure", "again"]
    assert seen(h, [turn("make sure", at + 1.2), turn("still", at + 60)]) == ["make sure", "still"]
    assert seen([], [turn("twice", at), turn("twice", at)]) == ["twice"]
    assert seen([], [
        turn([{"type": "tool_result", "content": "still"}], at), turn("x", at, toolUseResult={}), turn("x", at, isSidechain=True),
        turn("x", at, isCompactSummary=True), turn("x", at, isMeta=True), turn("x", at, origin={"kind": "task-notification"}),
        turn("<local-command-stdout>x</local-command-stdout>", at), turn("<system-reminder>hook</system-reminder>", at),
    ]) == []
    assert seen([], [turn("<command-name>/model</command-name>\n<command-args>x</command-args>", at)]) == ["/model x"]
    HOME = old
    print("audit self-check OK — history, transcripts, overlap deduped, injected records ignored")


def main():
    if "--self-check" in sys.argv:
        return self_check()
    d = collect()
    if "--json" in sys.argv:
        return print(json.dumps(d))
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

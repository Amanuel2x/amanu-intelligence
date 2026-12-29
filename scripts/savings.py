#!/usr/bin/env python3
"""What routing work to cheaper models saved, read from your own Claude Code session logs.

  python3 scripts/savings.py                 # this project, last 30 days
  python3 scripts/savings.py --all --days 7  # every project on this machine
  python3 scripts/savings.py --json

For each subagent reply it takes the token counts Claude Code logged and prices them twice.
Once at the model that ran, once at the model the main session was using at that moment.
The difference is the saving. A subagent on a pricier model counts against it.

It is an estimate. It assumes the main model would have used the same tokens, and it uses
API list prices, so on a subscription read it as usage and not as money back.
Prints totals only, unless you add --recent, which lists the latest jobs and recall searches
by their short description. Sends nothing anywhere.
"""
import argparse
import bisect
import glob
import json
import os
import re
import sys
import tempfile
from collections import defaultdict
from datetime import datetime, timedelta, timezone

PRICES_AS_OF = "2026-12-28"  # https://platform.claude.com/docs/en/about-claude/pricing
# USD per million tokens: input, cache read, output. Cache writes are 1.25x (5 min) and 2x (1 hour) input.
PRICES = {
    "fable-5-2": (8, 0.20, 40), "mythos-5-2": (8, 0.20, 40),
    "fable-5-1": (10, 0.25, 50), "mythos-5-1": (10, 0.25, 50),
    "fable-5": (10, 1, 50), "mythos-5": (10, 1, 50),
    "opus-5-6": (4, 0.20, 20), "opus-5-5": (4, 0.20, 20), "opus-5": (5, 0.50, 25),
    "opus-4-8": (5, 0.50, 25), "opus-4-7": (5, 0.50, 25), "opus-4-6": (5, 0.50, 25), "opus-4-5": (5, 0.50, 25),
    "sonnet-5-6": (2, 0.10, 10), "sonnet-5-5": (2, 0.10, 10), "sonnet-5": (2, 0.20, 10),
    "sonnet-4-6": (3, 0.30, 15), "sonnet-4-5": (3, 0.30, 15),
    "haiku-5-5": (0.10, 0.01, 0.50), "haiku-4-5": (1, 0.10, 5),
}
LONG_HAIKU = (0.50, 0.05, 2.50)  # haiku-5-5 when the prompt is over 100,000 tokens


def family(model):
    """claude-haiku-4-5-20251001 -> haiku-4-5, or None when there is no price for it."""
    name = re.sub(r"(-\d{8})?(\[1m\])?$", "", (model or "").replace("claude-", "", 1))
    return name if name in PRICES else None


def cost(model, u):
    """Dollars for one reply's usage at `model`'s list price."""
    n = lambda k, d=u: (d or {}).get(k) or 0  # noqa: E731
    fresh, read, write, out = n("input_tokens"), n("cache_read_input_tokens"), n("cache_creation_input_tokens"), n("output_tokens")
    hour = min(n("ephemeral_1h_input_tokens", u.get("cache_creation")), write)
    long = model == "haiku-5-5" and fresh + read + write > 100_000
    p_in, p_read, p_out = LONG_HAIKU if long else PRICES[model]
    return (fresh * p_in + read * p_read + (write - hour) * p_in * 1.25 + hour * p_in * 2 + out * p_out) / 1e6


SEARCH = re.compile(r"(?:^|&&|;)\s*(?:git grep|grep|rg|find)\s")


def lookup(name, given, root=""):
    """recall, grep, read or None. The same split as describe() in hooks/panel.tsx."""
    command = str(given.get("command")) if name == "Bash" else ""
    if name.endswith("__recall") or re.search(r"""recall\.py["']?\s+query\s""", command):
        return "recall"
    if name in ("Grep", "Glob") or SEARCH.search(command):
        # a search of some other folder is not one the project index could have answered
        paths = [str(given.get("path") or "")] if name != "Bash" else re.findall(r"(?<=\s)[\"']?([~/][^\s\"';|&)]*)", re.sub(r"([\"'])(?![~/])(?:(?!\1).)*\1", " ", command))
        paths = [os.path.expanduser(p) for p in paths if p[:1] in ("~", "/") and not p.startswith("/dev/")]
        if root and paths and not any((p.rstrip("/") + "/").startswith(root.rstrip("/") + "/") for p in paths):
            return None
        return "grep"
    return "read" if name == "Read" else None


def outputs(path, since):
    """id -> (time, kind, tokens) of every finished call, kind as lookup() names it, and the size of the last answer.
    Four characters a token."""
    asked, out, said = {}, {}, ""
    try:
        with open(path, errors="ignore") as f:
            for line in f:
                if '"type":"text"' in line and '"assistant"' in line:
                    said = line
                if '"tool_use"' not in line and '"tool_result"' not in line:
                    continue
                try:
                    r = json.loads(line)
                    when = datetime.fromisoformat(r["timestamp"].replace("Z", "+00:00"))
                    for b in r["message"]["content"]:
                        if b.get("type") == "tool_use":
                            asked[b["id"]] = lookup(b["name"], b.get("input") or {}, r.get("cwd") or "")
                        elif b.get("type") == "tool_result" and b.get("tool_use_id") in asked and when >= since:
                            body = b.get("content") or ""
                            size = len(body) if isinstance(body, str) else sum(len(x.get("text") or "") for x in body)
                            text = body if isinstance(body, str) else "".join(x.get("text") or "" for x in body)
                            kind = "recall" if text.startswith("Answered from the project index") else asked[b["tool_use_id"]]
                            out[b["tool_use_id"]] = (when, kind, size / 4)
                except (ValueError, KeyError, TypeError, AttributeError):
                    continue
    except OSError:
        pass
    try:
        report = sum(len(b.get("text") or "") for b in json.loads(said)["message"]["content"]) / 4
    except (ValueError, KeyError, TypeError, AttributeError):
        report = 0
    return out, report


def tallied(done):
    return {kind: {"n": sum(d[1] == kind for d in done), "tokens": round(sum(d[2] for d in done if d[1] == kind))}
            for kind in ("recall", "grep", "read")}


def curve(spent, count=60):
    """[ms, paid so far, main-model price so far] at up to count even steps in time."""
    if len(spent) < 2:
        return []
    spent = sorted(spent)
    first, last = spent[0][0].timestamp(), spent[-1][0].timestamp()
    out, paid, would, i = [], 0.0, 0.0, 0
    for step in range(count + 1):
        at = first + (last - first) * step / count
        while i < len(spent) and (spent[i][0].timestamp() <= at or step == count):
            paid, would, i = paid + spent[i][1], would + spent[i][2], i + 1
        out.append([round(at * 1000), round(paid, 4), round(would, 4)])
    return out


def note_calls(record, when, calls):
    """Adds the jobs handed off and recall searches in one record to calls, by id, so a copied session adds none twice."""
    for b in record["message"].get("content") or []:
        if not isinstance(b, dict) or b.get("type") != "tool_use" or not isinstance(b.get("input"), dict):
            continue
        name, given = b.get("name") or "", b["input"]
        if name in ("Agent", "Task"):
            row = ("job", str(given.get("subagent_type") or "agent").split(":")[-1], given.get("description"))
        elif name.endswith("__recall"):
            row = ("search", "recall", (given.get("questions") or [""])[0])
        elif name == "Bash" and (asked := re.search(r"""recall\.py["']?\s+query\s+(?:.*?)(["'])(.+?)\1""", str(given.get("command")))):
            row = ("search", "recall", asked[2])
        else:
            continue
        calls[b.get("id")] = (when, row[0], row[1], " ".join(str(row[2] or "").split())[:160])


def replies(path, since, calls, start):
    """id -> (time, model, usage, agent). One reply spans several records and only the last has its full output count."""
    out = {}
    try:
        with open(path, errors="ignore") as f:
            for line in f:
                if '"usage"' not in line:
                    continue
                try:
                    r = json.loads(line)
                    m = r["message"]
                    if r["type"] != "assistant" or m["model"] == "<synthetic>" or not isinstance(m["usage"], dict):
                        continue
                    when = datetime.fromisoformat(r["timestamp"].replace("Z", "+00:00"))
                    if when >= start:
                        note_calls(r, when, calls)
                    old = out.get(m["id"])
                    if old is None or (m["usage"].get("output_tokens") or 0) >= (old[2].get("output_tokens") or 0):
                        out[m["id"]] = (when, m["model"], m["usage"], r.get("attributionAgent") or "other")
                except (ValueError, KeyError, TypeError, AttributeError):
                    continue
    except OSError:
        pass
    return {k: v for k, v in out.items() if v[0] >= since}


def measure(folders, days=30, recent=0, session=""):
    calls = {}
    since = datetime.now(timezone.utc) - timedelta(days=days)
    seen = set()  # a forked or resumed session copies earlier replies into its own file
    total = defaultdict(float)
    by_agent = defaultdict(lambda: defaultdict(float))
    by_pair = defaultdict(lambda: defaultdict(float))
    unpriced = defaultdict(int)
    spent, done, ours_at = [], {}, []
    mine = {"paid": 0.0, "would": 0.0, "replies": 0, "kept": 0, "jobs": 0, "lookups": tallied([])}
    for folder in folders:
        for main_path in sorted(glob.glob(os.path.join(glob.escape(folder), "*.jsonl"))):
            main = replies(main_path, datetime.min.replace(tzinfo=timezone.utc), calls, since)
            line = sorted((w, family(m)) for w, m, _, _ in main.values() if family(m))
            times = [w for w, _ in line]
            for mid, (when, model, usage, _) in main.items():
                if mid in seen or when < since:
                    continue
                seen.add(mid)
                if family(model):
                    price = cost(family(model), usage)
                    total["main"] += price
                    spent.append((when, price, price))
                else:
                    unpriced[model] += 1
            is_mine = bool(session) and os.path.basename(main_path) == f"{session}.jsonl"
            here, _ = outputs(main_path, since)
            subs = os.path.join(glob.escape(main_path[:-len(".jsonl")]), "subagents", "**", "*.jsonl")
            for sub in sorted(glob.glob(subs, recursive=True)):
                theirs, report = outputs(sub, since)
                here.update(theirs)
                if is_mine:
                    mine["jobs"] += 1
                    mine["kept"] += round(sum(t for _, _, t in theirs.values()) - report)
                for mid, (when, model, usage, agent) in replies(sub, since, calls, since).items():
                    if agent.startswith("amanu-intelligence:"):
                        ours_at.append(when)
                    if mid in seen:
                        continue
                    seen.add(mid)
                    ran = family(model)
                    if not ran or not line:
                        unpriced[model if not ran else "no main model"] += 1
                        continue
                    base = line[max(bisect.bisect_right(times, when) - 1, 0)][1]
                    paid, would = cost(ran, usage), cost(base, usage)
                    spent.append((when, paid, would))
                    if is_mine:
                        mine["paid"], mine["would"], mine["replies"] = mine["paid"] + paid, mine["would"] + would, mine["replies"] + 1
                    for row in (total, by_agent[agent], by_pair[f"{base} -> {ran}"]):
                        row["replies"] += 1
                        row["paid"] += paid
                        row["would"] += would
            done.update(here)
            if is_mine:
                mine["lookups"] = tallied(here.values())
    ours_at += [d[0] for d in done.values() if d[1] == "recall"]
    saved = total["would"] - total["paid"]
    baseline = total["main"] + total["would"]
    latest = sorted(calls.values(), reverse=True)
    of = lambda kind: [c for c in latest if c[1] == kind]  # noqa: E731
    ours = [v for k, v in by_agent.items() if k.startswith("amanu-intelligence:")]
    return {
        "days": days, "prices_as_of": PRICES_AS_OF, "main_usd": total["main"], "subagent_usd": total["paid"],
        "subagent_at_main_model_usd": total["would"], "saved_usd": saved, "subagent_replies": int(total["replies"]),
        "saved_pct_of_subagents": 100 * saved / total["would"] if total["would"] else 0,
        "saved_pct_of_total": 100 * saved / baseline if baseline else 0,
        "saved_by_this_plugins_agents_usd": sum(v["would"] - v["paid"] for v in ours),
        "by_agent": {k: dict(v) for k, v in by_agent.items()}, "by_route": {k: dict(v) for k, v in by_pair.items()},
        "points": curve(spent), "started": round(min(ours_at).timestamp() * 1000) if ours_at else None,
        "lookups": tallied(done.values()), "session": mine,
        "prices": {**PRICES, "haiku-5-5 long": LONG_HAIKU},
        "unpriced_replies": dict(unpriced), "jobs": len(of("job")), "searches": len(of("search")),
        "recent": {kind: [{"at": int(w.timestamp() * 1000), "name": n, "detail": d} for w, _, n, d in of(kind)[:recent]]
                   for kind in ("job", "search")},
    }


def home():
    return os.path.expanduser(os.environ.get("CLAUDE_CONFIG_DIR") or "~/.claude")


def show(d, where):
    print(f"{where}, last {d['days']} days, list prices of {d['prices_as_of']}")
    if not d["subagent_replies"]:
        print("no subagent work found, so there is nothing to compare")
        return
    print(f"subagents cost ${d['subagent_usd']:.2f}. The same tokens on the main model would be ${d['subagent_at_main_model_usd']:.2f}")
    print(f"saved ${d['saved_usd']:.2f}: {d['saved_pct_of_subagents']:.0f}% of subagent work, {d['saved_pct_of_total']:.0f}% of everything")
    print(f"of that, ${d['saved_by_this_plugins_agents_usd']:.2f} came from this plugin's scout and builder")
    for title, rows in (("route (main -> ran)", d["by_route"]), ("agent", d["by_agent"])):
        print(f"\n{title:<34}{'replies':>8}{'paid':>10}{'saved':>10}")
        for k, v in sorted(rows.items(), key=lambda x: x[1]["paid"] - x[1]["would"])[:12]:
            print(f"{k[:33]:<34}{int(v['replies']):>8}{v['paid']:>10.2f}{v['would'] - v['paid']:>10.2f}")
    if d["unpriced_replies"]:
        print(f"\nleft out, no price known: {sum(d['unpriced_replies'].values())} replies")
    print("\nEstimate. It assumes the main model would have used the same tokens.")


def self_check():
    def rec(mid, model, out, minute, agent=None, **usage):
        when = (datetime.now(timezone.utc) - timedelta(hours=2) + timedelta(minutes=minute)).isoformat()
        return {"type": "assistant", "timestamp": when, "attributionAgent": agent,
                "message": {"id": mid, "model": model, "usage": {"output_tokens": out, **usage}}}

    assert family("claude-haiku-4-5-20251001") == "haiku-4-5" and family("claude-opus-5-6[1m]") == "opus-5-6"
    assert family("gpt-x") is None and family(None) is None
    m = 1_000_000
    assert cost("opus-5-6", {"input_tokens": m, "output_tokens": m}) == 24
    assert abs(cost("opus-5-6", {"cache_read_input_tokens": m, "cache_creation_input_tokens": 2 * m,
                                 "cache_creation": {"ephemeral_1h_input_tokens": m}}) - (0.2 + 5 + 8)) < 1e-9
    assert cost("haiku-5-5", {"output_tokens": m}) == 0.5 and cost("haiku-5-5", {"input_tokens": 200_000}) == 0.1
    with tempfile.TemporaryDirectory() as d:
        os.makedirs(os.path.join(d, "s", "subagents", "workflows", "w"))

        def put(rel, rows):
            with open(os.path.join(d, rel), "w") as f:
                f.write("not json\n" + "".join(json.dumps(r) + "\n" for r in rows))

        put("s.jsonl", [rec("m1", "claude-opus-5-6", m, 0), rec("m2", "claude-fable-5-2", 0, 10)])
        put("s/subagents/a.jsonl", [
            rec("a1", "claude-sonnet-5-6", 5, 1, "amanu-intelligence:builder"),
            rec("a1", "claude-sonnet-5-6", m, 1, "amanu-intelligence:builder"),  # same reply, final count
            rec("a2", "claude-sonnet-5-6", m, 11),  # main had moved to fable
            rec("a3", "mystery", m, 11),
        ])
        def used(mid, minute, *blocks):
            r = rec(mid, "claude-opus-5-6", 0, minute)
            r["message"]["content"] = [{"type": "tool_use", "id": i, "name": n, "input": g} for i, n, g in blocks]
            return r
        job = ("t1", "Agent", {"subagent_type": "x:scout", "description": "Find it"})
        put("c.jsonl", [used("c1", 3, job, ("t2", "mcp__amanu-intelligence__recall", {"questions": ["where is x", "y"]}))])
        put("fork.jsonl", [used("c1", 3, job), used("c2", 4, ("t3", "Bash", {"command": 'python3 amanu/recall.py query "daily cap" --root .'}),
                                                    ("t4", "Bash", {"command": "ls"}))])
        put("s/subagents/workflows/w/b.jsonl", [rec("a1", "claude-sonnet-5-6", m, 1), rec("b1", "claude-fable-5-2", m, 2)])
        r = measure([d], recent=1)
    # a1: 20 vs 10, a2: 40 vs 10, b1: 20 vs 40 (a pricier subagent counts against the saving)
    assert (r["subagent_usd"], r["subagent_at_main_model_usd"], r["saved_usd"]) == (60, 80, 20), r
    assert r["main_usd"] == 20 and r["saved_pct_of_total"] == 20 and r["saved_by_this_plugins_agents_usd"] == 10, r
    assert r["unpriced_replies"] == {"mystery": 1}, r
    assert (r["jobs"], r["searches"]) == (1, 2), "a forked session counts once"
    assert [(c["name"], c["detail"]) for c in r["recent"]["job"] + r["recent"]["search"]] == [("scout", "Find it"), ("recall", "daily cap")], r
    with tempfile.TemporaryDirectory() as d:
        assert measure([d])["saved_usd"] == 0
    now = datetime.now(timezone.utc)
    line = curve([(now, 1, 4), (now - timedelta(hours=1), 2, 2)], 10)
    assert len(line) == 11 and line[0][1:] == [2, 2] and line[5][1:] == [2, 2] and line[-1][1:] == [3, 6] and not curve([]), line
    assert [lookup(*x) for x in (("Bash", {"command": "ls | grep x"}), ("Bash", {"command": "cd a && rg x"}), ("Read", {}), ("mcp__a__recall", {}))] == [None, "grep", "read", "recall"]
    assert lookup("Bash", {"command": "grep -n x /b/c.ts"}, "/a") is None and lookup("Bash", {"command": "cd /a/b && grep -rn x ."}, "/a") == "grep"
    with tempfile.TemporaryDirectory() as d:
        log = os.path.join(d, "a.jsonl")
        at = now.isoformat()
        with open(log, "w") as f:
            for role, content in (("assistant", [{"type": "tool_use", "id": "1", "name": "Grep", "input": {}}]),
                                  ("user", [{"type": "tool_result", "tool_use_id": "1", "content": [{"type": "text", "text": "x" * 40}]}]),
                                  ("assistant", [{"type": "text", "text": "y" * 8}])):
                f.write(json.dumps({"type": role, "timestamp": at, "message": {"content": content}}, separators=(",", ":")) + "\n")
        found, report = outputs(log, now - timedelta(days=1))
        assert tallied(found.values())["grep"] == {"n": 1, "tokens": 10} and report == 2, (found, report)
    print("savings self-check OK — prices, cache tiers, duplicates, model switches, losses, unknown models, jobs and searches")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--project", default=".", help="project folder (default: this one)")
    ap.add_argument("--all", action="store_true", help="every project on this machine")
    ap.add_argument("--days", type=int, default=30)
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--recent", type=int, default=0, metavar="N", help="with --json, list the latest N jobs and searches")
    ap.add_argument("--session", default="", metavar="ID", help="with --json, total one session on its own too")
    ap.add_argument("--self-check", action="store_true")
    a = ap.parse_args()
    if a.self_check:
        return self_check()
    root = os.path.join(home(), "projects")
    if a.all:
        folders, where = sorted(glob.glob(os.path.join(glob.escape(root), "*"))), "every project"
    else:
        path = os.path.realpath(os.path.expanduser(a.project))
        folders, where = [os.path.join(root, re.sub(r"[^A-Za-z0-9]", "-", path))], os.path.basename(path)
    d = measure(folders, a.days, a.recent, a.session)
    print(json.dumps(d, indent=2)) if a.json else show(d, where)


if __name__ == "__main__":
    sys.exit(main())

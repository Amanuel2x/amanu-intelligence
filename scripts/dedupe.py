#!/usr/bin/env python3
"""Find skills you have twice: here in this plugin, and in ~/.claude or another plugin.

  python3 dedupe.py [--json] [--config-dir DIR]     report only, changes nothing
  python3 dedupe.py --apply                         disable plugins that are fully covered
  python3 dedupe.py --self-check

The only change it can make is `claude plugin disable <plugin>@<marketplace>`, and only
for a plugin whose every skill is here and that brings nothing else. It never edits or
deletes a file.
"""
import argparse
import difflib
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
NEAR = 0.9
# parts of a plugin that disabling it would take away and that we do not replace
PARTS = ("agents", "hooks", ".mcp.json", ".lsp.json", "output-styles", "monitors", "bin")


def _text(path: Path) -> str:
    try:
        return path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return ""


def _json(path: Path) -> dict:
    try:
        data = json.loads(_text(path))
        return data if isinstance(data, dict) else {}
    except ValueError:
        return {}


def _skills(base: Path) -> dict[str, list[Path]]:
    """name -> files, from base/skills/*/SKILL.md and base/commands/*.md."""
    out: dict[str, list[Path]] = {}
    for p in sorted(base.glob("skills/*/SKILL.md")):
        out.setdefault(p.parent.name, []).append(p)
    for p in sorted(base.glob("commands/*.md")):
        out.setdefault(p.stem, []).append(p)
    return out


def _body(path: Path) -> list[str]:
    """Lines without frontmatter, blank lines or surrounding space."""
    text = re.sub(r"\A\ufeff?---\r?\n.*?\r?\n---[ \t]*\r?\n", "", _text(path), flags=re.S)
    return [" ".join(x.split()) for x in text.splitlines() if x.strip()]


def classify(theirs: Path, ours: list[Path]) -> str:
    # ponytail: compares the skill file only, not the scripts or references next to it
    a, best = _body(theirs), "diverged"
    for path in ours:
        b = _body(path)
        if "".join("".join(a).split()) == "".join("".join(b).split()):
            return "identical"
        if difflib.SequenceMatcher(None, a, b, autojunk=False).ratio() >= NEAR:
            best = "near"
    return best


def _version(path: Path):
    return [int(n) for n in re.findall(r"\d+", path.name)], path.stat().st_mtime


def _extras(base: Path) -> list[str]:
    manifest = _json(base / ".claude-plugin" / "plugin.json")
    found = [p for p in PARTS if (base / p).is_file() or ((base / p).is_dir() and any((base / p).iterdir()))]
    for key, part in (("hooks", "hooks"), ("mcpServers", ".mcp.json"), ("agents", "agents"), ("lspServers", ".lsp.json")):
        if manifest.get(key) and part not in found:
            found.append(part)
    for key in ("skills", "commands"):  # declared somewhere we do not scan
        declared = manifest.get(key)
        if declared and str(declared).strip("./") != key:
            found.append(f"custom {key} paths")
    return found


def _report(source: str, kind: str, theirs: dict, ours: dict, extras: list[str]) -> dict:
    dup, missing = {}, []
    for name, files in theirs.items():
        if name not in ours:
            missing.append(name)
            continue
        grades = [classify(f, ours[name]) for f in files]
        dup[name] = next((g for g in ("diverged", "near") if g in grades), "identical")
    covered = [n for n, g in dup.items() if g != "diverged"]
    if theirs and len(covered) == len(theirs) and not extras:
        verdict = "fully covered"
    elif theirs and len(covered) * 2 >= len(theirs):
        verdict = "mostly covered"
    else:
        verdict = "keep"
    lost = [*extras]
    if missing:
        lost.append(f"{len(missing)} skills not here")
    if len(dup) > len(covered):
        lost.append(f"{len(dup) - len(covered)} skills that differ from ours")
    return {"source": source, "kind": kind, "duplicated": len(dup), "not_here": len(missing),
            "verdict": verdict, "lost": lost, "skills": dup}


def scan(config: Path, root: Path = ROOT) -> list[dict]:
    """One report per other source of skills: your personal folder and each enabled plugin."""
    ours = _skills(root)
    me = _json(root / ".claude-plugin" / "plugin.json").get("name", "amanu-intelligence")
    enabled = _json(config / "settings.json").get("enabledPlugins")
    enabled = enabled if isinstance(enabled, dict) else {}
    reports = []
    personal = {p.parent.name: [p] for p in sorted(config.glob("skills/*/SKILL.md"))
                if root not in p.resolve().parents}
    if personal:
        reports.append(_report("personal", "personal", personal, ours, []))
    for plugin in sorted(config.glob("plugins/cache/*/*")):
        spec = f"{plugin.name}@{plugin.parent.name}"
        if not plugin.is_dir() or plugin.name == me or enabled.get(spec) is False:
            continue
        versions = [v for v in plugin.iterdir() if v.is_dir()]
        if not versions:
            continue
        base = max(versions, key=_version)
        if base.resolve() == root:
            continue
        report = _report(spec, "plugin", _skills(base), ours, _extras(base))
        if report["duplicated"]:
            reports.append(report)
    return reports


def _run(config: Path):
    def run(cmd: list[str]) -> bool:
        try:
            return subprocess.run(cmd, env={**os.environ, "CLAUDE_CONFIG_DIR": str(config)}, timeout=120).returncode == 0
        except (OSError, subprocess.TimeoutExpired):
            return False
    return run


def apply(reports: list[dict], run) -> int:
    """Disable fully covered plugins. Returns how many commands failed."""
    targets = [r["source"] for r in reports if r["kind"] == "plugin" and r["verdict"] == "fully covered"]
    failed = 0
    if not targets:
        print("Nothing to disable. No plugin is fully covered.")
    for spec in targets:
        cmd = ["claude", "plugin", "disable", spec]
        print("+ " + " ".join(cmd), flush=True)
        if run(cmd):
            print(f"  undo with: claude plugin enable {spec}")
        else:
            failed += 1
            print("  failed, nothing changed for this plugin")
    return failed


def render(reports: list[dict]) -> str:
    if not reports:
        return "No duplicate skills found."
    lines = []
    for r in reports:
        lines.append(f"{r['source']}: {r['verdict']} ({r['duplicated']} duplicated, {r['not_here']} not here)")
        if r["kind"] == "plugin" and r["lost"]:
            lines.append(f"  disabling it would lose: {', '.join(r['lost'])}")
        if r["kind"] == "personal":
            same = sorted(n for n, g in r["skills"].items() if g != "diverged")
            edited = sorted(n for n, g in r["skills"].items() if g == "diverged")
            if same:
                lines.append(f"  same as ours, you can move these folders aside: {', '.join(same)}")
            if edited:
                lines.append(f"  your own edits, keep these: {', '.join(edited)}")
    return "\n".join(lines)


def _self_check() -> None:
    body = "# Title\n\n" + "".join(f"step {i}\n" for i in range(40))

    def put(path: Path, text: str) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding="utf-8")

    def snapshot(base: Path):
        return {p.relative_to(base).as_posix(): p.read_bytes() for p in base.rglob("*") if p.is_file()}

    with tempfile.TemporaryDirectory() as d:
        d = Path(d).resolve()
        root, cfg, empty = d / "me", d / "cfg", d / "empty"
        empty.mkdir()
        for name in ("alpha", "beta", "gamma"):
            put(root / "skills" / name / "SKILL.md", f"---\nname: {name}\n---\n{body}")
        cache = cfg / "plugins" / "cache" / "market"
        put(cache / "same/1.0.0/skills/alpha/SKILL.md", "stale old version\n")
        put(cache / "same/1.10.0/skills/alpha/SKILL.md", f"---\nname: other\n---\n{body}\n\n")
        put(cache / "same/1.10.0/commands/beta.md", body + "one more line\n")
        put(cache / "extra/1.0.0/skills/alpha/SKILL.md", body)
        put(cache / "extra/1.0.0/agents/reviewer.md", "an agent\n")
        put(cache / "off/1.0.0/skills/alpha/SKILL.md", body)
        put(cache / "amanu-intelligence/9.9.9/skills/alpha/SKILL.md", body)
        put(cfg / "settings.json", json.dumps({"enabledPlugins": {"off@market": False}}))
        put(cfg / "skills/gamma/SKILL.md", "# my own gamma\nrewritten by me\n")
        put(cfg / "skills/mine/SKILL.md", body)

        before = snapshot(cfg)
        reports = {r["source"]: r for r in scan(cfg, root)}
        assert set(reports) == {"personal", "same@market", "extra@market"}, reports
        assert reports["same@market"]["skills"] == {"alpha": "identical", "beta": "near"}, reports
        assert reports["same@market"]["verdict"] == "fully covered"
        assert reports["extra@market"]["verdict"] == "mostly covered" and "agents" in reports["extra@market"]["lost"]
        assert reports["personal"]["skills"] == {"gamma": "diverged"} and reports["personal"]["not_here"] == 1
        assert "keep these: gamma" in render(list(reports.values()))
        assert snapshot(cfg) == before, "scan must not change files"

        calls = []
        assert apply(list(reports.values()), lambda cmd: calls.append(cmd) or True) == 0
        assert calls == [["claude", "plugin", "disable", "same@market"]], calls
        assert snapshot(cfg) == before, "apply only runs the command"
        assert scan(empty, root) == [] and render([]) == "No duplicate skills found."
    print("dedupe self-check OK — identical, near and diverged, newest version, extras block disabling, "
          "disabled and own plugin skipped, personal skills listed only, no file changes")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--json", action="store_true")
    ap.add_argument("--apply", action="store_true")
    ap.add_argument("--config-dir")
    ap.add_argument("--self-check", action="store_true")
    a = ap.parse_args()
    if a.self_check:
        _self_check()
        return 0
    config = Path(a.config_dir or os.environ.get("CLAUDE_CONFIG_DIR") or "~/.claude").expanduser().resolve()
    reports = scan(config)
    print(json.dumps(reports) if a.json else render(reports), flush=True)
    return 1 if a.apply and apply(reports, _run(config)) else 0


if __name__ == "__main__":
    raise SystemExit(main())

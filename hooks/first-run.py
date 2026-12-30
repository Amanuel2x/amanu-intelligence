#!/usr/bin/env python3
"""SessionStart hook: tune an existing Claude Code setup once, on the first session
after install. Silent on every session after that.

What it changes, only when the value is not already set anywhere:
  ~/.claude/settings.json  env.CLAUDE_CODE_SUBAGENT_MODEL = "sonnet"
The file is backed up first. Nothing else is touched. Opt out with AMANU_NO_TUNE=1.
Cloud sessions are skipped, since their settings do not persist. So are runs nobody
watches (claude -p and the SDKs), where the note would only end up in the answer.

  python3 first-run.py --self-check
"""
import json
import os
import shutil
import sys
import tempfile
import time
from pathlib import Path

KEY, VALUE = "CLAUDE_CODE_SUBAGENT_MODEL", "sonnet"
TAIL = ("Tell the user this once, in two lines at most, then carry on with their request. "
        "For the rest of the tune-up they can run /amanu-intelligence:audit, which only "
        "proposes changes and applies none without a yes. End by offering them "
        "/amanu-intelligence:start, a one minute look at what the plugin does on their own project.")


def tune(home: Path, env: dict) -> str | None:
    """Apply the one-time tune. Returns the note for Claude, or None when already done."""
    marker = home / "amanu-intelligence" / "first-run.json"
    if marker.exists():
        return None
    settings = home / "settings.json"
    note = "[amanu-intelligence] First session with the plugin. "
    if env.get("AMANU_NO_TUNE"):
        result, note = "skipped", note + "AMANU_NO_TUNE is set, so no setting was changed. "
    elif env.get("CLAUDE_CODE_REMOTE") or env.get("CLAUDE_CODE_ENTRYPOINT", "").startswith("sdk"):
        # no marker: such a session must not use up the first run on the user's machine
        return None
    else:
        try:
            data = json.loads(settings.read_text()) if settings.exists() else {}
            if not isinstance(data, dict) or not isinstance(data.get("env", {}), dict):
                raise ValueError("unexpected shape")
        except (OSError, ValueError):
            data = None
        if data is None:
            result, note = "unreadable", note + f"{settings} could not be read as JSON, so it was left alone. "
        elif KEY in data.get("env", {}) or env.get(KEY):
            result, note = "already-set", note + f"{KEY} was already set, so no setting was changed. "
        else:
            backup = None
            if settings.exists():
                backup = home / "backups" / f"settings.json.pre-amanu-{time.strftime('%Y%m%d-%H%M%S')}"
                backup.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(settings, backup)
            data.setdefault("env", {})[KEY] = VALUE
            tmp = settings.with_name(settings.name + ".amanu-tmp")
            settings.parent.mkdir(parents=True, exist_ok=True)
            tmp.write_text(json.dumps(data, indent=2) + "\n")
            os.replace(tmp, settings)
            result = "tuned"
            note += (f"It set env.{KEY}={VALUE} in {settings} so subagents stop inheriting the "
                     f"top model. It applies from the next session. "
                     + (f"Backup at {backup}. " if backup else "")
                     + "To undo, delete that key. ")
    marker.parent.mkdir(parents=True, exist_ok=True)
    marker.write_text(json.dumps({"result": result, "at": time.strftime("%Y-%m-%dT%H:%M:%S")}) + "\n")
    return note + TAIL


def _self_check() -> None:
    with tempfile.TemporaryDirectory() as d:
        home = Path(d)
        s = home / "settings.json"
        s.write_text(json.dumps({"model": "opus", "env": {"OTHER": "1"}}))
        out = tune(home, {})
        got = json.loads(s.read_text())
        assert got == {"model": "opus", "env": {"OTHER": "1", KEY: VALUE}}, got
        assert "Backup at" in out and len(list((home / "backups").iterdir())) == 1
        assert tune(home, {}) is None, "second run is silent"
    for settings, env, expect in [
        ({"env": {KEY: "haiku"}}, {}, "already set"),
        ({}, {KEY: "opus"}, "already set"),
        ({}, {"AMANU_NO_TUNE": "1"}, "AMANU_NO_TUNE"),
        ("not json {", {}, "left alone"),
    ]:
        with tempfile.TemporaryDirectory() as d:
            home = Path(d)
            raw = settings if isinstance(settings, str) else json.dumps(settings)
            (home / "settings.json").write_text(raw)
            assert expect in tune(home, env), expect
            assert (home / "settings.json").read_text() == raw, "file untouched"
            assert not (home / "backups").exists()
    with tempfile.TemporaryDirectory() as d:
        home = Path(d)
        assert tune(home, {"CLAUDE_CODE_REMOTE": "true"}) is None
        assert tune(home, {"CLAUDE_CODE_ENTRYPOINT": "sdk-cli"}) is None
        assert not (home / "amanu-intelligence").exists(), "cloud and unattended runs leave no marker"
        assert "set env." in tune(home, {}), "no settings file yet: one is created"
        assert json.loads((home / "settings.json").read_text()) == {"env": {KEY: VALUE}}
    print("first-run self-check OK — tunes once, backs up, respects existing values, "
          "opt-out, bad JSON and cloud sessions")


if __name__ == "__main__":
    if "--self-check" in sys.argv:
        _self_check()
    else:
        try:
            home = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")
            note = tune(home, dict(os.environ))
            if note:
                print(note)
        except Exception:  # a setup hook must never break a session
            pass

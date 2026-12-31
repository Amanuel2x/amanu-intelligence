#!/usr/bin/env python3
"""SessionStart hook: one note on the first session after install. Silent after that.

It changes no setting. It writes one marker, <claude home>/amanu-intelligence/first-run.json.
Cloud sessions are skipped, since the marker would not last. So are runs nobody watches
(claude -p and the SDKs), where the note would only end up in the answer.

  python3 first-run.py --self-check
"""
import json
import os
import sys
import tempfile
import time
from pathlib import Path

NOTE = ("[amanu-intelligence] First session with the plugin. It changed no setting and no project file. "
        "Tell the user this once, in two lines at most, then carry on with their request. "
        "/amanu-intelligence:start is a one minute look at what it does on their own project. "
        "Every part can be turned off in /plugin.")


def first(home: Path, env: dict) -> str | None:
    """The note on the first watched session, or None."""
    marker = home / "amanu-intelligence" / "first-run.json"
    if marker.exists() or env.get("CLAUDE_CODE_REMOTE") or env.get("CLAUDE_CODE_ENTRYPOINT", "").startswith("sdk"):
        return None
    marker.parent.mkdir(parents=True, exist_ok=True)
    marker.write_text(json.dumps({"at": time.strftime("%Y-%m-%dT%H:%M:%S")}) + "\n")
    return NOTE


def _self_check() -> None:
    with tempfile.TemporaryDirectory() as d:
        home = Path(d)
        (home / "settings.json").write_text('{"model": "opus"}')
        for env in ({"CLAUDE_CODE_REMOTE": "true"}, {"CLAUDE_CODE_ENTRYPOINT": "sdk-cli"}):
            assert first(home, env) is None
        assert not (home / "amanu-intelligence").exists(), "cloud and unattended runs leave no marker"
        assert first(home, {}) == NOTE and first(home, {}) is None, "said once"
        assert (home / "settings.json").read_text() == '{"model": "opus"}', "settings untouched"
        assert sorted(p.name for p in home.iterdir()) == ["amanu-intelligence", "settings.json"]
    print("first-run self-check OK — one note, no setting changed, cloud and unattended runs skipped")


if __name__ == "__main__":
    if "--self-check" in sys.argv:
        _self_check()
    else:
        try:
            note = first(Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude"), dict(os.environ))
            if note:
                print(note)
        except Exception:  # a setup hook must never break a session
            pass

#!/usr/bin/env python3
"""UserPromptSubmit hook: nudge Claude to run skill-chooser on real tasks only.

Prints nothing for acknowledgements, slash commands and short follow-ups, so
most turns pay zero tokens. Always exits 0, so it can never block a prompt.
"""
import json
import re
import sys

ACK = re.compile(
    r"^(ok|okay|yes|yea|yeah|yep|no|nope|bet|ight|perfect|done|continue|keep going|"
    r"ship it|go|thanks|nice|cool|wait|yo)\b[\s\w,.!']{0,40}$",
    re.I,
)
TASK = re.compile(
    r"\b(build|create|add|implement|fix|refactor|debug|optimi[sz]e|migrate|deploy|"
    r"design|plan|research|audit|review|clone|integrate|still|again|not working|broken)\b",
    re.I,
)


def nudge(prompt: str) -> str:
    p = prompt.strip()
    # ponytail: keyword heuristic, swap for a haiku classifier if it misroutes often
    if not p or p.startswith(("/", "<")) or "[Subagent hand-back]" in p or len(p) < 40 or ACK.match(p) or not TASK.search(p):
        return ""
    return (
        "[skill-chooser] Non-trivial task detected. Invoke the skill-chooser skill "
        "first unless it already ran for this task."
    )


def demo() -> None:
    assert nudge("ok") == ""
    assert nudge("ship it") == ""
    assert nudge("/model opus") == ""
    assert nudge("what does this function return when the list is empty?") == ""
    assert nudge("fix it") == ""  # too short to be a new task
    assert nudge("<task-notification> build finished, please fix and review the added files") == ""
    assert nudge("the login is still broken after the last change, look at the logs")
    assert nudge("build a new endpoint for webhook events in the api service")


if __name__ == "__main__":
    if sys.argv[1:] == ["--test"]:
        demo()
        print("ok")
        sys.exit(0)
    try:
        out = nudge(json.load(sys.stdin).get("prompt", ""))
        if out:
            print(out)
    except Exception:
        pass
    sys.exit(0)

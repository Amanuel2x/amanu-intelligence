#!/usr/bin/env python3
"""PostToolUse(Bash) hook: after a git command that changes state, refresh the
project brief in a detached process. Prints nothing and always exits 0.

  python3 state-refresh.py --test
"""
import json
import os
import re
import sys

# Text match, not a shell parser: `echo git commit` also matches, which is fine
# because a spurious refresh is harmless. `git log --merges` does not.
CHANGES = re.compile(
    r"(?<![\w-])git(?![\w-])[\s\S]*?"
    r"(?<![\w.-])(?:commit|merge|pull|rebase|checkout|switch|cherry-pick|reset|revert|am|push|stash\s+(?:pop|apply))"
    r"(?![\w.-])"
)


def spawn(root: str) -> None:
    import subprocess  # only paid for when there is work

    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "amanu", "state.py")
    subprocess.Popen([sys.executable, script, "refresh", "--root", root],
                     stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                     start_new_session=True)


def handle(raw: str, start=spawn) -> None:
    try:
        data = json.loads(raw)
        if CHANGES.search(data["tool_input"]["command"]):
            start(data.get("cwd") or os.environ.get("CLAUDE_PROJECT_DIR") or os.getcwd())
    except Exception:  # never get in the way of a tool call
        pass


def demo() -> None:
    for yes in ("git commit -m x", "git merge main", "git pull --rebase", "cd a && git -C b checkout dev",
                "git add -A;git push", "git stash pop", "git stash apply", "git am < p.patch",
                "git cherry-pick abc", "git reset --hard", "git revert HEAD", "git switch -c x",
                "echo git commit"):
        assert CHANGES.search(yes), yes
    for no in ("git status", "git log --merges", "git diff", "git stash list", "git add am.txt",
               "gitk commit", "npm run commit", "ls", "cat .git/config"):
        assert not CHANGES.search(no), no
    seen = []
    for bad in ("", "not json", "[]", "{}", '{"tool_input": null}', '{"tool_input": {"command": 5}}'):
        handle(bad, seen.append)
    assert seen == [], seen
    handle('{"cwd": "/x", "tool_input": {"command": "git pull"}}', seen.append)
    assert seen == ["/x"], seen


if __name__ == "__main__":
    if sys.argv[1:] == ["--test"]:
        demo()
        print("ok")
        sys.exit(0)
    try:
        handle(sys.stdin.read())
    except Exception:
        pass
    sys.exit(0)

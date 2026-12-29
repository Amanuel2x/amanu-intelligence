---
name: session-cleanup
description: "Close out the Claude desktop sessions this session started (or a set the user names): find any work left (open PRs, unmerged branches, uncommitted changes, unanswered questions, steps a session reported as not done), finish or hand off what is left, then archive the sessions that are truly done. Use when the user says 'clean up the sessions', 'close out the sessions', 'make sure no work is left', or invokes /session-cleanup. Examples: '/session-cleanup', '/session-cleanup all', 'clean up the sessions and close out anything left'."
disable-model-invocation: true
---

# /session-cleanup: no loose ends, then archive

Goal: every session ends in one of two states, **done and archived** or **work left, with a named owner and next step**.
Never archive a session that still holds unmerged work, an open PR, or a question waiting on the user.

## Rules
- Scope: the sessions this session started (`mcp__ccd_session_mgmt__list_sessions {"linked": true}`), plus their children.
  `/session-cleanup all` widens it to every session in this project's folder. Never touch another project's sessions.
- A session's report is a claim, not proof: check the PR, branch and files yourself.
- Merging, deploying, pushing someone else's branch, deleting branches or worktrees, and sending messages outside
  these sessions each need the user's yes. Archiving is reversible (`unarchive_session`), so the user's
  /session-cleanup request covers archiving sessions that pass every check below.
- Read-only checks run in parallel; batch them.

## Step 1: inventory
For each session in scope, collect:
1. `get_session` + the last few `list_events`: state (running / waiting on user / done / failed), its last report, its branch and folder.
2. **PR:** for each PR it names, `gh pr view <n> --repo <owner/repo> --json state,mergedAt,mergeCommit,statusCheckRollup`.
3. **Branch:** if it worked in a worktree or on a branch, `git log --oneline origin/main..<branch>` (commits not on main)
   and `git -C <worktree> status --porcelain` (uncommitted changes). A deleted, fully merged branch = clean.
4. **Open items in its report:** lines like "not checked", "not done", "still open", "needs your yes", "TODO", "follow-up".
5. **Deploy:** if it merged code that ships, check it is live (the project's deploy status command), not just merged.

## Step 2: classify (one table, shown to the user)
| Session | State | PR / branch | Left to do | Action |
- **Done:** PR merged (and deployed, where it ships) or nothing to ship; no unmerged commits; no uncommitted changes;
  no open items, or open items already finished elsewhere (say where). → archive.
- **Work left, mine to finish:** small and already approved (a check, a missing test, a doc line). → do it here or
  `SendMessage` the session that has the context, then re-check.
- **Work left, needs the user:** an approval (merge, deploy, send), a sign-in, a secret, a decision. → one line each,
  asked together at the end. Do not archive.
- **Running or waiting on the user:** leave it alone; list it.
- **Abandoned work** (unmerged commits nobody will finish): ask whether to open a PR, keep the branch, or drop it.
  Never delete it without a yes.

## Step 3: close out
- Finish the "mine" items, then re-run the Step 1 checks for those sessions.
- Archive every **Done** session (`mcp__ccd_session_mgmt__archive_session`), children before parents.
- Record anything still open where the project tracks work (e.g. the top of docs/ROADMAP.md, or a memory file for
  durable facts), not only in chat.

## Step 4: report
- Archived: N sessions (titles linked as [title](#local_<id>)).
- Still open: each with its owner and next step.
- One question for the user covering every approval still needed, or none.

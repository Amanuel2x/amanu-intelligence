#!/usr/bin/env bash
# Connect the Amanu Intelligence stack to Claude Code in one command.
#   bash setup.sh              core: amanu-intelligence (18 skills inside) + frontend-design
#   bash setup.sh --full       core + optional extras: ecc, ponytail, vercel, ruflo-core, ruflo-cost-tracker
#   bash setup.sh --tune       also default subagents to Sonnet in ~/.claude/settings.json (backed up first)
#   bash setup.sh --dry-run    print what would run, change nothing
#   bash setup.sh --help       show this text
set -euo pipefail

usage() { sed -n '2,7p' "$0" | sed 's/^# \{0,1\}//'; }

OWNER="${AMANU_OWNER:-Amanuel2x}" # whose forks to install from
FULL=0 TUNE=0 DRY=0
for a in "$@"; do
  case "$a" in
    --full) FULL=1 ;;
    --tune) TUNE=1 ;;
    --dry-run) DRY=1 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "unknown option: $a" >&2; exit 2 ;;
  esac
done

command -v claude >/dev/null || { echo "Claude Code is not installed. See https://claude.com/claude-code" >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 is required for the prompt hook and the audit." >&2; exit 1; }

FAILED=""
run() {
  echo "+ $*"
  [ "$DRY" = 1 ] && return 0
  local out
  if out=$("$@" 2>&1); then echo "$out"; return 0; fi
  echo "$out"
  case "$out" in *"already installed"*|*"already on disk"*|*"already added"*) return 0 ;; esac
  echo "  failed: $*"
  FAILED="$FAILED${FAILED:+; }$*"
  return 1
}
# the core plugin has to work; everything else is best-effort
core() {
  run "$@" || { echo "Setup failed. amanu-intelligence was not installed. Fix the error above and run this again." >&2; exit 1; }
}
opt() { run "$@" || true; }

# marketplace repo, then the plugins to install from it as name@marketplace
core claude plugin marketplace add "$OWNER/amanu-intelligence"
core claude plugin install amanu-intelligence@amanu-intelligence
# frontend-design and vercel come from the official marketplace every install already has
opt claude plugin install frontend-design@claude-plugins-official

if [ "$FULL" = 1 ]; then
  opt claude plugin marketplace add "$OWNER/ECC"
  opt claude plugin install ecc@ecc
  opt claude plugin marketplace add "$OWNER/ponytail"
  opt claude plugin install ponytail@ponytail
  opt claude plugin install vercel@claude-plugins-official
  opt claude plugin marketplace add "$OWNER/ruflo"
  opt claude plugin install ruflo-core@ruflo
  opt claude plugin install ruflo-cost-tracker@ruflo
fi

if [ "$TUNE" = 1 ]; then
  echo "+ set env.CLAUDE_CODE_SUBAGENT_MODEL=sonnet in ~/.claude/settings.json"
  if [ "$DRY" = 0 ]; then
    python3 - <<'EOF'
import json, os, shutil, time
p = os.path.expanduser("~/.claude/settings.json")
d = json.load(open(p)) if os.path.exists(p) else {}
if os.path.exists(p):
    shutil.copy(p, f"{p}.bak-{time.strftime('%Y%m%d-%H%M%S')}")
d.setdefault("env", {})["CLAUDE_CODE_SUBAGENT_MODEL"] = "sonnet"
os.makedirs(os.path.dirname(p), exist_ok=True)
json.dump(d, open(p, "w"), indent=2)
EOF
  fi
fi

echo
echo "Done. Restart Claude Code, then run /amanu-intelligence:audit"
[ -z "$FAILED" ] || echo "These optional steps failed: $FAILED"

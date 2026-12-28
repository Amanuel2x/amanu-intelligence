#!/usr/bin/env bash
# remote-bootstrap.sh — stand up Amanu Intelligence from a BARE remote box (container, cloud VM, CI).
#
# Goes from "nothing installed" to "Amanu Intelligence ready" without any interactive step:
# installs uv + graphify, installs Amanu Intelligence for the chosen runtime, validates auth,
# and (devbox mode) leaves you a working `amanu` command.
#
#   curl -fsSL https://raw.githubusercontent.com/Amanuel2x/amanu-intelligence/master/remote-bootstrap.sh | bash
#   ./remote-bootstrap.sh --mode devbox --runtime cursor
#   ./remote-bootstrap.sh --mode ci --runtime claude --repo owner/name
#
# Modes:
#   devbox  full setup on a persistent box you'll work on (default)
#   ci      lean one-shot for a pipeline: install engine, no PATH symlink, no menu
#
# Auth (no interactive login on a remote box) — set what you use:
#   GITHUB_TOKEN            ticket adapter + PRs (required to route/assign)
#   ANTHROPIC_API_KEY       claude runtime headless
#   CURSOR_API_KEY          cursor runtime headless
# The script validates presence and warns; it never stores or prints secrets.
set -euo pipefail

MODE=devbox
RUNTIME="${AMANU_RUNTIME:-}"
REPO="${AMANU_REPO:-}"
AMANU_REF="${AMANU_REF:-master}"
SRC_DIR=""          # if run from a checkout, reuse it; else clone
DO_BOOTSTRAP_REPO=1 # devbox: also `amanu --bootstrap` the target repo if we're in one

while [ $# -gt 0 ]; do
  case "$1" in
    --mode) MODE="${2:?}"; shift;;
    --mode=*) MODE="${1#*=}";;
    --runtime) RUNTIME="${2:?}"; shift;;
    --runtime=*) RUNTIME="${1#*=}";;
    --repo) REPO="${2:?}"; shift;;
    --repo=*) REPO="${1#*=}";;
    --ref) AMANU_REF="${2:?}"; shift;;
    --src) SRC_DIR="${2:?}"; shift;;
    --no-repo-bootstrap) DO_BOOTSTRAP_REPO=0;;
    -h|--help) sed -n '2,26p' "$0"; exit 0;;
    *) echo "unknown arg: $1" >&2; exit 2;;
  esac
  shift
done

log() { printf '\033[1m[amanu-bootstrap]\033[0m %s\n' "$*"; }
warn() { printf '\033[33m[amanu-bootstrap] WARN:\033[0m %s\n' "$*" >&2; }
die() { printf '\033[31m[amanu-bootstrap] ERROR:\033[0m %s\n' "$*" >&2; exit 1; }

# --- 0. sanity: the tools we cannot install for the user ---------------------
command -v git    >/dev/null || die "git is required (install it first)."
command -v python3 >/dev/null || die "python3 is required (3.10+)."
command -v curl   >/dev/null || command -v wget >/dev/null || die "need curl or wget."
[ "$RUNTIME" = "claude" ] || [ "$RUNTIME" = "cursor" ] || [ -z "$RUNTIME" ] \
  || die "--runtime must be claude or cursor (got '$RUNTIME')."

# --- 1. uv (isolated Python tool env) ----------------------------------------
export PATH="$HOME/.local/bin:$PATH"
if ! command -v uv >/dev/null; then
  log "installing uv…"
  if command -v curl >/dev/null; then curl -LsSf https://astral.sh/uv/install.sh | sh
  else wget -qO- https://astral.sh/uv/install.sh | sh; fi
  export PATH="$HOME/.local/bin:$PATH"
fi
command -v uv >/dev/null || die "uv install failed; add ~/.local/bin to PATH and retry."
log "uv: $(uv --version)"

# --- 2. graphify (the one hard dependency) -----------------------------------
if ! command -v graphify >/dev/null; then
  log "installing graphify…"
  uv tool install 'graphifyy[mcp]' || die "graphify install failed."
  export PATH="$HOME/.local/bin:$PATH"
fi
log "graphify: $(graphify --version 2>/dev/null || echo '?')"

# --- 3. get the Amanu Intelligence source -------------------------------------------------
if [ -z "$SRC_DIR" ]; then
  if [ -f "$(dirname "$0")/install.sh" ] && [ -d "$(dirname "$0")/amanu" ]; then
    SRC_DIR="$(cd "$(dirname "$0")" && pwd)"        # run from a checkout
  else
    SRC_DIR="${AMANU_HOME_DIR:-$HOME/.amanu-src}"
    if [ -d "$SRC_DIR/.git" ]; then
      log "updating Amanu Intelligence source in $SRC_DIR…"; git -C "$SRC_DIR" fetch -q && git -C "$SRC_DIR" checkout -q "$AMANU_REF" && git -C "$SRC_DIR" pull -q --ff-only || true
    else
      log "cloning Amanu Intelligence → $SRC_DIR…"
      git clone -q --branch "$AMANU_REF" https://github.com/Amanuel2x/amanu-intelligence.git "$SRC_DIR" \
        || die "clone failed (set --src to a local checkout, or check --ref)."
    fi
  fi
fi
log "Amanu Intelligence source: $SRC_DIR"

# --- 4. resolve runtime (default = whatever CLI exists, else claude) ----------
if [ -z "$RUNTIME" ]; then
  if command -v cursor-agent >/dev/null; then RUNTIME=cursor
  elif command -v claude >/dev/null; then RUNTIME=claude
  else RUNTIME=claude; warn "no runtime CLI found; defaulting to claude. Install 'claude' or 'cursor-agent' to launch agents."; fi
fi
log "runtime: $RUNTIME"

# --- 5. install Amanu Intelligence --------------------------------------------------------
INSTALL_ARGS=(--runtime "$RUNTIME")
[ "$MODE" = "ci" ] && INSTALL_ARGS+=(--no-link)     # CI: no PATH symlink, engine only
AMANU_RUNTIME="$RUNTIME" bash "$SRC_DIR/install.sh" "${INSTALL_ARGS[@]}"

# --- 6. validate auth (warn, don't block — user may wire it after) -----------
log "checking auth env (nothing is stored or printed)…"
[ -n "${GITHUB_TOKEN:-}" ] && log "  GITHUB_TOKEN set ✓" || warn "GITHUB_TOKEN not set — ticket routing / PRs will fail until it is."
case "$RUNTIME" in
  claude) [ -n "${ANTHROPIC_API_KEY:-}" ] && log "  ANTHROPIC_API_KEY set ✓" || warn "ANTHROPIC_API_KEY not set — headless claude won't run until it is (or run \`claude\` once to log in)." ;;
  cursor) [ -n "${CURSOR_API_KEY:-}" ] && log "  CURSOR_API_KEY set ✓" || warn "CURSOR_API_KEY not set — headless cursor-agent won't run until it is." ;;
esac

# --- 7. engine self-check (proves the install works) -------------------------
log "running engine self-checks…"
AMANU_RUNTIME="$RUNTIME" bash "$SRC_DIR/amanu.sh" --check || die "engine self-check failed — install is broken."

# --- 8. devbox: bootstrap the target repo if we're standing in one -----------
if [ "$MODE" = "devbox" ] && [ "$DO_BOOTSTRAP_REPO" = 1 ] && git rev-parse --show-toplevel >/dev/null 2>&1; then
  log "bootstrapping the current repo (graph, hooks, ponytail, config)…"
  AMANU_RUNTIME="$RUNTIME" bash "$SRC_DIR/amanu.sh" --bootstrap || warn "repo bootstrap incomplete (see above)."
fi

# --- 9. done -----------------------------------------------------------------
log "done — Amanu Intelligence ready ($RUNTIME, mode=$MODE)."
if [ "$MODE" = "ci" ]; then
  echo "CI: run a one-shot job with:  AMANU_RUNTIME=$RUNTIME bash $SRC_DIR/amanu.sh --assign ${REPO:+<id>}"
else
  command -v amanu >/dev/null && echo "Run:  amanu --assign   |   amanu --self   |   amanu --docs" \
    || echo "Run:  bash $SRC_DIR/amanu.sh --assign   (add ~/.local/bin to PATH for the 'amanu' shortcut)"
fi

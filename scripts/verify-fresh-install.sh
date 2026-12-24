#!/usr/bin/env bash
# Step-by-step fresh-install verification for Provider Usage 0.15.0.
#
# Default mode is a dry run: it checks this checkout and prints the live
# Hermes install steps without creating a profile or calling `hermes plugins
# install`. Pass --live on a Hermes host to install into a throwaway
# HERMES_HOME, verify the installed tree, then delete that home.
#
# Usage:
#   bash scripts/verify-fresh-install.sh
#   bash scripts/verify-fresh-install.sh --dry-run
#   bash scripts/verify-fresh-install.sh --live
#   bash scripts/verify-fresh-install.sh --live --ref <40-character-commit-sha>
#
# This script does not merge, tag, or move a catalogue pin. Daily profiles
# stay on released 0.12.0 until 0.15.0 is merged and a catalogue pin exists.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

EXPECTED_VERSION="0.15.0"
PLUGIN_ID="jg-provider-usage"
REPO_ID="jerrygooch/hermes-provider-usage"
RELEASED_MAIN_SHA="6a67dc32406627381b92a645ebd4529dff2dce8a"
HERMES_FLOOR="0.23.1"
MODE="dry-run"
PIN_SHA=""
LIVE_HOME=""
FAILURES=0
STEP_NO=0
STEP_TOTAL=15

usage() {
  cat <<'EOF'
Usage: bash scripts/verify-fresh-install.sh [--dry-run|--live] [--ref SHA]

  --dry-run   Check the 0.15.0 tree and print live install steps (default).
  --live      Install into a throwaway HERMES_HOME and verify the result.
  --ref SHA   40-character commit to pin. Defaults to this checkout's HEAD.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run) MODE="dry-run"; shift ;;
    --live) MODE="live"; shift ;;
    --ref)
      PIN_SHA="${2:-}"
      shift 2
      ;;
    -h|--help) usage; exit 0 ;;
    *)
      echo "unknown argument: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

python_bin() {
  if command -v python3 >/dev/null 2>&1; then
    echo python3
  elif command -v python >/dev/null 2>&1; then
    echo python
  else
    echo ""
  fi
}

PYTHON="$(python_bin)"

step() {
  STEP_NO=$((STEP_NO + 1))
  printf '\nSTEP %d/%d  %s\n' "$STEP_NO" "$STEP_TOTAL" "$1"
}

pass() { printf '  PASS  %s\n' "$1"; }
fail() { printf '  FAIL  %s\n' "$1"; FAILURES=$((FAILURES + 1)); }
skip() { printf '  SKIP  %s\n' "$1"; }
dry() { printf '  DRY   %s\n' "$1"; }
note() { printf '  NOTE  %s\n' "$1"; }

need_file() {
  local path="$1"
  if [[ -f "$path" ]]; then
    pass "found $path"
  else
    fail "missing $path"
  fi
}

json_field() {
  local file="$1" expr="$2"
  "$PYTHON" - "$file" "$expr" <<'PY'
import json, sys
path, expr = sys.argv[1], sys.argv[2]
with open(path, encoding="utf-8") as fh:
    data = json.load(fh)
value = data
for part in expr.split("."):
    value = value[part]
print(value)
PY
}

yaml_field() {
  local file="$1" key="$2"
  awk -v key="$key" '
    $1 == key ":" {
      value = $2
      gsub(/"/, "", value)
      print value
      exit
    }
  ' "$file"
}

plugin_api_version() {
  "$PYTHON" - <<'PY'
import pathlib, re
text = pathlib.Path("dashboard/plugin_api.py").read_text(encoding="utf-8")
match = re.search(r'^_PLUGIN_VERSION = "([^"]+)"', text, re.M)
print(match.group(1) if match else "")
PY
}

is_full_sha() {
  [[ "$1" =~ ^[0-9a-f]{40}$ ]]
}

cleanup_live_home() {
  if [[ -n "${LIVE_HOME}" && -d "${LIVE_HOME}" ]]; then
    rm -rf "${LIVE_HOME}"
  fi
}

trap cleanup_live_home EXIT

HEAD_SHA="$(git rev-parse HEAD 2>/dev/null || true)"
if [[ -z "$PIN_SHA" ]]; then
  PIN_SHA="$HEAD_SHA"
fi

printf '== Provider Usage %s fresh-install verification ==\n' "$EXPECTED_VERSION"
printf 'mode=%s\n' "$MODE"
printf 'checkout=%s\n' "$ROOT"
printf 'head=%s\n' "${HEAD_SHA:-unknown}"
printf 'pin=%s\n' "${PIN_SHA:-unknown}"
printf 'plugin_id=%s\n' "$PLUGIN_ID"
printf 'released_main=%s\n' "$RELEASED_MAIN_SHA"
note "0.15.0 is release prep on this tree. Released main remains 0.12.0 until merge."

if [[ -z "$PYTHON" ]]; then
  echo "python3 or python is required" >&2
  exit 1
fi

# ---------------------------------------------------------------------------
step "Identify the 0.15.0 checkout"
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  pass "git checkout detected"
else
  fail "not a git checkout"
fi
if [[ -n "$HEAD_SHA" ]] && is_full_sha "$HEAD_SHA"; then
  pass "HEAD is a 40-character SHA"
else
  fail "HEAD is not a 40-character SHA"
fi
if [[ -n "$(git status --porcelain 2>/dev/null || true)" ]]; then
  note "working tree is dirty; live --ref installs use the committed pin, not uncommitted files"
else
  pass "working tree is clean"
fi
if is_full_sha "$PIN_SHA"; then
  pass "install pin is a 40-character SHA"
else
  fail "install pin must be a 40-character SHA; tags, branches, and short SHAs are refused"
fi

# ---------------------------------------------------------------------------
step "Confirm required package files"
need_file plugin.yaml
need_file package.json
need_file package-lock.json
need_file desktop/plugin.js
need_file dashboard/plugin_api.py
need_file dashboard/reset_service.py
need_file dashboard/manifest.json
need_file dashboard/definitions/catalog/github-rate-limit.json
need_file dashboard/definitions/catalog/moonshot-balance.json
need_file dashboard/definitions/catalog/elevenlabs-subscription.json
need_file docs/install-upgrade-rollback.md

# ---------------------------------------------------------------------------
step "Confirm plugin identity"
yaml_name="$(yaml_field plugin.yaml name)"
manifest_name="$(json_field dashboard/manifest.json name)"
manifest_label="$(json_field dashboard/manifest.json label)"
if [[ "$yaml_name" == "$PLUGIN_ID" ]]; then
  pass "plugin.yaml name=$yaml_name"
else
  fail "plugin.yaml name=$yaml_name (expected $PLUGIN_ID)"
fi
if [[ "$manifest_name" == "$PLUGIN_ID" ]]; then
  pass "dashboard/manifest.json name=$manifest_name"
else
  fail "dashboard/manifest.json name=$manifest_name (expected $PLUGIN_ID)"
fi
if [[ "$manifest_label" == "Provider Usage" ]]; then
  pass "visible name stays Provider Usage"
else
  fail "dashboard/manifest.json label=$manifest_label (expected Provider Usage)"
fi

# ---------------------------------------------------------------------------
step "Confirm version fields all read $EXPECTED_VERSION"
pkg_version="$(json_field package.json version)"
lock_version="$(json_field package-lock.json version)"
yaml_version="$(yaml_field plugin.yaml version)"
manifest_version="$(json_field dashboard/manifest.json version)"
api_version="$(plugin_api_version)"
for pair in \
  "package.json=$pkg_version" \
  "package-lock.json=$lock_version" \
  "plugin.yaml=$yaml_version" \
  "dashboard/manifest.json=$manifest_version" \
  "dashboard/plugin_api.py=$api_version"
do
  file="${pair%%=*}"
  value="${pair#*=}"
  if [[ "$value" == "$EXPECTED_VERSION" ]]; then
    pass "$file version=$value"
  else
    fail "$file version=$value (expected $EXPECTED_VERSION)"
  fi
done

# ---------------------------------------------------------------------------
step "Confirm Hermes floor and both package halves"
requires_hermes="$(yaml_field plugin.yaml requires_hermes)"
if [[ "$requires_hermes" == ">=${HERMES_FLOOR}" ]]; then
  pass "plugin.yaml requires_hermes $requires_hermes"
else
  fail "plugin.yaml requires_hermes=$requires_hermes (expected >=${HERMES_FLOOR})"
fi
if [[ -f desktop/plugin.js ]]; then
  pass "Desktop half is desktop/plugin.js"
fi
api_entry="$(json_field dashboard/manifest.json api)"
if [[ "$api_entry" == "plugin_api.py" && -f dashboard/plugin_api.py ]]; then
  pass "profile backend is dashboard/plugin_api.py"
else
  fail "dashboard manifest api=$api_entry"
fi

# ---------------------------------------------------------------------------
step "Syntax-check the shipped Desktop and backend files"
if command -v node >/dev/null 2>&1; then
  if node --check desktop/plugin.js; then
    pass "node --check desktop/plugin.js"
  else
    fail "node --check desktop/plugin.js"
  fi
else
  fail "node is not on PATH"
fi
if "$PYTHON" -m py_compile dashboard/plugin_api.py dashboard/reset_service.py; then
  pass "$PYTHON -m py_compile dashboard/plugin_api.py dashboard/reset_service.py"
else
  fail "$PYTHON -m py_compile dashboard/plugin_api.py dashboard/reset_service.py"
fi

# ---------------------------------------------------------------------------
step "Confirm 0.15.0 review markers"
first_line="$(head -n 1 desktop/plugin.js)"
if [[ "$first_line" == *"PROPOSAL — NOT A RECOVERED ORIGINAL"* ]]; then
  pass "desktop/plugin.js starts with the labeled proposal comment"
else
  fail "desktop/plugin.js is missing the labeled proposal comment"
fi
if grep -q '3766b7c is not in this repository' desktop/plugin.js; then
  pass "proposal comment records that commit 3766b7c is absent"
else
  fail "proposal comment does not record that commit 3766b7c is absent"
fi
if [[ -f harness/named-chat-route.mjs ]]; then
  pass "named-chat harness is present for review; Hermes does not load it as runtime"
else
  fail "harness/named-chat-route.mjs is missing"
fi
if grep -q '0.15.0' CHANGELOG.md; then
  pass "CHANGELOG.md names 0.15.0"
else
  fail "CHANGELOG.md does not name 0.15.0"
fi

# ---------------------------------------------------------------------------
step "Confirm a fresh install uses the namespaced plugin id"
note "Fresh installs use plugin id $PLUGIN_ID. The repository stays $REPO_ID."
note "Do not copy files into Hermes core, apply a core patch, or hand-edit the profile plugin folder."
note "Install once per profile. Recycle that profile gateway after install."
pass "install identity notes recorded"

# ---------------------------------------------------------------------------
step "Detect the Hermes CLI and host floor"
HERMES_BIN="$(command -v hermes || true)"
if [[ -n "$HERMES_BIN" ]]; then
  pass "hermes CLI found at $HERMES_BIN"
  hermes_version_text="$(hermes --version 2>/dev/null || hermes version 2>/dev/null || true)"
  if [[ -n "$hermes_version_text" ]]; then
    note "hermes version output: $hermes_version_text"
  else
    note "hermes is present; version string was not printed"
  fi
else
  if [[ "$MODE" == "live" ]]; then
    fail "hermes CLI is not on PATH; --live cannot install"
  else
    skip "hermes CLI is not on PATH; live install steps will be printed, not executed"
  fi
fi

# ---------------------------------------------------------------------------
step "Prepare a fresh profile"
INSTALL_CMD=(hermes plugins install "$REPO_ID" --ref "$PIN_SHA" --enable)
if [[ "$MODE" == "dry-run" ]]; then
  dry "create a throwaway HERMES_HOME; do not reuse a daily profile"
  dry "confirm $PLUGIN_ID is absent from that home"
  dry "refuse to treat released main $RELEASED_MAIN_SHA as a 0.15.0 install"
  dry "command: HERMES_HOME=<throwaway> ${INSTALL_CMD[*]}"
elif [[ "$FAILURES" -gt 0 ]]; then
  skip "earlier checks failed; live install not started"
else
  LIVE_HOME="$(mktemp -d "${TMPDIR:-/tmp}/hpu-fresh-install.XXXXXX")"
  export HERMES_HOME="$LIVE_HOME"
  pass "throwaway HERMES_HOME=$HERMES_HOME"
  if hermes plugins list --plain >/tmp/hpu-plugins-before.txt 2>/tmp/hpu-plugins-before.err; then
    if grep -q "$PLUGIN_ID" /tmp/hpu-plugins-before.txt; then
      fail "$PLUGIN_ID is already present in the throwaway home"
    else
      pass "$PLUGIN_ID is absent before install"
    fi
  else
    note "hermes plugins list --plain failed before install; continuing with an empty throwaway home"
    pass "throwaway home starts without a recorded $PLUGIN_ID install"
  fi
fi

# ---------------------------------------------------------------------------
step "Install the pinned 0.15.0 tree"
if [[ "$MODE" == "dry-run" ]]; then
  dry "run: ${INSTALL_CMD[*]}"
  dry "--ref requires the full 40-character SHA; a branch name or tag is refused"
  dry "--enable skips the interactive enable prompt"
  dry "this is a custom Git pin, not a catalogue install of released 0.12.0"
elif [[ "$FAILURES" -gt 0 ]]; then
  skip "install skipped because earlier checks failed"
else
  if hermes plugins install "$REPO_ID" --ref "$PIN_SHA" --enable; then
    pass "hermes plugins install $REPO_ID --ref $PIN_SHA --enable"
  else
    fail "hermes plugins install failed"
  fi
fi

# ---------------------------------------------------------------------------
step "List and show the installed plugin"
if [[ "$MODE" == "dry-run" ]]; then
  dry "run: hermes plugins list --plain"
  dry "expect a row for $PLUGIN_ID and source git pinned@${PIN_SHA:0:8}"
  dry "run: hermes plugins show $PLUGIN_ID"
  dry "expect the installed plugin details for $PLUGIN_ID"
elif [[ "$FAILURES" -gt 0 ]]; then
  skip "list/show skipped because earlier checks failed"
else
  if hermes plugins list --plain | tee /tmp/hpu-plugins-after.txt; then
    if grep -q "$PLUGIN_ID" /tmp/hpu-plugins-after.txt; then
      pass "hermes plugins list includes $PLUGIN_ID"
    else
      fail "hermes plugins list does not include $PLUGIN_ID"
    fi
    if grep -q "${PIN_SHA:0:8}" /tmp/hpu-plugins-after.txt; then
      pass "list output includes pin prefix ${PIN_SHA:0:8}"
    else
      note "list output did not include pin prefix ${PIN_SHA:0:8}; checking install metadata next"
    fi
  else
    fail "hermes plugins list --plain failed"
  fi
  if hermes plugins show "$PLUGIN_ID"; then
    pass "hermes plugins show $PLUGIN_ID"
  else
    fail "hermes plugins show $PLUGIN_ID failed"
  fi
fi

# ---------------------------------------------------------------------------
step "Verify the installed tree reports $EXPECTED_VERSION"
INSTALLED_DIR="${HERMES_HOME:-$HOME/.hermes}/plugins/$PLUGIN_ID"
if [[ "$MODE" == "dry-run" ]]; then
  dry "inspect \$HERMES_HOME/plugins/$PLUGIN_ID"
  dry "expect plugin.yaml, desktop/plugin.js, and dashboard/plugin_api.py"
  dry "expect installed version fields to read $EXPECTED_VERSION"
  dry "expect installed HEAD or recorded pin to equal $PIN_SHA"
elif [[ "$FAILURES" -gt 0 ]]; then
  skip "installed-tree checks skipped because earlier checks failed"
else
  if [[ -d "$INSTALLED_DIR" ]]; then
    pass "installed directory $INSTALLED_DIR"
  else
    fail "installed directory missing: $INSTALLED_DIR"
  fi
  for rel in plugin.yaml desktop/plugin.js dashboard/plugin_api.py dashboard/manifest.json; do
    if [[ -f "$INSTALLED_DIR/$rel" ]]; then
      pass "installed $rel"
    else
      fail "installed tree missing $rel"
    fi
  done
  if [[ -f "$INSTALLED_DIR/plugin.yaml" ]]; then
    installed_version="$(yaml_field "$INSTALLED_DIR/plugin.yaml" version)"
    installed_name="$(yaml_field "$INSTALLED_DIR/plugin.yaml" name)"
    if [[ "$installed_name" == "$PLUGIN_ID" ]]; then
      pass "installed plugin.yaml name=$installed_name"
    else
      fail "installed plugin.yaml name=$installed_name"
    fi
    if [[ "$installed_version" == "$EXPECTED_VERSION" ]]; then
      pass "installed plugin.yaml version=$installed_version"
    else
      fail "installed plugin.yaml version=$installed_version (expected $EXPECTED_VERSION)"
    fi
  fi
  if [[ -d "$INSTALLED_DIR/.git" ]]; then
    installed_head="$(git -C "$INSTALLED_DIR" rev-parse HEAD)"
    if [[ "$installed_head" == "$PIN_SHA" ]]; then
      pass "installed HEAD matches pin $PIN_SHA"
    else
      fail "installed HEAD $installed_head does not match pin $PIN_SHA"
    fi
  else
    note "installed tree has no .git directory; relying on Hermes pin metadata"
  fi
  metadata="${HERMES_HOME}/plugins/.install-metadata.json"
  if [[ -f "$metadata" ]]; then
    if grep -q "$PIN_SHA" "$metadata"; then
      pass "install metadata records pin $PIN_SHA"
    else
      fail "install metadata does not record pin $PIN_SHA"
    fi
  else
    note "plugins/.install-metadata.json was not found"
  fi
fi

# ---------------------------------------------------------------------------
step "Validate the installed plugin directory"
if [[ "$MODE" == "dry-run" ]]; then
  dry "run: hermes plugins validate \$HERMES_HOME/plugins/$PLUGIN_ID"
  dry "expect: Validation passed."
  dry "read warnings; private-core-import findings are disclosed, not install blockers"
elif [[ "$FAILURES" -gt 0 ]]; then
  skip "validate skipped because earlier checks failed"
else
  if hermes plugins validate "$INSTALLED_DIR"; then
    pass "hermes plugins validate $INSTALLED_DIR"
  else
    fail "hermes plugins validate failed"
  fi
fi

# ---------------------------------------------------------------------------
step "Record post-install host actions and cleanup"
note "Recycle that profile gateway after install. This script does not start Hermes Desktop."
note "A profile without the backend returns /overview 404 until $PLUGIN_ID is enabled there."
note "Rollback target remains released main $RELEASED_MAIN_SHA (0.12.0)."
if [[ "$MODE" == "dry-run" ]]; then
  dry "leave daily profiles unchanged"
  dry "delete the throwaway HERMES_HOME after a live run"
  pass "dry-run printed the live install path without mutating a profile"
elif [[ -n "$LIVE_HOME" ]]; then
  pass "throwaway HERMES_HOME will be removed on exit"
fi

printf '\nRESULT  failures=%d  mode=%s\n' "$FAILURES" "$MODE"
if [[ "$FAILURES" -eq 0 ]]; then
  if [[ "$MODE" == "dry-run" && -z "$HERMES_BIN" ]]; then
    echo "fresh_install_verify=PASS live=SKIP"
  elif [[ "$MODE" == "dry-run" ]]; then
    echo "fresh_install_verify=PASS live=DRY"
  else
    echo "fresh_install_verify=PASS live=PASS"
  fi
  exit 0
fi

echo "fresh_install_verify=FAIL"
exit 1

#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOG_DIR="$ROOT/.factory-logs"
ARTIFACTS="/home/dev/.gemini/antigravity-cli/brain/18955945-35ef-49d3-b70a-96daed4ea7f0/scratch/gate"
LOCK_FILE="/tmp/civitas_closed_loop.lock"
mkdir -p "$LOG_DIR" "$ARTIFACTS"

NOW_HHMM="$(TZ=Asia/Jakarta date +%H%M)"
if [ "${1:-}" != "--force" ] && [ "$NOW_HHMM" -ge 1800 ]; then
  echo "=== $(TZ=Asia/Jakarta date -Iseconds) STOP: >= 18:00 WIB ===" | tee -a "$LOG_DIR/control.log"
  exit 0
fi

if [ -f "$LOCK_FILE" ]; then
  OLD_PID="$(cat "$LOCK_FILE" 2>/dev/null || true)"
  if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
    echo "=== $(TZ=Asia/Jakarta date -Iseconds) SKIP: previous cycle PID $OLD_PID still active ===" | tee -a "$LOG_DIR/control.log"
    exit 0
  fi
fi
echo $$ > "$LOCK_FILE"
trap 'rm -f "$LOCK_FILE"' EXIT

echo "============================================================" | tee -a "$LOG_DIR/control.log"
echo "=== $(TZ=Asia/Jakarta date -Iseconds) CLOSED-LOOP CYCLE START ===" | tee -a "$LOG_DIR/control.log"

cd "$ROOT"
if [ -n "$(git status --porcelain)" ]; then
  echo "=== Dirty worktree detected — running gate + judge on current workspace ===" | tee -a "$LOG_DIR/control.log"
else
  # Pick one small, high-leverage visual/gameplay slice inside apps/web-console/src
  SLICE_PROMPT="You are in a continuous closed-loop evolution cycle for CIVITAS ($ROOT/apps/web-console).
First read $ROOT/AGENTS.md invariants (no float money, deterministic policy checks, SoD, OnHold on mismatch, hash-chained audit, allowlist Public view, zero unsafe/slop).
Inspect ONE focused opportunity to make the 3D world, animations, spatial HUD, or Indonesian civic satire gameplay genuinely more alive and polished (examples: Street 3D NPC status bubbles/ambient soundless telemetry cues, animated water flow/ripples under Canal Span Bridge & Clean Water Plant, flickering warning beacons or solar panel shimmer on built parcels, smoother first-person head-bob/strafe feel, or sharper WindowFrame inspector micro-details).
Rules:
1. Keep changes small, surgical, strictly typed (zero any/cast hacks), zero dead code, zero duplicated helpers.
2. Only edit inside $ROOT/apps/web-console/src/.
3. Run 'cd $ROOT/apps/web-console && bun run check' and confirm 0 errors before finishing.
4. Summarize the single slice implemented in <= 5 lines."

  echo "=== [Step 1] Dispatching Evolution Worker (gemini-4-neon-high -> fallback big-pickle) ===" | tee -a "$LOG_DIR/control.log" "$LOG_DIR/engine.log"
  if ! agy --model gemini-4-neon-high --effort medium --dangerously-skip-permissions --disable-slash-commands --print "$SLICE_PROMPT" 2>&1 | tee -a "$LOG_DIR/engine.log"; then
    echo "=== Gemini worker fallback -> opencode/big-pickle ===" | tee -a "$LOG_DIR/control.log" "$LOG_DIR/engine.log"
    opencode run -m opencode/big-pickle "$SLICE_PROMPT" 2>&1 | tee -a "$LOG_DIR/engine.log" || true
  fi
fi

echo "=== [Step 2] Running Machine + Browser + Motion Gate ===" | tee -a "$LOG_DIR/control.log"
if ! bash "$ROOT/tools/factory/run_gate.sh" "http://127.0.0.1:4173" "$ARTIFACTS" 2>&1 | tee -a "$LOG_DIR/qa.log"; then
  echo "=== [GATE FAILED] Reverting uncommitted edits in apps/web-console/src ===" | tee -a "$LOG_DIR/control.log"
  git -C "$ROOT" checkout -- apps/web-console/src 2>/dev/null || true
  exit 1
fi

echo "=== [Step 3] Running Anti-Slop Judges (Gemini + Muse) ===" | tee -a "$LOG_DIR/control.log"
bash "$ROOT/tools/factory/judge_cycle.sh" "$ARTIFACTS" || true

if [ -n "$(git -C "$ROOT" status --porcelain apps/web-console README.md docs assets tools)" ]; then
  echo "=== [Step 4] Committing Green Iteration & Pushing ===" | tee -a "$LOG_DIR/control.log"
  git -C "$ROOT" add -A
  COMMIT_TS="$(TZ=Asia/Jakarta date +%Y%m%d-%H%M)"
  git -C "$ROOT" commit -m "chore(factory): closed-loop polish iteration $COMMIT_TS"
  git -C "$ROOT" push origin master 2>&1 | tee -a "$LOG_DIR/control.log" || true

  if [ "${DEPLOY_VERCEL:-1}" = "1" ]; then
    echo "=== [Step 5] Deploying Verified Build to Vercel (sandikodev) ===" | tee -a "$LOG_DIR/control.log"
    if cd "$ROOT/apps/web-console" && bunx vercel deploy --prod --yes --scope sandikodev 2>&1 | tee -a "$LOG_DIR/control.log"; then
      LD_LIBRARY_PATH="/home/dev/.local/lib/chrome-deps/usr/lib/x86_64-linux-gnu:${LD_LIBRARY_PATH:-}" \
        /home/dev/.local/pipx/venvs/playwright/bin/python "$ROOT/tools/factory/playwright_gate.py" "https://web-console-ecru.vercel.app" "$ARTIFACTS/prod" 2>&1 | tee -a "$LOG_DIR/qa.log" || true
    fi
  fi
fi

echo "=== $(TZ=Asia/Jakarta date -Iseconds) CLOSED-LOOP CYCLE COMPLETE ===" | tee -a "$LOG_DIR/control.log"

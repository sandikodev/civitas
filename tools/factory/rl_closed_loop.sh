#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOG_DIR="$ROOT/.factory-logs"
ARTIFACTS="${CIVITAS_GATE_ARTIFACTS:-/home/dev/.gemini/antigravity-cli/brain/18955945-35ef-49d3-b70a-96daed4ea7f0/scratch/gate}"
LOCK_FILE="/tmp/civitas_rl.lock"
RL_FILE="$LOG_DIR/rl_lessons.jsonl"
mkdir -p "$LOG_DIR" "$ARTIFACTS"
touch "$RL_FILE"

exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "=== $(TZ=Asia/Jakarta date -Iseconds) SKIP: previous RL cycle holds lock ===" | tee -a "$LOG_DIR/control.log"
  exit 0
fi

resolve_pane() {
  local idx="$1"
  tmux list-panes -t 11:agents -F '#{pane_index} #{pane_id}' 2>/dev/null \
    | awk -v i="$idx" '$1==i {print $2; exit}' || true
}

pane_is_busy() {
  local pane="$1"
  [ -n "$pane" ] || return 1
  tmux capture-pane -t "$pane" -p | tail -n 10 | grep -qE "esc interrupt|Thinking:|Building\.\.\."
}

append_rl_record() {
  python3 - "$RL_FILE" "$@" <<'PY'
import json, sys
path, ep, ts, builder, diff_stat, reward, gate_ok, muse_notes, action = sys.argv[1:10]
rec = {
    "episode": int(ep),
    "timestamp_wib": ts,
    "builder": builder,
    "diff": diff_stat,
    "reward": int(reward),
    "gate_passed": gate_ok == "true",
    "muse_open_issues": muse_notes,
    "action": action,
}
with open(path, "a", encoding="utf-8") as f:
    f.write(json.dumps(rec, ensure_ascii=False) + "\n")
PY
}

EPISODE=$(( $(wc -l < "$RL_FILE") + 1 ))
NOW_WIB="$(TZ=Asia/Jakarta date -Iseconds)"
echo "============================================================" | tee -a "$LOG_DIR/control.log"
echo "=== $NOW_WIB RL EPISODE #$EPISODE START ===" | tee -a "$LOG_DIR/control.log"

ENGINE_PANE="$(resolve_pane 1)"
# Never race against an engine pane still finishing a turn mid-edit
if pane_is_busy "$ENGINE_PANE"; then
  echo "=== Engine pane $ENGINE_PANE still busy — waiting before inspecting tree ===" | tee -a "$LOG_DIR/control.log"
  for _ in $(seq 1 45); do
    pane_is_busy "$ENGINE_PANE" || break
    sleep 3
  done
fi

cd "$ROOT"
PRE_DIRTY=0
if [ -n "$(git status --porcelain)" ]; then
  PRE_DIRTY=1
  echo "=== Active edits detected — gating & auditing current worktree ===" | tee -a "$LOG_DIR/control.log"
else
  LAST_LESSON="$(tail -n 2 "$RL_FILE" | tr '\n' ' ' | cut -c 1-700 || true)"
  cat > "$LOG_DIR/prompt_engine.txt" <<EOF
RL Episode #$EPISODE (follow skills civitas-studio-council, civitas-world-contract, civitas-rl-loop & AGENTS.md). Prior RL memory: [$LAST_LESSON]. Implement ONE surgical improvement under apps/web-console/src/: fix any open Muse/Judge issue first (e.g., dead webglReady state in CivitasViewport.svelte if still present), OR advance WorldContract R1/R2 (flowing canal water shader/barrier OR enterable Council Hall doorway with interior desk & [F] dossier). Rules: strictly typed, zero dead code, NEVER touch .factory-logs/rl_lessons.jsonl, run bun run check (0 errors) and summarize exact file:line changes.
EOF

  if [ -n "$ENGINE_PANE" ]; then
    echo "=== [Step 1] Dispatching RL Episode #$EPISODE into live TUI pane $ENGINE_PANE ===" | tee -a "$LOG_DIR/control.log"
    if bash "$ROOT/tools/factory/tmux_send_turn.sh" "$ENGINE_PANE" "$LOG_DIR/prompt_engine.txt" "opencode" 240 "$LOG_DIR/last_turn_engine.txt"; then
      cat "$LOG_DIR/last_turn_engine.txt" >> "$LOG_DIR/engine.log" 2>/dev/null || true
    else
      echo "=== [WARN] TUI dispatch failed/timed out (code $?) — falling back to headless big-pickle ===" | tee -a "$LOG_DIR/control.log"
      opencode run -m opencode/big-pickle "$(cat "$LOG_DIR/prompt_engine.txt")" 2>&1 | tee -a "$LOG_DIR/engine.log" || true
    fi
  else
    echo "=== [Step 1] Fallback headless opencode/big-pickle ===" | tee -a "$LOG_DIR/control.log"
    opencode run -m opencode/big-pickle "$(cat "$LOG_DIR/prompt_engine.txt")" 2>&1 | tee -a "$LOG_DIR/engine.log" || true
  fi
fi

echo "=== [Step 2] Running Machine + Browser + Motion Gate ===" | tee -a "$LOG_DIR/control.log"
if ! bash "$ROOT/tools/factory/run_gate.sh" "http://127.0.0.1:4173" "$ARTIFACTS" 2>&1 | tee -a "$LOG_DIR/qa.log"; then
  ERR_SNIP="$(tail -n 10 "$LOG_DIR/qa.log" | tr '\r\n' '  ' | cut -c 1-280)"
  append_rl_record "$EPISODE" "$NOW_WIB" "opencode/big-pickle" "" "-5" "false" "$ERR_SNIP" "$( [ "$PRE_DIRTY" -eq 1 ] && echo blocked_dirty || echo reverted )"
  if [ "$PRE_DIRTY" -eq 0 ]; then
    echo "=== [GATE FAILED -> REWARD -5] Reverting cycle changes in apps/web-console/src ===" | tee -a "$LOG_DIR/control.log"
    git -C "$ROOT" checkout -- apps/web-console/src 2>/dev/null || true
    git -C "$ROOT" clean -fd -- apps/web-console/src 2>/dev/null || true
  else
    echo "=== [GATE FAILED ON PRE-DIRTY TREE -> REWARD -5] Preserving edits ===" | tee -a "$LOG_DIR/control.log"
  fi
  exit 1
fi

APP_STATUS="$(git -C "$ROOT" status --porcelain apps/web-console/src | tr '\n' ';' | cut -c 1-350 || true)"
DIFF_STAT="$(git -C "$ROOT" diff --stat HEAD -- apps/web-console/src | tr '\n' ';' | cut -c 1-350 || true)"
MUSE_NOTES="NO_APP_SRC_DIFF"
REWARD=2
MUSE_PANE="$(resolve_pane 3)"
JUDGE_PANE="$(resolve_pane 2)"

if [ -n "$MUSE_PANE" ] && [ -n "$APP_STATUS" ]; then
  cat > "$LOG_DIR/prompt_muse.txt" <<EOF
RL Episode #$EPISODE Cross-Check: inspect latest changes ($APP_STATUS | $DIFF_STAT) in apps/web-console/src/. Verify ONLY real dead code, reduceMotion leaks, unused exports/props, or physics regressions with file:line citations. Never edit files. End strictly with STATUS: CLEAN or STATUS: ISSUES_FOUND (prefix any new regression with REGRESSION:).
EOF
  echo "=== [Step 3a] Cross-checking diff in live Muse TUI pane $MUSE_PANE ===" | tee -a "$LOG_DIR/control.log"
  if bash "$ROOT/tools/factory/tmux_send_turn.sh" "$MUSE_PANE" "$LOG_DIR/prompt_muse.txt" "opencode" 180 "$LOG_DIR/last_turn_muse.txt"; then
    cat "$LOG_DIR/last_turn_muse.txt" >> "$LOG_DIR/slop.log" 2>/dev/null || true
    MUSE_NOTES="$(grep -vE '^(┃|Build ·|Staying open|─+$|▪ oc )' "$LOG_DIR/last_turn_muse.txt" | tail -n 10 | tr '\r\n' '  ' | cut -c 1-420 || echo 'audited')"
    if echo "$MUSE_NOTES" | grep -q "REGRESSION:"; then
      REWARD=-3
    elif echo "$MUSE_NOTES" | grep -q "STATUS: CLEAN"; then
      REWARD=5
    else
      REWARD=2
    fi
  else
    MUSE_NOTES="MUSE_TURN_SKIPPED_OR_TIMEOUT"
  fi
fi

# Trigger agy Visual Judge only when Gemini 5h quota > 2%
if [ -n "$JUDGE_PANE" ] && [ -n "$APP_STATUS" ]; then
  if agy usage 2>/dev/null | grep -E "Gemini Models.*Five Hour" | grep -qvE "\b[012]%"; then
    cat > "$LOG_DIR/prompt_judge.txt" <<EOF
RL Episode #$EPISODE Visual Judge: inspect Playwright PNGs in $ARTIFACTS/desktop_iso.png, desktop_street3d.png, desktop_windows.png & mobile_iso.png plus gate_report.json. Give concise 7-criterion score (0-2 each) and top 2 UX/3D polish items for Episode #$((EPISODE + 1)). Do not edit code.
EOF
    echo "=== [Step 3b] Scoring captures in live agy Judge pane $JUDGE_PANE ===" | tee -a "$LOG_DIR/control.log"
    bash "$ROOT/tools/factory/tmux_send_turn.sh" "$JUDGE_PANE" "$LOG_DIR/prompt_judge.txt" "agy" 150 "$LOG_DIR/last_turn_judge.txt" || true
    cat "$LOG_DIR/last_turn_judge.txt" >> "$LOG_DIR/judge.log" 2>/dev/null || true
  fi
fi

append_rl_record "$EPISODE" "$NOW_WIB" "opencode/big-pickle" "${DIFF_STAT:-$APP_STATUS}" "$REWARD" "true" "$MUSE_NOTES" "shipped"
echo "=== [Step 4] RL Reward $REWARD recorded -> committing & shipping ===" | tee -a "$LOG_DIR/control.log"

if [ -n "$(git -C "$ROOT" status --porcelain apps/web-console docs assets tools)" ]; then
  git -C "$ROOT" add -A -- apps/web-console docs assets tools README.md
  if [ -n "$(git -C "$ROOT" diff --cached --name-only)" ]; then
    COMMIT_TS="$(TZ=Asia/Jakarta date +%Y%m%d-%H%M)"
    git -C "$ROOT" commit -m "feat(rl-ep$EPISODE): closed-loop polish + world improvements ($COMMIT_TS)"
    git -C "$ROOT" push origin master 2>&1 | tee -a "$LOG_DIR/control.log" || true

    if [ "${DEPLOY_VERCEL:-1}" = "1" ]; then
      echo "=== [Step 5] Deploying verified Episode #$EPISODE to Vercel (sandikodev) ===" | tee -a "$LOG_DIR/control.log"
      if cd "$ROOT/apps/web-console" && bunx vercel deploy --prod --yes --scope sandikodev 2>&1 | tee -a "$LOG_DIR/control.log"; then
        LD_LIBRARY_PATH="/home/dev/.local/lib/chrome-deps/usr/lib/x86_64-linux-gnu:${LD_LIBRARY_PATH:-}" \
          /home/dev/.local/pipx/venvs/playwright/bin/python "$ROOT/tools/factory/playwright_gate.py" "https://web-console-ecru.vercel.app" "$ARTIFACTS/prod" 2>&1 | tee -a "$LOG_DIR/qa.log" || true
      fi
    fi
  fi
fi

echo "=== $(TZ=Asia/Jakarta date -Iseconds) RL EPISODE #$EPISODE COMPLETE (Reward $REWARD) ===" | tee -a "$LOG_DIR/control.log"

#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOG_DIR="$ROOT/.factory-logs"
ARTIFACTS="/home/dev/.gemini/antigravity-cli/brain/18955945-35ef-49d3-b70a-96daed4ea7f0/scratch/gate"
LOCK_FILE="/tmp/civitas_closed_loop.lock"
RL_FILE="$LOG_DIR/rl_lessons.jsonl"
mkdir -p "$LOG_DIR" "$ARTIFACTS"
touch "$RL_FILE"

if [ -f "$LOCK_FILE" ]; then
  OLD_PID="$(cat "$LOCK_FILE" 2>/dev/null || true)"
  if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
    echo "=== $(TZ=Asia/Jakarta date -Iseconds) SKIP: previous RL cycle PID $OLD_PID still active ===" | tee -a "$LOG_DIR/control.log"
    exit 0
  fi
fi
echo $$ > "$LOCK_FILE"
trap 'rm -f "$LOCK_FILE"' EXIT

resolve_pane() {
  local idx="$1"
  tmux list-panes -t 11:agents -F '#{pane_index} #{pane_id} #{pane_current_command}' 2>/dev/null \
    | awk -v i="$idx" '$1==i {print $2; exit}' || true
}

EPISODE=$(( $(wc -l < "$RL_FILE") + 1 ))
NOW_WIB="$(TZ=Asia/Jakarta date -Iseconds)"
echo "============================================================" | tee -a "$LOG_DIR/control.log"
echo "=== $NOW_WIB RL EPISODE #$EPISODE START ===" | tee -a "$LOG_DIR/control.log"

ENGINE_PANE="$(resolve_pane 1)"
LAST_LESSON="$(tail -n 2 "$RL_FILE" | tr '\n' ' ' | cut -c 1-700 || true)"

cd "$ROOT"
if [ -n "$(git status --porcelain)" ]; then
  echo "=== Worktree has active edits — gating & auditing current changes ===" | tee -a "$LOG_DIR/control.log"
else
  cat > "$LOG_DIR/prompt_engine.txt" <<EOF
RL Episode #$EPISODE (follow skills civitas-studio-council, civitas-world-contract, civitas-rl-loop & AGENTS.md). Prior RL memory: [$LAST_LESSON]. Do ONE surgical improvement under apps/web-console/src/: resolve open issues first (AuditWindow.svelte reasonCode wrapping/readability + unused getRenderStats cleanup), OR advance WorldContract R1/R2 (flowing canal water ripples/blocking OR first enterable Council Hall doorway with hollow interior desk). Rules: strictly typed, zero dead code, NEVER edit .factory-logs/rl_lessons.jsonl (harness computes rewards), run bun run check (0 errors) and summarize changed files.
EOF

  if [ -n "$ENGINE_PANE" ]; then
    echo "=== [Step 1] Dispatching RL Episode #$EPISODE into live TUI pane $ENGINE_PANE ===" | tee -a "$LOG_DIR/control.log"
    bash "$ROOT/tools/factory/tmux_send_turn.sh" "$ENGINE_PANE" "$LOG_DIR/prompt_engine.txt" "opencode" 240 "$LOG_DIR/last_turn_engine.txt"
    cat "$LOG_DIR/last_turn_engine.txt" >> "$LOG_DIR/engine.log" 2>/dev/null || true
  else
    echo "=== [Step 1] Fallback headless opencode/big-pickle ===" | tee -a "$LOG_DIR/control.log"
    opencode run -m opencode/big-pickle "$(cat "$LOG_DIR/prompt_engine.txt")" 2>&1 | tee -a "$LOG_DIR/engine.log" || true
  fi
fi

echo "=== [Step 2] Running Machine + Browser + Motion Gate ===" | tee -a "$LOG_DIR/control.log"
if ! bash "$ROOT/tools/factory/run_gate.sh" "http://127.0.0.1:4173" "$ARTIFACTS" 2>&1 | tee -a "$LOG_DIR/qa.log"; then
  ERR_SNIP="$(tail -n 12 "$LOG_DIR/qa.log" | tr '\r\n"' '   ' | cut -c 1-300)"
  echo "{\"episode\":$EPISODE,\"timestamp_wib\":\"$NOW_WIB\",\"builder\":\"opencode/big-pickle\",\"reward\":-5,\"gate_passed\":false,\"error\":\"$ERR_SNIP\",\"action\":\"reverted\"}" >> "$RL_FILE"
  echo "=== [GATE FAILED -> REWARD -5] Reverting apps/web-console/src ===" | tee -a "$LOG_DIR/control.log"
  git -C "$ROOT" checkout -- apps/web-console/src 2>/dev/null || true
  exit 1
fi

DIFF_STAT="$(git -C "$ROOT" diff --stat HEAD -- apps/web-console/src | tr '\n' ';' | cut -c 1-350 || true)"
MUSE_NOTES="SKIPPED_NO_MUSE_PANE"
REWARD=2
MUSE_PANE="$(resolve_pane 3)"
JUDGE_PANE="$(resolve_pane 2)"

if [ -n "$MUSE_PANE" ] && [ -n "$DIFF_STAT" ]; then
  cat > "$LOG_DIR/prompt_muse.txt" <<EOF
RL Episode #$EPISODE Cross-Check: inspect latest uncommitted changes ($DIFF_STAT) in apps/web-console/src/. Run fast verification for ONLY verifiable dead code, reduceMotion leaks, unused exports/props, or physics/HUD regressions with exact file:line citations. Never edit files. End strictly with STATUS: CLEAN or STATUS: ISSUES_FOUND and list up to 3 top priority next fixes.
EOF
  echo "=== [Step 3a] Cross-checking diff in live Muse TUI pane $MUSE_PANE ===" | tee -a "$LOG_DIR/control.log"
  bash "$ROOT/tools/factory/tmux_send_turn.sh" "$MUSE_PANE" "$LOG_DIR/prompt_muse.txt" "opencode" 180 "$LOG_DIR/last_turn_muse.txt"
  cat "$LOG_DIR/last_turn_muse.txt" >> "$LOG_DIR/slop.log" 2>/dev/null || true
  MUSE_NOTES="$(tail -n 12 "$LOG_DIR/last_turn_muse.txt" | tr '\r\n"' '   ' | cut -c 1-380 || echo 'audited')"
  if echo "$MUSE_NOTES" | grep -q "STATUS: CLEAN"; then
    REWARD=5
  else
    REWARD=3
  fi
fi

# Trigger Judge pane only when Gemini 5h quota > 2% (keeps quota resilient)
if [ -n "$JUDGE_PANE" ] && [ -n "$DIFF_STAT" ]; then
  if agy usage 2>/dev/null | grep -E "Gemini Models.*Five Hour" | grep -qvE "\b[012]%"; then
    cat > "$LOG_DIR/prompt_judge.txt" <<EOF
RL Episode #$EPISODE Visual Judge: inspect fresh Playwright PNGs in $ARTIFACTS/desktop_iso.png, desktop_street3d.png, desktop_windows.png & mobile_iso.png plus gate_report.json. Give concise 7-criterion score (0-2 each) and top 2 UX/3D polish items for Episode #$((EPISODE + 1)). Do not edit code.
EOF
    echo "=== [Step 3b] Scoring captures in live agy Judge pane $JUDGE_PANE ===" | tee -a "$LOG_DIR/control.log"
    bash "$ROOT/tools/factory/tmux_send_turn.sh" "$JUDGE_PANE" "$LOG_DIR/prompt_judge.txt" "agy" 150 "$LOG_DIR/last_turn_judge.txt"
    cat "$LOG_DIR/last_turn_judge.txt" >> "$LOG_DIR/judge.log" 2>/dev/null || true
  fi
fi

echo "{\"episode\":$EPISODE,\"timestamp_wib\":\"$NOW_WIB\",\"builder\":\"opencode/big-pickle\",\"diff\":\"$DIFF_STAT\",\"reward\":$REWARD,\"gate_passed\":true,\"muse_open_issues\":\"$MUSE_NOTES\",\"action\":\"shipped\"}" >> "$RL_FILE"
echo "=== [Step 4] RL Reward +$REWARD recorded -> committing & shipping ===" | tee -a "$LOG_DIR/control.log"

if [ -n "$(git -C "$ROOT" status --porcelain apps/web-console docs assets tools)" ]; then
  git -C "$ROOT" add -A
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

echo "=== $(TZ=Asia/Jakarta date -Iseconds) RL EPISODE #$EPISODE COMPLETE (Reward +$REWARD) ===" | tee -a "$LOG_DIR/control.log"

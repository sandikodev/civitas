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
  tmux capture-pane -t "$pane" -p | tail -n 10 | grep -qE "esc interrupt|Thinking:|Building\.\.\.|esc to cancel|Generating\.\.\."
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

dispatch_with_failover() {
  local role="$1" pane="$2" prompt_file="$3" timeout_sec="$4" out_file="$5"
  local active_model kind=opencode
  active_model="$("$ROOT/tools/factory/model_router.sh" pick "$role")"
  if [[ "$active_model" == agy/* ]]; then kind=agy; fi

  if [ -n "$pane" ]; then
    "$ROOT/tools/factory/model_router.sh" ensure-pane "$role" "$pane" | tee -a "$LOG_DIR/control.log" || true
    active_model="$(python3 -c "import json; print(json.load(open('$LOG_DIR/provider_health.json')).get('active',{}).get('$role','opencode/big-pickle'))" 2>/dev/null || echo "$active_model")"
    kind="opencode"; [[ "$active_model" == agy/* ]] && kind="agy"

    if bash "$ROOT/tools/factory/tmux_send_turn.sh" "$pane" "$prompt_file" "$kind" "$timeout_sec" "$out_file"; then
      if ! grep -qiE "429|resource_exhausted|usage limit reached|quota exceeded|api error|rate limit" "$out_file" 2>/dev/null; then
        "$ROOT/tools/factory/model_router.sh" mark-ok "$role" "$active_model" >/dev/null || true
        return 0
      fi
    fi

    # Failover to next healthy model & retry once
    "$ROOT/tools/factory/model_router.sh" mark-fail "$role" "$active_model" "turn_error_or_429" | tee -a "$LOG_DIR/control.log"
    "$ROOT/tools/factory/model_router.sh" ensure-pane "$role" "$pane" | tee -a "$LOG_DIR/control.log" || true
    active_model="$(python3 -c "import json; print(json.load(open('$LOG_DIR/provider_health.json')).get('active',{}).get('$role','opencode/deepseek-v4.1-flash-free'))" 2>/dev/null || echo "opencode/deepseek-v4.1-flash-free")"
    kind="opencode"; [[ "$active_model" == agy/* ]] && kind="agy"

    if bash "$ROOT/tools/factory/tmux_send_turn.sh" "$pane" "$prompt_file" "$kind" "$timeout_sec" "$out_file"; then
      return 0
    fi
  fi

  # Last-resort headless fallback
  local backup_model
  backup_model="$("$ROOT/tools/factory/model_router.sh" pick "$role")"
  if [[ "$backup_model" != agy/* ]]; then
    opencode run -m "$backup_model" "$(cat "$prompt_file")" >"$out_file" 2>&1 || true
  fi
}

EPISODE=$(( $(wc -l < "$RL_FILE") + 1 ))
NOW_WIB="$(TZ=Asia/Jakarta date -Iseconds)"
echo "============================================================" | tee -a "$LOG_DIR/control.log"
echo "=== $NOW_WIB RL EPISODE #$EPISODE START ===" | tee -a "$LOG_DIR/control.log"

ENGINE_PANE="$(resolve_pane 1)"
if pane_is_busy "$ENGINE_PANE"; then
  echo "=== Engine pane $ENGINE_PANE busy — waiting cleanly before tree check ===" | tee -a "$LOG_DIR/control.log"
  for _ in $(seq 1 45); do
    pane_is_busy "$ENGINE_PANE" || break
    sleep 3
  done
fi

# 0-token pre-indexed symbol map + compact RL lessons
bash "$ROOT/tools/factory/build_context_pack.sh" | tee -a "$LOG_DIR/control.log"

cd "$ROOT"
PRE_DIRTY=0
ACTIVE_ENGINE="$("$ROOT/tools/factory/model_router.sh" pick engine)"
if [ -n "$(git status --porcelain)" ]; then
  PRE_DIRTY=1
  echo "=== Active edits detected — gating & auditing current worktree ===" | tee -a "$LOG_DIR/control.log"
else
  cat > "$LOG_DIR/prompt_engine.txt" <<EOF
RL Episode #$EPISODE: read .factory-logs/context_pack.txt FIRST (has exact symbol line numbers + last 2 RL results; jump straight to target lines to minimize tokens!). Obey AGENTS.md + skills civitas-studio-council & civitas-world-contract. Do ONE small surgical step: fix any open issue in context_pack OR advance WorldContract R2 (enterable building doorway/interior prop or smart traffic yield). Rules: strictly typed, zero dead code, NEVER touch rl_lessons.jsonl, run bun run check (0 errors), summarize files:lines.
EOF

  echo "=== [Step 1] Dispatching compact RL Episode #$EPISODE (engine=$ACTIVE_ENGINE, pane=$ENGINE_PANE) ===" | tee -a "$LOG_DIR/control.log"
  dispatch_with_failover "engine" "$ENGINE_PANE" "$LOG_DIR/prompt_engine.txt" 240 "$LOG_DIR/last_turn_engine.txt"
  cat "$LOG_DIR/last_turn_engine.txt" >> "$LOG_DIR/engine.log" 2>/dev/null || true
fi

echo "=== [Step 2] Running Machine + Browser + Motion Gate ===" | tee -a "$LOG_DIR/control.log"
if ! bash "$ROOT/tools/factory/run_gate.sh" "http://127.0.0.1:4173" "$ARTIFACTS" 2>&1 | tee -a "$LOG_DIR/qa.log"; then
  ERR_SNIP="$(tail -n 10 "$LOG_DIR/qa.log" | tr '\r\n' '  ' | cut -c 1-280)"
  append_rl_record "$EPISODE" "$NOW_WIB" "$ACTIVE_ENGINE" "" "-5" "false" "$ERR_SNIP" "$( [ "$PRE_DIRTY" -eq 1 ] && echo blocked_dirty || echo reverted )"
  if [ "$PRE_DIRTY" -eq 0 ]; then
    echo "=== [GATE FAILED -> REWARD -5] Reverting cycle changes in apps/web-console/src ===" | tee -a "$LOG_DIR/control.log"
    git -C "$ROOT" checkout -- apps/web-console/src 2>/dev/null || true
    git -C "$ROOT" clean -fd -- apps/web-console/src 2>/dev/null || true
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
  git -C "$ROOT" diff -U3 HEAD -- apps/web-console/src | head -n 220 > "$LOG_DIR/current_diff.patch" || true
  cat > "$LOG_DIR/prompt_muse.txt" <<EOF
RL Episode #$EPISODE Diff-Only Audit: read ONLY .factory-logs/current_diff.patch ($APP_STATUS). Check strictly for dead code, unused exports/props, or reduceMotion/physics regressions in the changed lines. Never edit files or rescan the repo. End your response with one verdict word VERDICT_CLEAN or VERDICT_REGRESSION or VERDICT_MINOR and <=2 file:line notes.
EOF
  echo "=== [Step 3a] Diff-only audit in live Muse pane $MUSE_PANE ===" | tee -a "$LOG_DIR/control.log"
  if dispatch_with_failover "muse" "$MUSE_PANE" "$LOG_DIR/prompt_muse.txt" 180 "$LOG_DIR/last_turn_muse.txt"; then
    cat "$LOG_DIR/last_turn_muse.txt" >> "$LOG_DIR/slop.log" 2>/dev/null || true
    # Strip echoed prompt + OpenCode UI chrome before grading verdict
    RESP_CLEAN="$(grep -vE '^(┃|Build ·|Staying open|─+$|▪ oc |\[T[0-9]+_[0-9]+\])' "$LOG_DIR/last_turn_muse.txt" | grep -v "VERDICT_CLEAN or VERDICT_REGRESSION" || true)"
    MUSE_NOTES="$(printf '%s\n' "$RESP_CLEAN" | tail -n 8 | tr '\r\n' '  ' | cut -c 1-420 || echo 'audited')"
    if printf '%s\n' "$RESP_CLEAN" | grep -qE "\bVERDICT_REGRESSION\b|STATUS: REGRESSION"; then
      REWARD=-3
    elif printf '%s\n' "$RESP_CLEAN" | grep -qE "\bVERDICT_CLEAN\b|STATUS: CLEAN"; then
      REWARD=5
    else
      REWARD=2
    fi
  else
    MUSE_NOTES="MUSE_TURN_FAILOVER_OR_TIMEOUT"
  fi
fi

if [ -n "$JUDGE_PANE" ] && [ -n "$APP_STATUS" ]; then
  cat > "$LOG_DIR/prompt_judge.txt" <<EOF
RL Episode #$EPISODE Visual & Dual-View Judge: inspect Playwright captures in $ARTIFACTS/ (desktop_iso.png, desktop_street3d.png, desktop_windows.png, mobile_iso.png) & gate_report.json. Give 7-criterion score (0-2 each) and 1 concrete priority fix for Episode #$((EPISODE + 1)). Do not edit code.
EOF
  echo "=== [Step 3b] Scoring captures in live Judge pane $JUDGE_PANE (auto-failover enabled) ===" | tee -a "$LOG_DIR/control.log"
  dispatch_with_failover "judge" "$JUDGE_PANE" "$LOG_DIR/prompt_judge.txt" 150 "$LOG_DIR/last_turn_judge.txt" || true
  cat "$LOG_DIR/last_turn_judge.txt" >> "$LOG_DIR/judge.log" 2>/dev/null || true
fi

append_rl_record "$EPISODE" "$NOW_WIB" "$ACTIVE_ENGINE" "${DIFF_STAT:-$APP_STATUS}" "$REWARD" "true" "$MUSE_NOTES" "shipped"
echo "=== [Step 4] RL Reward $REWARD recorded -> committing & shipping ===" | tee -a "$LOG_DIR/control.log"

if [ -n "$(git -C "$ROOT" status --porcelain apps/web-console docs assets tools)" ]; then
  git -C "$ROOT" add -A -- apps/web-console docs assets tools README.md
  if [ -n "$(git -C "$ROOT" diff --cached --name-only)" ]; then
    COMMIT_TS="$(TZ=Asia/Jakarta date +%Y%m%d-%H%M)"
    git -C "$ROOT" commit -m "feat(rl-ep$EPISODE): closed-loop polish + world improvements ($COMMIT_TS)"
    git -C "$ROOT" push origin master 2>&1 | tee -a "$LOG_DIR/control.log" || true

    if [ "${DEPLOY_VERCEL:-0}" = "1" ]; then
      echo "=== [Step 5] Deploying verified Episode #$EPISODE to Vercel (sandikodev) ===" | tee -a "$LOG_DIR/control.log"
      if cd "$ROOT/apps/web-console" && bunx vercel deploy --prod --yes --scope sandikodev 2>&1 | tee -a "$LOG_DIR/control.log"; then
        LD_LIBRARY_PATH="/home/dev/.local/lib/chrome-deps/usr/lib/x86_64-linux-gnu:${LD_LIBRARY_PATH:-}" \
          /home/dev/.local/pipx/venvs/playwright/bin/python "$ROOT/tools/factory/playwright_gate.py" "https://web-console-ecru.vercel.app" "$ARTIFACTS/prod" 2>&1 | tee -a "$LOG_DIR/qa.log" || true
      fi
    fi
  fi
fi

echo "=== $(TZ=Asia/Jakarta date -Iseconds) RL EPISODE #$EPISODE COMPLETE (Reward $REWARD) ===" | tee -a "$LOG_DIR/control.log"

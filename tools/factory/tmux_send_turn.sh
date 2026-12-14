#!/usr/bin/env bash
set -euo pipefail

PANE="${1:?usage: tmux_send_turn.sh <pane_id> <prompt_file> <opencode|agy> [timeout_sec] [out_file]}"
PROMPT_FILE="${2:?missing prompt_file}"
KIND="${3:-opencode}"
TIMEOUT_SEC="${4:-240}"
OUT_FILE="${5:-}"

if ! tmux display-message -p -t "$PANE" '#{pane_id}' >/dev/null 2>&1; then
  echo "ERROR: pane $PANE not found" >&2
  exit 1
fi

is_busy() {
  local cap
  cap="$(tmux capture-pane -t "$PANE" -p | tail -n 14 || true)"
  if [ "$KIND" = "opencode" ]; then
    echo "$cap" | grep -qE "esc interrupt|Thinking:|Building\.\.\."
  else
    echo "$cap" | grep -qE "esc to cancel|Generating\.\.\.|Reading file|Searching|Running"
  fi
}

# Wait briefly if pane is still finishing a prior turn
for _ in $(seq 1 15); do
  if ! is_busy; then break; fi
  sleep 2
done

SINGLE_LINE="$(tr '\r\n' '  ' < "$PROMPT_FILE" | sed -E 's/[[:space:]]+/ /g; s/^ //; s/ $//')"
tmux set-buffer -b "civitas_rl_prompt" -- "$SINGLE_LINE"
tmux paste-buffer -d -b "civitas_rl_prompt" -t "$PANE"
sleep 0.4
tmux send-keys -t "$PANE" Enter

# Give the TUI time to register the prompt & show spinner
sleep 5

START_TS="$(date +%s)"
IDLE_STREAK=0
PREV_HASH=""

while true; do
  NOW_TS="$(date +%s)"
  ELAPSED=$((NOW_TS - START_TS))
  if [ "$ELAPSED" -ge "$TIMEOUT_SEC" ]; then
    echo "WARN: pane $PANE timed out after ${TIMEOUT_SEC}s" >&2
    break
  fi

  SNAP="$(tmux capture-pane -t "$PANE" -p | grep -v '^$' | tail -n 30 || true)"
  CUR_HASH="$(printf '%s' "$SNAP" | sha256sum | cut -d' ' -f1)"

  if ! is_busy && [ "$CUR_HASH" = "$PREV_HASH" ]; then
    IDLE_STREAK=$((IDLE_STREAK + 1))
  else
    IDLE_STREAK=0
  fi

  # 2 consecutive unchanged non-busy polls (~8s) means turn cleanly completed
  if [ "$IDLE_STREAK" -ge 2 ]; then
    break
  fi

  PREV_HASH="$CUR_HASH"
  sleep 4
done

if [ -n "$OUT_FILE" ]; then
  tmux capture-pane -t "$PANE" -p -S -80 | grep -v '^$' | tail -n 45 > "$OUT_FILE" || true
fi

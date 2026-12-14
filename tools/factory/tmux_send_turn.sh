#!/usr/bin/env bash
set -euo pipefail

PANE="${1:?usage: tmux_send_turn.sh <pane_id> <prompt_file> <opencode|agy> [timeout_sec] [out_file]}"
PROMPT_FILE="${2:?missing prompt_file}"
KIND="${3:-opencode}"
TIMEOUT_SEC="${4:-240}"
OUT_FILE="${5:-}"
BUF="civitas_rl_$$"
NONCE="T$(date +%s)_$$"

if ! tmux display-message -p -t "$PANE" '#{pane_id}' >/dev/null 2>&1; then
  echo "ERROR: pane $PANE not found" >&2
  exit 1
fi

verify_tui_signature() {
  local tail_txt
  tail_txt="$(tmux capture-pane -t "$PANE" -p | tail -n 10 || true)"
  if [ "$KIND" = "opencode" ]; then
    echo "$tail_txt" | grep -qE "OpenCode|ctrl\+p menu|oc mini"
  else
    echo "$tail_txt" | grep -qE "for shortcuts|shift\+tab|Auto mode:"
  fi
}

is_busy() {
  local cap
  cap="$(tmux capture-pane -t "$PANE" -p | tail -n 12 || true)"
  if [ "$KIND" = "opencode" ]; then
    echo "$cap" | grep -qE "esc interrupt|Thinking:|Building\.\.\."
  else
    echo "$cap" | grep -qE "esc to cancel|Generating\.\.\.|Reading file|Searching|Running"
  fi
}

if ! verify_tui_signature; then
  echo "ERROR: pane $PANE is not running expected $KIND TUI (refusing to paste into raw shell)" >&2
  exit 2
fi

# Wait up to 60s for any active turn to finish cleanly; fail nonzero if still wedged
IDLE_OK=0
for _ in $(seq 1 30); do
  if ! is_busy; then
    IDLE_OK=1
    break
  fi
  sleep 2
done
if [ "$IDLE_OK" -ne 1 ]; then
  echo "ERROR: pane $PANE remained busy for 60s before dispatch" >&2
  exit 3
fi

SINGLE_LINE="[$NONCE] $(tr '\r\n' '  ' < "$PROMPT_FILE" | sed -E 's/[[:space:]]+/ /g; s/^ //; s/ $//')"
tmux set-buffer -b "$BUF" -- "$SINGLE_LINE"
tmux paste-buffer -p -d -b "$BUF" -t "$PANE"
sleep 0.9
tmux send-keys -t "$PANE" C-m

# Confirm submission (retry C-m once if paste still waits in box without starting)
STARTED=0
for attempt in 1 2 3 4; do
  sleep 2
  if is_busy; then
    STARTED=1
    break
  fi
  if [ "$attempt" -eq 2 ]; then
    tmux send-keys -t "$PANE" C-m
  fi
done
if [ "$STARTED" -ne 1 ]; then
  # Check if it already answered fast enough with nonce visible
  if ! tmux capture-pane -t "$PANE" -p -S -60 | grep -qF "[$NONCE]"; then
    echo "ERROR: prompt failed to submit cleanly in pane $PANE" >&2
    exit 4
  fi
fi

START_TS="$(date +%s)"
IDLE_STREAK=0
PREV_HASH=""
COMPLETED=0

while true; do
  NOW_TS="$(date +%s)"
  ELAPSED=$((NOW_TS - START_TS))
  if [ "$ELAPSED" -ge "$TIMEOUT_SEC" ]; then
    echo "ERROR: pane $PANE timed out after ${TIMEOUT_SEC}s" >&2
    break
  fi

  SNAP="$(tmux capture-pane -t "$PANE" -p | grep -v '^$' | tail -n 30 || true)"
  CUR_HASH="$(printf '%s' "$SNAP" | sha256sum | cut -d' ' -f1)"

  if ! is_busy && [ "$CUR_HASH" = "$PREV_HASH" ]; then
    IDLE_STREAK=$((IDLE_STREAK + 1))
  else
    IDLE_STREAK=0
  fi

  if [ "$IDLE_STREAK" -ge 2 ]; then
    COMPLETED=1
    break
  fi

  PREV_HASH="$CUR_HASH"
  sleep 4
done

if [ -n "$OUT_FILE" ]; then
  tmux capture-pane -t "$PANE" -p -S -200 \
    | awk -v tok="[$NONCE]" '{buf[NR]=$0} /./ {last=NR} $0 ~ tok {start=NR} END { if (!start) start=(last>45?last-44:1); for (i=start;i<=last;i++) if (buf[i]!="") print buf[i] }' \
    > "$OUT_FILE" || true
fi

if [ "$COMPLETED" -ne 1 ]; then
  exit 5
fi

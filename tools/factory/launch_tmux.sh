#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SESSION="civitas-factory"
LOG_DIR="$ROOT/.factory-logs"
mkdir -p "$LOG_DIR"
touch "$LOG_DIR"/{control,engine,ui,assets,qa,judge,slop}.log

if tmux has-session -t "$SESSION" 2>/dev/null; then
  echo "[tmux] Session '$SESSION' already active."
  tmux list-windows -t "$SESSION"
  exit 0
fi

# Window: control (Lead + Live Git/Status Watch)
P_CTRL="$(tmux new-session -d -P -F '#{pane_id}' -s "$SESSION" -n control -c "$ROOT")"
tmux send-keys -t "$P_CTRL" \
  "echo '=== CIVITAS FACTORY: LEAD CONTROL ==='; tail -F $LOG_DIR/control.log" C-m
P_WATCH="$(tmux split-window -h -P -F '#{pane_id}' -t "$P_CTRL" -c "$ROOT")"
tmux send-keys -t "$P_WATCH" \
  "watch -n 5 'git -C $ROOT status -s; echo \"--- COMMITS ---\"; git -C $ROOT log --oneline -8; echo \"--- GLB MODELS ---\"; ls -lh $ROOT/apps/web-console/static/models 2>/dev/null | head -n 14'" C-m

# Window: engine (Three.js 3D Engine + Vite Dev Server)
P_ENG="$(tmux new-window -d -P -F '#{pane_id}' -t "$SESSION" -n engine -c "$ROOT/apps/web-console")"
tmux send-keys -t "$P_ENG" \
  "echo '=== 3D ENGINE PANE (Three.js + Dual Camera Rig) ==='; tail -F $LOG_DIR/engine.log" C-m
P_VITE="$(tmux split-window -h -P -F '#{pane_id}' -t "$P_ENG" -c "$ROOT/apps/web-console")"
tmux send-keys -t "$P_VITE" \
  "echo '=== VITE DEV :5173 ==='; bun run dev -- --port 5173" C-m

# Window: ui-win (Draggable Windows + Modals + svelte-check)
P_UI="$(tmux new-window -d -P -F '#{pane_id}' -t "$SESSION" -n ui-win -c "$ROOT/apps/web-console")"
tmux send-keys -t "$P_UI" \
  "echo '=== WINDOW / MODAL AGENT LOG ==='; tail -F $LOG_DIR/ui.log" C-m
P_CHK="$(tmux split-window -h -P -F '#{pane_id}' -t "$P_UI" -c "$ROOT/apps/web-console")"
tmux send-keys -t "$P_CHK" \
  "bunx svelte-check --tsconfig ./tsconfig.json --watch" C-m

# Window: assets (Sculta-3D Procedural GLB Factory)
P_AST="$(tmux new-window -d -P -F '#{pane_id}' -t "$SESSION" -n assets -c "$ROOT")"
tmux send-keys -t "$P_AST" \
  "echo '=== SCULTA-3D ASSET BUILDER (big-pickle) ==='; tail -F $LOG_DIR/assets.log" C-m
P_AST_W="$(tmux split-window -h -P -F '#{pane_id}' -t "$P_AST" -c "$ROOT")"
tmux send-keys -t "$P_AST_W" \
  "watch -n 8 'ls -la $ROOT/assets/3d/recipes $ROOT/apps/web-console/static/models 2>/dev/null || true'" C-m

# Window: qa (Playwright Chromium E2E + Telemetry)
P_QA="$(tmux new-window -d -P -F '#{pane_id}' -t "$SESSION" -n qa -c "$ROOT")"
tmux send-keys -t "$P_QA" \
  "echo '=== HEADLESS CHROMIUM QA GATE ==='; tail -F $LOG_DIR/qa.log" C-m

# Window: judge (Opus/Sonnet Judge + Muse Slop Hunter)
P_JDG="$(tmux new-window -d -P -F '#{pane_id}' -t "$SESSION" -n judge -c "$ROOT")"
tmux send-keys -t "$P_JDG" \
  "echo '=== CLAUDE OPUS + SONNET ANTI-SLOP JUDGE ==='; tail -F $LOG_DIR/judge.log" C-m
P_SLP="$(tmux split-window -h -P -F '#{pane_id}' -t "$P_JDG" -c "$ROOT")"
tmux send-keys -t "$P_SLP" \
  "echo '=== MUSE SLOP HUNTER ==='; tail -F $LOG_DIR/slop.log" C-m

tmux select-window -t "$SESSION:control"
echo "[tmux] Launched '$SESSION' cleanly. Attach with: tmux attach -t $SESSION"
tmux list-windows -t "$SESSION"

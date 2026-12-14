#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOG_DIR="$ROOT/.factory-logs"
mkdir -p "$LOG_DIR"

echo "=== $(TZ=Asia/Jakarta date -Iseconds) RL AUTONOMOUS LOOP ARMED UNTIL 18:00 WIB ===" | tee -a "$LOG_DIR/control.log"

while [ "$(TZ=Asia/Jakarta date +%H%M)" -lt 1800 ]; do
  bash "$ROOT/tools/factory/rl_closed_loop.sh" || true
  if [ "$(TZ=Asia/Jakarta date +%H%M)" -ge 1800 ]; then
    break
  fi
  echo "=== $(TZ=Asia/Jakarta date -Iseconds) NEXT RL EPISODE IN 90s ===" | tee -a "$LOG_DIR/control.log"
  sleep 90
done

echo "=== $(TZ=Asia/Jakarta date -Iseconds) 18:00 WIB REACHED — RL LOOP COMPLETE ===" | tee -a "$LOG_DIR/control.log"

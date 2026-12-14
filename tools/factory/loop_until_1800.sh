#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOG_DIR="$ROOT/.factory-logs"
mkdir -p "$LOG_DIR"

echo "=== $(TZ=Asia/Jakarta date -Iseconds) AUTONOMOUS LOOP ARMED UNTIL 18:00 WIB ===" | tee -a "$LOG_DIR/control.log"

while true; do
  NOW_HHMM="$(TZ=Asia/Jakarta date +%H%M)"
  if [ "$NOW_HHMM" -ge 1800 ]; then
    echo "=== $(TZ=Asia/Jakarta date -Iseconds) 18:00 WIB REACHED — LOOP COMPLETE ===" | tee -a "$LOG_DIR/control.log"
    break
  fi

  bash "$ROOT/tools/factory/closed_loop.sh" || true

  NOW_HHMM="$(TZ=Asia/Jakarta date +%H%M)"
  if [ "$NOW_HHMM" -ge 1800 ]; then
    echo "=== $(TZ=Asia/Jakarta date -Iseconds) 18:00 WIB REACHED — LOOP COMPLETE ===" | tee -a "$LOG_DIR/control.log"
    break
  fi

  echo "=== $(TZ=Asia/Jakarta date -Iseconds) NEXT CYCLE IN 10 MINUTES ===" | tee -a "$LOG_DIR/control.log"
  sleep 600
done

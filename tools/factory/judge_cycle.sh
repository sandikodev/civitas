#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOG_DIR="$ROOT/.factory-logs"
ARTIFACTS="${1:-/home/dev/.gemini/antigravity-cli/brain/18955945-35ef-49d3-b70a-96daed4ea7f0/scratch/gate}"
mkdir -p "$LOG_DIR"

echo "=== $(date -Iseconds) START JUDGE CYCLE ===" | tee -a "$LOG_DIR/judge.log" "$LOG_DIR/slop.log"

DIFF_SUMMARY="$(git -C "$ROOT" status --short; echo '---'; git -C "$ROOT" diff --stat HEAD)"
DIFF_BODY="$({ git -C "$ROOT" diff -U2 HEAD || true; } | head -n 450)"
GATE_JSON="$(cat "$ARTIFACTS/gate_report.json" 2>/dev/null || echo '{"passed":false}')"

# 1. Gemini Architecture & Anti-Slop Visual Judge (inspects gate telemetry + PNGs)
agy --model gemini-4-neon-medium --effort medium --dangerously-skip-permissions --disable-slash-commands --print \
"You are Chief Rubric & Anti-Slop Visual Judge for CIVITAS. Output concise Markdown verdicts directly to stdout (do NOT create files).
Read these live Playwright screenshots:
- $ARTIFACTS/desktop_iso.png
- $ARTIFACTS/desktop_windows.png
- $ARTIFACTS/desktop_street3d.png
- $ARTIFACTS/tablet_iso.png
- $ARTIFACTS/mobile_iso.png
- $ARTIFACTS/mobile_street3d.png

Score 0-2 on each (PASS >= 12/14, zero 0s allowed):
1. >=60% 3D viewport unobstructed in Iso & Street 3D
2. Zero full-screen backdrop modals blocking Audit/Ledger/Parcel
3. Genuine draggable WindowFrame chrome + crisp <=14pt contrast
4. Zero HUD/Window/Button collisions on Desktop (1280x800), Tablet (1024x768), and Mobile (390x844)
5. Distinct 3D Sculta GLB silhouettes (Water Plant, Health Post, Solar Lamps, Culvert, Bridge, School, Council Hall, Inspection Drone)
6. Exact integer IDR formatting & truthful OnHold/WASM states
7. Machine + Playwright telemetry pass: $GATE_JSON

Diff stats:
$DIFF_SUMMARY" 2>&1 | tee -a "$LOG_DIR/judge.log" &
PID_JUDGE=$!

# 2. Muse Adversarial Slop Hunter
opencode run -m opencode/muse-ember-1.1-free \
"Act as Adversarial Slop Hunter on the current CIVITAS workspace under /home/dev/project/civitas/apps/web-console/src/. List ONLY verifiable dead code, unused components/files, duplicated helpers, or fake/placeholder UI copy with exact file:line citations. Say CLEAN if none.
Status:
$DIFF_SUMMARY" 2>&1 | tee -a "$LOG_DIR/slop.log" &
PID_MUSE=$!

wait $PID_JUDGE $PID_MUSE
echo "=== $(date -Iseconds) END JUDGE CYCLE ===" | tee -a "$LOG_DIR/judge.log" "$LOG_DIR/slop.log"

#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
URL="${1:-http://127.0.0.1:4173}"
ARTIFACT_DIR="${2:-/home/dev/.gemini/antigravity-cli/brain/18955945-35ef-49d3-b70a-96daed4ea7f0/scratch/gate}"
mkdir -p "$ARTIFACT_DIR"

echo "=== [1/4] Rust Formatting Gate ==="
cd "$ROOT"
cargo fmt --check

echo "=== [2/4] Web Console Test, Typecheck, Build ==="
cd "$ROOT/apps/web-console"
bun run check
bun run build

echo "=== [3/4] Static GLB Asset Gate ==="
node -e '
const fs = require("fs");
const path = require("path");
const manifestPath = path.join(process.argv[1], "assets/3d/manifest.json");
if (!fs.existsSync(manifestPath)) { console.error("Missing manifest.json"); process.exit(1); }
const m = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const keys = Object.keys(m.models || {});
if (keys.length === 0) { console.error("No GLB models in manifest"); process.exit(1); }
let total = 0;
for (const k of keys) {
  const f = path.join(process.argv[1], "apps/web-console/static", m.models[k].file);
  if (!fs.existsSync(f)) { console.error("Missing GLB:", f); process.exit(1); }
  const b = fs.statSync(f).size;
  if (b < 200 || b > 2 * 1024 * 1024) { console.error("Bad GLB size:", k, b); process.exit(1); }
  total += b;
}
console.log(`GLB gate PASS: ${keys.length} models, ${(total / 1024).toFixed(1)} KB total`);
' "$ROOT"

echo "=== [4/4] Headless Chromium Playwright Gate ($URL) ==="
if [ "$URL" = "http://127.0.0.1:4173" ]; then
  cd "$ROOT/apps/web-console"
  bunx vite preview --host 127.0.0.1 --port 4173 --strictPort >"$ARTIFACT_DIR/preview.log" 2>&1 &
  PREVIEW_PID=$!
  trap 'kill $PREVIEW_PID 2>/dev/null || true' EXIT
  sleep 2
fi

LD_LIBRARY_PATH="/home/dev/.local/lib/chrome-deps/usr/lib/x86_64-linux-gnu:${LD_LIBRARY_PATH:-}" \
  /home/dev/.local/pipx/venvs/playwright/bin/python "$ROOT/tools/factory/playwright_gate.py" "$URL" "$ARTIFACT_DIR"

echo "=== MACHINE + BROWSER GATES PASSED ==="

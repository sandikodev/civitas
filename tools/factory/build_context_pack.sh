#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOG_DIR="$ROOT/.factory-logs"
PACK="$LOG_DIR/context_pack.txt"
RL_FILE="$LOG_DIR/rl_lessons.jsonl"
mkdir -p "$LOG_DIR"

python3 - "$ROOT" "$RL_FILE" "$PACK" <<'PY'
import json, pathlib, re, sys

root = pathlib.Path(sys.argv[1])
rl_path = pathlib.Path(sys.argv[2])
out_path = pathlib.Path(sys.argv[3])
src_dir = root / "apps/web-console/src/lib"

lines = [
    "# CIVITAS COMPACT CONTEXT PACK (0-token pre-indexed map)",
    "Rules: Read only target line ranges below; never scan whole repo; never touch rl_lessons.jsonl.",
    "",
    "## Symbol Line Index (apps/web-console/src/lib)",
]

sig_re = re.compile(r"^(?:export\s+)?(?:async\s+)?(?:function|class|interface|type|const)\s+([A-Za-z0-9_]+)")
for p in sorted(src_dir.rglob("*")):
    if not p.is_file() or p.suffix not in (".ts", ".svelte") or "wasm-pkg" in str(p) or p.name.endswith(".test.ts"):
        continue
    rel = p.relative_to(root)
    txt = p.read_text(errors="ignore").splitlines()
    syms = []
    for idx, line in enumerate(txt, 1):
        m = sig_re.match(line.strip())
        if m:
            syms.append(f"{m.group(1)}:{idx}")
    lines.append(f"- {rel} ({len(txt)}L): {', '.join(syms[:12])}")

lines.append("")
lines.append("## Recent RL Lessons (last 3)")
if rl_path.exists():
    rows = [r.strip() for r in rl_path.read_text(errors="ignore").splitlines() if r.strip()]
    for raw in rows[-3:]:
        try:
            d = json.loads(raw)
            lines.append(
                f"- ep={d.get('episode')} reward={d.get('reward')} ok={d.get('gate_passed')} "
                f"diff={str(d.get('diff',''))[:90]} notes={str(d.get('muse_open_issues',''))[:160]}"
            )
        except Exception:
            lines.append(f"- {raw[:180]}")

out_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"Context pack built: {out_path} ({out_path.stat().st_size} bytes)")
PY

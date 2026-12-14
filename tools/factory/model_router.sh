#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
LOG_DIR="$ROOT/.factory-logs"
HEALTH_FILE="$LOG_DIR/provider_health.json"
mkdir -p "$LOG_DIR"

CMD="${1:?usage: model_router.sh <pick|mark-fail|mark-ok|ensure-pane|status> ...}"
shift || true

python3 - "$HEALTH_FILE" "$ROOT" "$CMD" "$@" <<'PY'
import json, os, pathlib, re, subprocess, sys, time

health_path = pathlib.Path(sys.argv[1])
root = pathlib.Path(sys.argv[2])
cmd = sys.argv[3]
args = sys.argv[4:]

LADDERS = {
    "engine": [
        "opencode/big-pickle",
        "nvidia/mistralai/mistral-large-4-1t-a52b",
        "opencode/flint-v1.1-free",
        "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b",
        "openrouter/openrouter/free",
        "agy/gemini-4-neon-medium",
    ],
    "muse": [
        "opencode/muse-ember-1.1-free",
        "opencode/flint-v1.1-free",
        "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b",
        "openrouter/openrouter/free",
    ],
    "judge": [
        "agy/gemini-4-neon-medium",
        "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b",
        "nvidia/mistralai/mistral-large-4-1t-a52b",
        "openrouter/openrouter/free",
    ],
}

def load_state():
    if health_path.exists():
        try:
            return json.loads(health_path.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"models": {}, "active": {}}

def save_state(state):
    tmp = health_path.with_suffix(".tmp")
    tmp.write_text(json.dumps(state, indent=2), encoding="utf-8")
    tmp.replace(health_path)

def agy_gemini_ok():
    try:
        out = subprocess.check_output(["agy", "usage"], text=True, timeout=10, stderr=subprocess.STDOUT)
        for line in out.splitlines():
            if "Gemini Models" in line and "Five Hour" in line:
                m = re.search(r"(\d+)%", line)
                if m:
                    return int(m.group(1)) > 2
    except Exception:
        pass
    return False

def pick_model(state, role):
    now = time.time()
    ladder = LADDERS.get(role, LADDERS["engine"])
    models = state.setdefault("models", {})
    for m in ladder:
        info = models.get(m, {})
        if info.get("cooldown_until", 0) > now:
            continue
        if m.startswith("agy/") and not agy_gemini_ok():
            # Cool down agy for 10 min when <= 2% remaining
            models[m] = {"cooldown_until": now + 600, "fails": info.get("fails", 0) + 1, "reason": "5h quota <= 2%"}
            save_state(state)
            continue
        state.setdefault("active", {})[role] = m
        save_state(state)
        return m
    # All cooled down: return least-recently-failed model so factory never deadlocks
    best = min(ladder, key=lambda m: models.get(m, {}).get("cooldown_until", 0))
    state.setdefault("active", {})[role] = best
    save_state(state)
    return best

def capture_pane(pane):
    try:
        return subprocess.check_output(["tmux", "capture-pane", "-t", pane, "-p", "-S", "-40"], text=True, timeout=4)
    except Exception:
        return ""

def detect_pane_failure(text):
    low = text.lower()
    patterns = [
        ("rate_limit_429", r"429|resource_exhausted|free usage limit|five hour limit|usage limit reached|connect a provider|subscribe to opencode go|rate.?limit|quota exceeded|too many requests"),
        ("provider_error", r"api error|econnrefused|service unavailable|503 |502 |model not found|authentication required|unauthorized|authentication token is invalid|no active credentials|reached its end of life"),
    ]
    for reason, pat in patterns:
        if re.search(pat, low):
            return reason
    return None

def detect_context_pct(text):
    # Matches OpenCode footer e.g. "70.2K (35%)" or "160.0K (15%)"
    m = re.findall(r"\b\d+(?:\.\d+)?[KM]\s+\((\d+)%\)", text)
    return int(m[-1]) if m else 0

def respawn_pane(pane, model, role):
    if model.startswith("agy/"):
        agy_m = model.split("/", 1)[1]
        cmd_str = f"agy --model {agy_m} --effort low --dangerously-skip-permissions; exec zsh"
        title = f"JUDGE · {model}"
    else:
        cmd_str = f"opencode mini -m {model}; exec zsh"
        title = f"{role.upper()} · {model}"
    subprocess.run(["tmux", "respawn-pane", "-k", "-t", pane, "-c", str(root), cmd_str], check=False)
    subprocess.run(["tmux", "select-pane", "-t", pane, "-T", title], check=False)
    time.sleep(3)

state = load_state()

if cmd == "pick":
    role = args[0] if args else "engine"
    print(pick_model(state, role))

elif cmd == "mark-fail":
    role, model = args[0], args[1]
    reason = " ".join(args[2:]) if len(args) > 2 else "error"
    now = time.time()
    prev = state.setdefault("models", {}).get(model, {})
    fails = prev.get("fails", 0) + 1
    cooldown = min(3600, 900 * (2 ** min(2, fails - 1)))
    state["models"][model] = {"cooldown_until": now + cooldown, "fails": fails, "reason": reason[:120]}
    save_state(state)
    nxt = pick_model(state, role)
    print(f"FAILOVER {role}: {model} ({reason}) -> cooldown {cooldown}s -> next={nxt}")

elif cmd == "mark-ok":
    role, model = args[0], args[1]
    if model in state.get("models", {}):
        state["models"][model] = {"cooldown_until": 0, "fails": 0, "reason": "ok"}
    state.setdefault("active", {})[role] = model
    save_state(state)
    print(f"OK {role}: {model}")

elif cmd == "ensure-pane":
    role, pane = args[0], args[1]
    cap = capture_pane(pane)
    current = state.get("active", {}).get(role) or LADDERS[role][0]
    fail = detect_pane_failure(cap)
    ctx_pct = detect_context_pct(cap)
    shell_dead = ("OpenCode" not in cap and "ctrl+p menu" not in cap and "for shortcuts" not in cap and "Auto mode:" not in cap)

    if fail:
        now = time.time()
        prev = state.setdefault("models", {}).get(current, {})
        fails = prev.get("fails", 0) + 1
        state["models"][current] = {"cooldown_until": now + min(3600, 900 * (2 ** min(2, fails - 1))), "fails": fails, "reason": fail}
        save_state(state)
        nxt = pick_model(state, role)
        respawn_pane(pane, nxt, role)
        print(f"FAILOVER_RESPAWN {role} {pane}: {current} ({fail}) -> {nxt}")
    elif current.startswith("agy/") and not agy_gemini_ok():
        nxt = pick_model(state, role)
        if nxt != current:
            respawn_pane(pane, nxt, role)
            print(f"QUOTA_SWITCH {role} {pane}: {current} -> {nxt}")
        else:
            print(f"KEEP {role} {pane}: {current}")
    elif ctx_pct >= 45 or shell_dead:
        nxt = pick_model(state, role)
        respawn_pane(pane, nxt, role)
        reason = f"ctx={ctx_pct}%" if ctx_pct >= 45 else "tui_exited"
        print(f"ROTATE_RESPAWN {role} {pane} ({reason}): -> {nxt}")
    else:
        print(f"HEALTHY {role} {pane}: {current} (ctx={ctx_pct}%)")

elif cmd == "status":
    print(json.dumps(state, indent=2))
PY

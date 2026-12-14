# `sandikodev` Multi-Agent Auto-Evolution Factory Workflow

> **Purpose:** Blueprint & operating manual for `sandikodev`, autonomous coding agents, and open-source contributors showing how CIVITAS is designed, built, verified, and continuously evolved by a coordinated multi-model `tmux` agent factory without collapsing into "AI slop."
>
> **V2 Evolution Blueprint:** See [HOLISTIC_GAME_AGENT_COUNCIL.md](HOLISTIC_GAME_AGENT_COUNCIL.md) for the **9-Agent Studio Council**, Debate -> Compromise protocol, Dual-Scale Enterable 3D World Contract, and Closed-Loop Reinforcement Learning (`rl_lessons.jsonl`) architecture.

---

## 1. Core Philosophy: Human Monitors, Systems Enforce, Agents Crosscheck

Building a dual-perspective WebAssembly city simulation (`Governor Isometric 3D` + `Citizen First-Person Street 3D`) in pure code fails fast when a single LLM builds unchecked dashboards and calls them "done." This workflow flips that dynamic:

1. **No Self-Grading:** The model that writes code **never** scores its own UI or architecture.
2. **Independent Adversarial Cross-Check:** Builders (`Sonnet`, `Big-Pickle`, `Gemini`) are separated from Architectural Judges (`Opus`), Visual Anti-Slop Judges (`Sonnet` viewing real headless Chromium screenshots), and Dead-Code/Fake-Claim Hunters (`Muse`).
3. **Machine Gates Before LLM Eyes:** No human or judge wastes tokens reviewing code that fails `cargo fmt --check`, `bun test`, `svelte-check`, `vite build`, or headless Chromium DOM/console checks.
4. **Rust WASM Remains Authority:** Neither TypeScript nor Three.js nor procedural 3D assets decide money, approvals, or Separation of Duties (`SoD`). Every consequence passes through `civitas-wasm` (`crates/civitas-wasm`).
5. **100% Live `tmux` Observability:** Every running agent, build watcher, procedural 3D asset compiler, Playwright runner, and judge verdict streams live inside dedicated panes of `tmux session civitas-factory`.

---

## 2. Model Specialization & Effort Tuning

Different tasks require different cognitive budgets so token usage stays lean while complex math, architecture, and anti-slop visual judgment get maximum precision.

| Role | Provider / Model | Reasoning Effort | Responsibility | File Ownership / Scope |
|---|---|---|---|---|
| **Lead / Integrator** | `agy` (`claude-opus-5-5-high` / Orchestrator) | `high` (for planning/merge) | Slices milestones (`I1`–`I5`), arbitrates judge ties, performs `--no-ff` integration merges | `TASKS.md`, `PROJECT_STATUS.md`, integration branch |
| **3D Engine Builder** | `agy` (`claude-sonnet-5-5-high`) | `high` | Three.js `WebGLRenderer`, dual camera rigs (`GovernorRig` + `CitizenRig`), raycast picking, BVH collisions, LOD | `apps/web-console/src/lib/three/**`, `CivitasViewport.svelte` |
| **Game UI & Window Builder** | `agy` (`claude-sonnet-5-5-medium`) | `medium` | `WindowManager`, draggable `WindowFrame`, mobile bottom sheets, 7 blocking Modals, Pinned HUD wiring | `apps/web-console/src/lib/ui/windows/**`, `+page.svelte` |
| **Procedural 3D Asset Agent** | `opencode` (`opencode/big-pickle`) | default | Authoring deterministic `.sculta` recipes, exporting `.glb`/`.blend`, quad PNG renders, `--critique` & `gltf-transform` optimization | `assets/3d/**`, `apps/web-console/static/models/**` |
| **QA & Browser Verifier** | `agy` (`gemini-4-neon-medium`) + Playwright Chromium | `medium` | Running headless Chromium (`chromium` + `chrome-deps`), bounding-box overlap & console=0 assertions, desktop/tablet/mobile captures | `apps/web-console/tests/**`, `tools/factory/verify_*.py` |
| **Chief Rubric Judge** | `agy` (`claude-opus-5-5-medium`) | `medium` | Reviews **only** `git diff` + test logs + rubric (no author chat context) | Read-only |
| **Anti-Slop Visual Judge** | `agy` (`claude-sonnet-5-5-low`) | `low` | Evaluates rendered desktop & mobile screenshots against the 14-point Anti-Slop Rubric | Read-only (image + rubric input) |
| **Slop Hunter (2nd Opinion)** | `opencode` (`opencode/muse-ember-1.1-free`) | default | Scans diffs for dead code, duplicated helpers, unused CSS, invented APIs, or fake claims | Read-only |

---

## 3. Agent Skills Stack

Installed globally (`~/.agents/skills/`) and locally (`~/.gemini/config/skills/`) so every agent operates with concrete domain standards rather than generic boilerplate:

- **Three.js Rendering (`cloudai-x/threejs-skills`):**
  - `threejs-fundamentals`, `threejs-geometry`, `threejs-materials`, `threejs-lighting`, `threejs-interaction`, `threejs-loaders`, `threejs-shaders`, `threejs-animation`
- **Game Feel & Spatial HUD (`gamedev-skills/awesome-gamedev-agent-skills`):**
  - `game-ui-ux`, `game-feel`, `level-design`, `performance-optimization`
- **3D Modeling & Export (`roble3/cc-blender-skill` + `sculta-3d@0.4.6`):**
  - `blender-modeling`, `blender-materials`, `blender-export`
- **Engineering & Security Discipline (Local Skills):**
  - `karpathy-guidelines` · `clean-code` · `frontend-design` · `antislop-copywriting` · `browser-automation-simulation` · `cc-skill-security-review` · `ponytail-review`

> **Host Toolchain Fact Check:** `blender` binary is not currently installed on this Linux host, whereas `npx --yes sculta-3d@0.4.6` runs zero-GPU headless WASM solid modeling directly and exports both `.glb` and `.blend` files plus `--critique` geometric checks. `@gltf-transform/cli@4.5.1` runs Meshopt/WebP/geometry optimization cleanly in Node/Bun.

---

## 4. Live `tmux` Workspace Topology (`civitas-factory`)

Your primary interactive shell stays untouched in session `11`. All autonomous build, asset, test, and judge pipelines run inside **`civitas-factory`**:

```text
tmux session: civitas-factory
├── Window 0 "control" : [0.0 Orchestrator Log & Loop Controller] │ [0.1 Live Repo Board: git log, worktrees, gate status]
├── Window 1 "engine"  : [1.0 3D Engine Worktree Agent]           │ [1.1 vite dev / build perf telemetry]
├── Window 2 "ui-win"  : [2.0 Window/Modal Worktree Agent]        │ [2.1 svelte-check + bun test watcher]
├── Window 3 "assets"  : [3.0 Sculta-3D Recipe Builder]           │ [3.1 sculta critique + gltf-transform manifest]
├── Window 4 "qa"      : [4.0 Playwright Chromium Runner]         │ [4.1 Screenshot & DOM overlap audit]
└── Window 5 "judge"   : [5.0 Opus Rubric Judge]                  │ [5.1 Muse Anti-Slop & Dead-Code Hunter]
```

### Live Monitoring Commands (`sandikodev`)

```bash
# Attach live to inspect all agent panes (Ctrl-b w to pick window, Ctrl-b d to detach)
tmux attach -t civitas-factory

# Peek a specific window without attaching
tmux capture-pane -pt civitas-factory:control.1 -S -30
tmux capture-pane -pt civitas-factory:judge.0 -S -40
```

---

## 5. Git Worktree Isolation & Iterative Evolution Loop

Every feature stream edits inside an isolated branch/worktree (`../civitas-wt/<role>`) so agents never overwrite each other mid-edit:

```text
master (deployed green)
  ├── feat/3d-engine   (../civitas-wt/engine)
  ├── feat/3d-ui       (../civitas-wt/ui)
  ├── feat/3d-assets   (../civitas-wt/assets)
  └── feat/3d-qa       (../civitas-wt/qa)
```

### Per-Cycle Cross-Check Pipeline (`tools/factory/run_gate.sh`)

```
[Author Commit]
      │
      ▼
1. Machine Gate (Deterministic)
   ├─ cargo fmt --check
   ├─ bun test (domain & window invariants)
   ├─ svelte-check (0 errors, 0 warnings)
   ├─ vite build (production bundle)
   └─ GLB manifest & budget validation
      │ (PASS only)
      ▼
2. Headless Chromium Verification (Playwright)
   ├─ Wait for WASM active + WebGL first frame
   ├─ Capture Desktop (1280x800) + Tablet (1024x768) + Mobile (390x844)
   ├─ Assert 0 console/page errors & no accidental modal backdrop
   └─ Measure bounding-box HUD overlap & draw calls
      │ (PASS only)
      ▼
3. Dual Adversarial Review (Parallel)
   ├─ Opus Judge: scores diff + test log (0..2 on 7 criteria; needs >=12/14, no zeros)
   ├─ Sonnet Visual Judge: scores Playwright PNGs on 14 Anti-Slop criteria
   └─ Muse Slop Hunter: cites unused/duplicate/fake lines ("file:line")
      │
      ▼
4. Lead Integrator Merge & Live Deploy
   └─ --no-ff merge -> GitHub CI rust/wasm/postgres check -> Vercel production deploy
```

### Escalation & Anti-Loop Rule
- **2 consecutive FAILs** on the same slice stops blind retries: the Lead (`Opus-high`) splits the task into a smaller, verifiable slice before re-dispatching.
- **Zero fabricated pass reports:** If local `gcc` or PostgreSQL is absent, local Rust compilation status is marked `Blocked` until GitHub Actions CI (`rust-check-and-test`, `wasm-build`, `postgres-schema-check`) verifies green.

---

## 6. Autonomous Iteration Schedule (Example Sprint: 14:55 -> 18:00 WIB)

| Iteration | Focus Deliverable | Proof Required Before Advancing |
|---|---|---|
| **I1** | **Sculta 3D Asset Pack + Single Three.js Scene / Dual Cameras** | 8 civic buildings + Council Hall + Inspection Drone exported to `.glb`; Governor Isometric Orbit ⇄ Street First-Person camera toggle sharing live `CityWorld` state; non-blank WebGL screenshot pair. |
| **I2** | **Draggable `WindowFrame` + WindowManager** | `ParcelSheet` and `SystemDrawer` tabs replaced by draggable, edge-snapping, pinnable, collapsible non-blocking windows with `localStorage` persistence + Mobile 3-stop bottom sheets. |
| **I3** | **Blocking Modal Suite + Policy Gating** | 7 strict Modals implemented (Dispute Court, Dilemma/SoD, Policy Denial, Tamper Alert, Destructive Confirm, Street Pause/Settings, WebGL Fallback) with sim-pause & pointer-lock handoff tests. |
| **I4** | **Living Citizens, Props & Visual Polish** | Deterministic citizens queueing at held Water Plant, flickering faulty Solar Lamp, rotating crane (`InProgress`), Council Hall door interaction, drone evidence HUD, InstancedMesh draw-call verification. |
| **I5** | **Freeze, Full Cross-Check, CI & Live Deploy** | `cargo fmt --check`, `bun run check`, `bun run build`, multi-viewport Playwright + Sonnet visual verdict PASS, GitHub CI all-green, Vercel deploy verified live, `TASKS.md` & `PROJECT_STATUS.md` updated. |

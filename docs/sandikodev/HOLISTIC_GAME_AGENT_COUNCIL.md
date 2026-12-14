# Holistic 9-Agent Studio Council & Closed-Loop RL Architecture (`@sandikodev`)

> **Constitution First:** Every visual, spatial, and gameplay experiment in CIVITAS remains bound by [MASTER_PROMPT.md](../../MASTER_PROMPT.md) and [AGENTS.md](../../AGENTS.md): zero floating-point money, zero bypassing `PolicyEngine`, Separation of Duties (`SoD`), `OnHold` on 3-way mismatch, append-only SHA-256 audit chains, and zero PII on public views.

---

## 1. The Core Problem: *Dual-Scale Continuity Without Nonsense Physics*

When an isometric city simulator (`Governor Layer`) shares a world with a realistic first-person street game (`Citizen Layer`, `1.68m` eye level), building features independently causes three fatal breaks:

1. **The Box-Building Trap:** Buildings sized for isometric readability (`4m × 4m` solid blocks) have sealed walls, zero doors, no interior rooms, and no walkable scale for a `1.68m` citizen.
2. **Physics & Affordance Nonsense:** Vehicles clip through pedestrians, walkers stroll across open rivers, benches sit inside road lanes, and objects have no hitbox or functional tie-in to `crates/civitas-wasm`.
3. **One-Shot Passive Agents:** Launching interactive TUIs (`opencode` / `agy`) with single prompts makes every pane pause at `>` after Turn 1, with zero cross-agent debate, zero shared world contract, and zero reinforcement learning across cycles.

**Solution:** Organize agents into a **9-Agent Studio Council** bound by a single **`Semantic World Contract`**, structured **Adversarial Debate -> Compromise**, **Physics Sanity Gates**, and a **Closed-Loop Reinforcement Learning (`rl_lessons.jsonl`) Harness** running live inside `tmux`.

---

## 2. The 9-Agent Studio Council (4 Departments + Showrunner Judge)

### Department I — World, Hydrology & Atmosphere
| Agent Role | Ownership | Natural Adversary | Primary Tools / Skills |
| :--- | :--- | :--- | :--- |
| **1. World & Urban Planner** | `x/y/z` terrain topology, realistic road + sidewalk + crosswalk widths, canal depth (`waterLevel`), bridge spans, building lot footprints. | **Actor Director** & **Physics Arbiter** | `level-design`, `threejs-fundamentals` |
| **2. Biome, Water & Lighting Artist** | Sky dome / HDRI IBL (`PMREMGenerator`), flowing river shader (ripples/Fresnel), dynamic sun shadows, wind foliage, day/night streetlamps. | **Performance / UX** *(guards WebGL draw-call budget)* | `threejs-shaders`, `threejs-lighting`, `threejs-materials` |

### Department II — Architecture, Enterable Interiors & Micro-Props
| Agent Role | Ownership | Natural Adversary | Primary Tools / Skills |
| :--- | :--- | :--- | :--- |
| **3. Dual-LOD & Interior Architect** | Readable roofs/facades for **Iso** + **hollow 4-wall rooms, hinged doors (`[E]`), transparent windows, counters, desks, floors** for **Street 3D**. | **Telescopic UX** & **Performance** | `sculta-3d`, `blender-modeling`, `threejs-geometry` |
| **4. Vehicle & Micro-Prop Smith** | Vehicles (wheels rotating by linear velocity, headlights, red brake lights, doors) + tactile small props (**BAST folders, ledger terminals, water valves/gauges, jerrycans, benches, hydrants, traffic cones**). | **Civic Authority** & **Physics Arbiter** *(bans passive fake props)* | `sculta-3d`, `threejs-materials`, `game-feel` |

### Department III — Living AI Actors & Semantic Physics
| Agent Role | Ownership | Natural Adversary | Primary Tools / Skills |
| :--- | :--- | :--- | :--- |
| **5. Actor, Traffic & Animation Director** | Articulated NPC walk/queue/sit/work cycles, vehicle braking at crosswalks, inspector drone scan beams, interior clerks, diegetic citizen reactions. | **World Planner** & **Physics Arbiter** | `threejs-animation`, `game-feel` |
| **6. Physical Plausibility & Interaction Arbiter** | **Spatial Affordance & Collision Graph**: 4-wall interior colliders + doorway portals, `water` non-walkable except bridge decks, raycast `[F]/[E]` item targets, vehicle-pedestrian yield envelopes. | **All Builders** *(holds physics veto)* | `three.test.ts` spatial tests, `clean-code` |

### Department IV — Telescopic UX & Constitutional Truth
| Agent Role | Ownership | Natural Adversary | Primary Tools / Skills |
| :--- | :--- | :--- | :--- |
| **7. Telescopic UX & Game UI Director** | Seamless **Iso ⇄ Street 3D** camera transitions, diegetic world prompts (`[E] Enter Council Hall`, `[F] Inspect Valve 48/60`), draggable `WindowFrame` chrome, blocking Modals. | **Biome Artist** & **Interior Arch** *(keeps >= 75–80% viewport clean)* | `game-ui-ux`, `frontend-design`, `antislop-copywriting` |
| **8. Rust WASM Civic & Satire Authority** | Binds 3D physical props directly to deterministic **`civitas-wasm`** truth: inspecting pumps inside Water Plant reveals `48 active vs 12 missing`; inspecting Council Hall desk reveals `CV Ordal Abadi (COI)`. | **Micro-Prop Smith** | Rust `crates/civitas-*`, `AGENTS.md` |

### Supreme Oversight — Adversarial Judge & RL Showrunner
| Agent Role | Ownership | Constraint |
| :--- | :--- | :--- |
| **9. Showrunner / Continuity Judge** (`agy` + `opencode/muse`) | Moderates **Debate -> Compromise**, assigns cycle objectives, grades Playwright captures across Iso + Exterior Street + Interior Room views, tracks RL rewards & Muse citations, triggers Commit/Deploy or Auto-Revert. | **Read-only on feature code** — zero self-grading. |

---

## 3. Debate, Cross-Check & Compromise Protocol

Every world feature progresses through 4 mandatory gates before merging:

```text
[1. Proposal]       Showrunner states slice goal (e.g., "Enterable Council Hall + BAST Props").
       │
       ▼
[2. Debate]         Cross-department critiques:
                    • Interior Arch asks for 2.2m doorways & interior counters.
                    • Physics Arbiter flags SolidBox colliders blocking entry.
                    • Performance/UX warns against mounting 10 interiors & 10 lights at once.
       │
       ▼
[3. Compromise]     Written into the shared Semantic World Contract:
                    • Iso View keeps opaque roof silhouette (Layer 1).
                    • Street 3D swaps SolidBox -> 4-Wall Shell + Door Portal (`doorOpen` state).
                    • Interior furniture/light mounts only on nearest/occupied building (Proximity LOD).
       │
       ▼
[4. Dual Gate]      Machine tests (door entry pass, river block pass, raycast prop pass, reduceMotion)
                    + Playwright motion/pixel check + Muse slop hunt -> RL Reward Score recorded.
```

---

## 4. Closed-Loop Reinforcement Learning (`rl_lessons.jsonl`)

Unlike stateless one-shot runs, every closed-loop cycle produces a typed **RL Episode Record** inside `.factory-logs/rl_lessons.jsonl`:

- **Positive Reward (`+1` to `+5`):** Gate passes (`cargo fmt`, `bun test`, `svelte-check`, Playwright motion `changedPixels >= 20`), visual score `>= 12/14`, zero Muse regressions, production deploy HTTP 200.
- **Negative Penalty (`-2` to `-5`):** Type/build error, Playwright overlap/console error, static frozen frame (`changedPixels < 20`), `reduceMotion` leak, or dead code introduced.
- **Reward Replay into Next Prompt:** Before dispatching Cycle `N+1` to the live `opencode` TUI pane, `tools/factory/tui_rl_loop.sh` injects:
  1. Top unresolved Muse `file:line` critiques & Visual Judge polish items.
  2. Explicit prohibitions from any recent negative-reward reverted slice.
  3. The next target milestone on the **V2 Realism Roadmap**:
     - **Phase R1:** Shared `WorldContract` scale + flowing canal water + sky/IBL lighting.
     - **Phase R2:** Hollow enterable buildings (`[E]` hinged doors + interiors for `Council Hall`, `Clean Water Plant`, `Health Post`, `Houses`).
     - **Phase R3:** Smart traffic (velocity-matched wheels, brake lights, pedestrian yield) + interactive micro-props wired to `civitas-wasm`.
     - **Phase R4:** Citizen acoustic/diegetic polish + full multi-room governance scenarios.

---

## 5. Living `tmux` TUI Harness (No Passive Logs Only)

Interactive `opencode` and `agy` panes stop at their prompt (`>` / `┃`) after 1 turn unless driven by a harness loop:

- **`11:3` (`loop`):** Runs `tools/factory/tui_rl_loop.sh` (deterministic orchestrator loop active until `18:00 WIB`).
- **`11:4` (`agents`):** Hosts 4 live TUI panes in your active `tmux` session (`11`):
  - **Pane 1 (`ENGINE`):** `opencode/big-pickle` -> `nvidia/mistralai/mistral-large-4-1t-a52b` -> `opencode/flint-v1.1-free` -> `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` -> `openrouter/openrouter/free` -> `agy/gemini-4-neon-medium`
  - **Pane 2 (`JUDGE`):** `agy/gemini-4-neon-medium` -> `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` -> `nvidia/mistralai/mistral-large-4-1t-a52b` -> `openrouter/openrouter/free`
  - **Pane 3 (`SLOP/CRITIC`):** `opencode/muse-ember-1.1-free` -> `opencode/flint-v1.1-free` -> `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b` -> `openrouter/openrouter/free`
  - **Pane 4 (`LIVE RL & GIT`):** Real-time RL episode scores, reward history, git commits, and Vercel deploy status.

---

## 6. Multi-Provider Auto-Failover & Token-Optimal Context Budget

To survive 5-hour quota limits **and** minimize token burn by 5x–10x without sacrificing code or 3D quality:

1. **Pre-Indexed Context Pack (`tools/factory/build_context_pack.sh` — 0 LLM Tokens):**
   - Generates `.factory-logs/context_pack.txt` (~2–3 KB) containing exact symbol-to-line indices across `apps/web-console/src/lib/` plus the last 2 RL episode records. Builders read only targeted line ranges instead of re-reading 1,800-line files from scratch.
2. **Diff-Only Criticism (`current_diff.patch`):**
   - Slop Hunters audit only the scoped `<= 220`-line `git diff` rather than rescanning all 44 files per cycle.
3. **45% Context Window Rotation (`model_router.sh ensure-pane`):**
   - When an OpenCode TUI session reaches `>= 45%` context occupancy, `model_router.sh` gracefully respawns a fresh lean session pre-anchored on `context_pack.txt`, preventing `160K`-token per-turn snowballing.
4. **Exponential Cooldown & Multi-Provider Failover Ladder (`.factory-logs/provider_health.json`):**
   - Any `429`, `RESOURCE_EXHAUSTED`, `Free usage limit reached`, quota exhaustion (`<= 2%`), or API error automatically puts the failing provider into `15m -> 30m -> 60m` cooldown and respawns the live `tmux` pane onto the next live-verified healthy provider across NVIDIA NIM, OpenRouter, OpenCode, and `agy`.

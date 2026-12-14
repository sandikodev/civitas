# CIVITAS Project Status

**Last Updated:** 2026-12-14  
**Repository:** `https://github.com/sandikodev/civitas`  
**Live Web Console (Vercel):** **[https://web-console-ecru.vercel.app](https://web-console-ecru.vercel.app)**  
**Current Phase:** Full Multi-Crate Rust Framework, Rust WebAssembly Core (`civitas-wasm`), Unified Three.js + Sculta-3D Dual-Camera Game, Draggable Window / Modal Architecture, and `sandikodev` Multi-Agent Factory  
**Detailed Status Report:** [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) · **Workflow Spec:** [docs/sandikodev/AGENTIC_FACTORY_WORKFLOW.md](docs/sandikodev/AGENTIC_FACTORY_WORKFLOW.md)

## Quick Summary

- **Consumable Rust Framework & WebAssembly Governance Core (`15` workspace members):**
  - `crates/civitas`: Top-level facade (`GovernanceWorld` + `prelude`) consumable by any Rust application or virtual world.
  - `crates/civitas-wasm`: `wasm32-unknown-unknown` WebAssembly governance core compiled via `wasm-pack` in CI (`civitas_wasm_bg.wasm`), running `WorkflowService<InMemoryRepository>` + `PolicyEngine` directly in browser memory alongside the TypeScript mirror.
  - `crates/civitas-domain`, `crates/civitas-policy`, `crates/civitas-audit`, `crates/civitas-budget`, `crates/civitas-workflow`, `crates/civitas-agent-runtime`, `crates/civitas-postgres`, `adapters/{ai-providers,procurement,finance}`, `apps/api-server`, `apps/civitas-mcp`, and `apps/simulation`.
- **Unified Three.js + Sculta-3D Game & Window UI (`apps/web-console`):**
  - **One 3D Scene, Two Telescopic Cameras (`CivitasViewport.svelte`):** Shared `three@0.187.0` scene graph using `Object3D.layers` to switch smoothly between `GovernorRig` (orthographic isometric orbit) and `CitizenRig` (first-person `1.68m` street walk with WASD, Pointer Lock / drag look, virtual D-Pad, bridge-walkable collision, and crosshair `[F]/[E]` raycast picking). Canvas2D fallback remains preserved behind `?renderer=canvas2d` and `webgl_fallback`.
  - **10 Procedural Sculta-3D `.glb` Assets (`assets/3d/recipes/*.sculta` -> `static/models/*.glb`):** Water Plant, Health Post, Solar Lamps, Culvert, School Wing, Canal Span Bridge, Waste Bay, Paved Lot, **Council Hall** landmark, and **Inspection Drone**, built with `sculta-3d@0.4.6` (`--strict` manifold OK) + `@gltf-transform/cli@4.5.1`.
  - **Window Manager & Blocking Modals (`src/lib/ui/`):** Replaces full-screen drawer backdrops with 8 non-blocking draggable/snapping/pinnable/collapsible windows (`WindowFrame`, mobile 3-stop bottom sheets) and 7 explicit blocking modals (`ModalsHost`: Dispute Court, Governance Dilemma/SoD, Policy Denial, Audit Tamper Alert, Destructive Confirm, Street 3D Pause/Settings, WebGL2 Fallback) + `MinimapHud`.
- **Verification Posture:**
  - Locally verified: `cargo fmt --check`, `bun test` (`29/29` pass, `135` assertions across `world.test.ts`, `windowManager.test.ts`, `three.test.ts`), `svelte-check` (`0` errors, `0` warnings), `vite build`, GLB asset manifest check (`10` models, `487.7 KB`), and headless Chromium Playwright multi-viewport gate (`1280x800`, `1024x768`, `390x844` — `0` console/page errors, non-blank WebGL frames, WASM active).
  - Full Rust workspace compilation, Clippy (`-D warnings`), `wasm-build`, and live PostgreSQL 16 `sqlx` tests run on GitHub Actions CI on push.

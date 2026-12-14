# CIVITAS UI Spatial System & Unified 3D World Specification

> **Status:** Authoritative implementation contract for `I1`–`I5` UI and 3D upgrades (`apps/web-console` + `assets/3d`). Derived from live repo audits, Playwright captures, `AGENTS.md` invariants, and coordinated reviews by **Claude Opus**, **Claude Sonnet**, and **Muse**.

---

## 1. Why the UI Must Split Into Three Strict Layers

Opening a dark full-screen modal backdrop (`SystemDrawer`) over a real-time 3D city breaks gameplay:
1. It turns the 3D world into dead wallpaper while players inspect ledger or audit records.
2. It prevents side-by-side comparison (e.g., Audit Chain vs. Municipal Ledger vs. Parcel `ReviewCase`).
3. It hijacks pointer lock and steals `Escape` / wheel focus from the camera.

Every surface in `apps/web-console` therefore belongs to **exactly one** of three tiers:

```text
z-index: 0        Three.js WebGL Viewport (single canvas, full viewport)
z-index: 10       3D-Projected World Labels (building names, HOLD! beacons, street tags)
z-index: 100      Pinned HUD (non-draggable, click-through container)
z-index: 200-299  Draggable Floating Windows (click brings to front)
z-index: 300-349  Pinned Floating Windows (exempt from auto-close / lens switch cleanup)
z-index: 400      Non-blocking Toast Stack (top-right, auto-dismiss 5-6s)
z-index: 900      Blocking Modal Layer (dim scrim, focus-trapped, pauses simulation ticks)
```

---

## 2. Exact Blocking Modal Catalog (7 Modals Only)

**Rule:** Modals exist *only* when state mutation is irreversible, authority-gated (`PolicyEngine` / `SoD`), an audit-chain break is detected, or pointer lock is interrupted.  
- **Simulation behavior:** Opening any Modal sets effective sim speed to `0` without erasing the player's `1x`/`2x` setting; closing resumes smoothly.  
- **Street 3D behavior:** Calls `document.exitPointerLock()`. Closing **never** auto-relocks pointer without a user click (browser security rule).  
- **Mobile (`<768px`) behavior:** Bottom confirmation dialog / full-thumb sheet with `>=44px` tap targets.

| # | Modal Name | Trigger | Initial Position (Desktop) | Allowed Actions |
|---|---|---|---|---|
| **M1** | **Dispute Court & Class-3 Payment Confirm** | Clicking final release/adjustment on an `OnHold` / `InvoiceMatched` project (`resolve_hold` or settle payment) | **Center** (`480px` wide) | 3-column Contract/PO vs Invoice vs Verified Delivery diff + exact `Money` (IDR) + SoD actor sign-off. *Confirm Release* / *Hold* / *Cancel*. |
| **M2** | **Governance Dilemma & SoD Guard** | Conflicted vendor bid (`coi_bid`), AI auto-pay override attempt (`ai_override`), or actor SoD violation | **Center** (`460px` wide) | Explicit choice preserving rule (*Reject Conflicted Vendor* / *Require Human Sign-off*) vs testing policy denial (*Attempt Bypass -> Deny Audit*). |
| **M3** | **Policy Denial Notice** | Critical `PolicyEngine` denial requiring acknowledgment | **Top-Center** (`440px`, light scrim) | Shows exact policy `reasonCode` + rule explanation; *Acknowledge*. |
| **M4** | **Audit Chain Tamper Alert** | `verifyAuditChain()` fails or WASM `audit_valid == false` | **Center** (`480px` wide) | Shows corrupted sequence `#` and expected vs observed SHA-256 prefix; *Open Audit Window* or *Acknowledge* (HUD red border stays armed). |
| **M5** | **Destructive City Confirm** | Clicking `Tamper #1` (demo break) or `Reset City` | **Center** (`400px` wide) | Explicit *Cancel* vs *Confirm* (prevents accidental state wipe). |
| **M6** | **Street 3D Pause & Settings** | Pressing `Esc` or losing Pointer Lock while in `Street 3D` | **Center** (`420px` wide) | *Resume Walk* (gesture re-locks mouse), *Switch to Governor Iso*, Look Sensitivity, Sim Speed, Reduce Motion toggle. |
| **M7** | **WASM / WebGL2 Recovery** | WebGL2 context loss or `.wasm` boot error | **Center** (`400px` wide) | Explicit fallback button to Canvas2D renderer / TS deterministic fallback (never silent degradation). |

> **Important Invariant (`AGENTS.md` Rule #5):** When a three-way match discrepancy initially triggers, the project transitions to `OnHold` and flags a non-blocking **Toast + Review badge**. It **does not** ambush the player mid-build with a blocking popup; the player opens the **Review Case Window** (`W2`) first, then enters **Modal M1** when executing financial resolution.

---

## 3. Exact Draggable Window Catalog (8 Windows, Non-Blocking)

Every Window uses shared **`WindowFrame.svelte`** (`WindowManager` store persisted to `localStorage` under `civitas.win.v1.<bp>`):
- **Drag handle:** Strictly the `32px` title bar (`pointerdown` + `setPointerCapture`). Body clicks select text, scroll tables, or focus inputs without dragging.
- **Title bar controls:** **Collapse** (shrinks to `32px` header), **Pin** (promotes to `z 300–349`, stays visible across mode toggles), **Close** (`Esc` closes topmost unpinned window first).
- **Snap & Clamp:** Snaps within `14px` to viewport safe-area edges (below `48px` top bar) and adjacent window edges; at least `64px` of the title bar always remains reachable inside the viewport.
- **Responsive Breakpoints:**
  - **Desktop (`>=1280px`):** Free drag + resize + cascade (`+28px, +28px`, max 6 cascade steps).
  - **Tablet (`768–1279px`):** Edge-docked (Left / Right / Bottom), maximum `2` windows open simultaneously.
  - **Mobile (`<768px`):** Auto-converts into a **3-Stop Bottom Sheet** (*Peek `28%` / Half `50%` / Full `88%`*), `1` active sheet at a time, swipe handle to resize.

| # | Window Name | Initial Anchor / XY (`>=1280px`) | Size (`Default / Min`) | Governor / Street 3D / Public Lens Behavior |
|---|---|---|---|---|
| **W1** | **Parcel Inspector** *(ex-ParcelSheet)* | **Right Edge:** `x = vw - 396`, `y = 64` | `380×500` / `300×320` | Opens on parcel click (`Iso`) or `[F]`/`[E]` target (`Street`). Displays stage fraction, actors, single legal next action button, or *"Open Dispute Court"* (`M1`). Public lens shows `PublicProjectView` only. |
| **W2** | **Review Cases & 3-Way Match Inbox** | **Right Cascade:** `x = vw - 436`, `y = 96` | `420×460` / `340×300` | Lists all `OnHold` & `ReviewCase` items with Contract vs Delivery vs Invoice gaps; links to focus camera on parcel or launch `M1`/`M2`. |
| **W3** | **Audit Chain Inspector** *(ex-Drawer Tab)* | **Bottom-Left:** `x = 16`, `y = vh - 396` | `580×320` / `360×220` | Live SHA-256 event tail, labels **`Rust WASM (N events)`** alongside TS mirror status, exposes guarded `Tamper #1` & `Reset` (`M5`). **Auto-closes in `Public` lens.** |
| **W4** | **Municipal Treasury & Ledger** *(ex-Drawer Tab)* | **Bottom-Left Cascade:** `x = 48`, `y = vh - 428` | `520×320` / `320×240` | 3 budget pools (`APBD-INFRA-2026`, `DAK-SANITASI-2026`, `RESERVE-MAINT-2026`), debit/credit journal, live trial balance (`Net = 0 IDR`). Read-only. |
| **W5** | **District & Policy Overview (SoD)** | **Left Edge:** `x = 16`, `y = 112` | `360×440` / `280×280` | Triggered via **Council Hall** landmark door or Top HUD `TRUST`. Shows `PolicyVersion`, active actor role, SoD separation matrix, district totals. |
| **W6** | **Blueprint & Rule Catalog** | **Left-Bottom:** `x = 16`, `y = vh - 460` | `380×380` / `300×280` | Shows all 8 blueprints with up-front policy eligibility reasons (*"Needs road access"*, *"Bridge: canal only"*). Used primarily in `Street 3D` when bottom strip is hidden. |
| **W7** | **OCDS 1.1 Public Exporter** *(ex-Drawer Tab)* | **Center-Left:** `x = 80`, `y = 96` | `500×380` / `340×260` | Formatted Open Contracting Data Standard 1.1 JSON view + copy button. |
| **W8** | **Community Pin Composer** | **Screen-projected near parcel**, clamped | `320×auto` / `280×200` | Zero-PII resident report composer (`WASM submit_community_pin`). Available in all lenses. |

---

## 4. Pinned HUD Surfaces (Non-Draggable, Pass-Through Container)

1. **Top Status Bar (`48px`):** Crest + `CIVITAS CITY` + live `WASM` badge | `FUNDS`, `POP`, `TRUST`, Hold Alert counter | Sim Speed (`Paused`/`1x`/`2x`) + quick window toggle chips (`Audit`, `Treasury`, `Cases`, `Policy`).
2. **Telescopic Camera & Map Lens Bar (`x = 16, y = 64`):**
   - **Lens Group:** `City` · `Budget` · `Public` (controls data classification & overlays).
   - **Camera Group:** `Governor Iso` ⇄ `Street 3D` (telescopic zoom animation between orbital and first-person without mutating selected tile or open windows).
3. **Minimap & Compass (`Bottom-Right`, `180×180` desktop; collapsible icon on mobile):** Shows `8×8` tile colors + player arrow in `Street 3D`.
4. **Build Dock (`Bottom-Center`, visible only in Governor `City`/`Budget`):** Hides in `Street 3D` and `Public` so screen space stays clean.
5. **Street 3D Reticle & Interaction Prompt (`Center`):** Crosshair + `[F] / [E] Inspect <Target>` + subtle control hint (mobile shows compact touch D-Pad only in `Street 3D`).
6. **Toast Stack (`Top-Right`, `x = vw - 376, y = 64`):** Non-blocking simulation updates and transient warnings (`5–6s`).

---

## 5. Shared Three.js + Sculta-3D + WASM Scene Architecture

1. **Single Scene Graph (`apps/web-console/src/lib/three/`):**
   - `engine.ts`: Single `WebGLRenderer`, capped DPR (`min(dpr, 1.5)` on mobile), 1 tight-frustum directional shadow light + hemisphere fill.
   - `world/layers.ts`: Layer masks separating `WORLD (0)`, `GOV_OVERLAY (1)`, `STREET_DETAIL (2)`, `PICK (3)`, `PINS (4)`.
   - `world/WorldGraph.ts`: Diff-patches `CityWorld` state changes (`STAGE_METADATA.fraction`, `OnHold` beacons, citizen/drone walkers) without rebuilding the entire city.
   - `cameras/GovernorRig.ts`: Isometric/Orbital `Perspective`/`Orthographic` camera with pan/zoom/pinch + 90-degree Q/E rotation.
   - `cameras/CitizenRig.ts`: First-person eye height (`0.42` tile units), Pointer Lock + drag look + touch D-Pad, capsule/AABB collision (bridge walkable, buildings solid).
   - `picking.ts`: Shared raycaster writing `{ kind, id }` cleanly back to Svelte.
2. **Procedural 3D Models (`assets/3d/recipes/*.sculta` -> `apps/web-console/static/models/*.glb`):**
   - Water Plant (dual tanks, canal intake pipe, tap stand), Health Post (gabled clinic + red cross), Solar Lamps (4 road-edge solar poles, fault flicker on hold), Culvert (recessed drainage grate), School Wing (2-story wing + flag), Canal Span Bridge (walkable deck + piers + railings), Paved Lot, Waste Bay, **Council Hall** landmark (`(4,0)`), and **Inspection Drone** (quadcopter replacing cube).
3. **14-Point Anti-Slop Visual Gate (Playwright + Sonnet):**
   - >=60% viewport clear 3D world · zero unapproved fullscreen scrims · clear visual hierarchy · genuine window chrome · zero HUD/window collisions · grounded 3D markers · single typographic/color language · zero generic card-grid dashboards · >=4.5:1 text contrast over 3D · zero horizontal overflow & >=44px mobile touch targets · exact integer IDR display · truthful `OnHold`/denial states · smooth frame timing.

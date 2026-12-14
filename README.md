<div align="center">
  <img src="assets/images/civitas-banner.jpg" alt="CIVITAS Banner — Constitutional Systems Programming" width="100%" />

  <h1>CIVITAS — Civilization as a Programmable Runtime</h1>
  <p><strong>Civilization is a protocol. Humanity is the runtime. <em>No <code>unsafe {}</code> state power allowed.</em></strong></p>

  <p>
    <a href="https://github.com/sandikodev/civitas/actions/workflows/ci.yml">
      <img src="https://github.com/sandikodev/civitas/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
    </a>
    <a href="https://web-console-ecru.vercel.app">
      <img src="https://img.shields.io/badge/Live_3D_Game-Vercel_WASM-007ec6?style=flat-square&logo=vercel" alt="Live 3D Game" />
    </a>
    <img src="https://img.shields.io/badge/Rust-%23![forbid(unsafe_code)]-b7410e?style=flat-square&logo=rust" alt="Rust No Unsafe" />
    <img src="https://img.shields.io/badge/Three.js-Iso_%2B_Street_3D-111827?style=flat-square&logo=threedotjs" alt="Three.js Telescopic Engine" />
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-green?style=flat-square" alt="License: MIT" /></a>
  </p>

  <p>
    <a href="https://web-console-ecru.vercel.app"><strong>Play Live 3D Simulator</strong></a> &middot;
    <a href="docs/MEMES_AND_SATIRE.md"><strong>Indonesian Satire Rosetta Stone</strong></a> &middot;
    <a href="docs/architecture/ARCHITECTURE.md"><strong>Architecture</strong></a> &middot;
    <a href="docs/sandikodev/AGENTIC_FACTORY_WORKFLOW.md"><strong>Agentic Factory Workflow</strong></a>
  </p>
</div>

---

## 🇮🇩 Why This Exists: `republic-of-indonesia.rs`

> *"What if we rewrote Government, UUD 1945, and Pancasila in Rust (`#![forbid(unsafe_code)]`) so corruption becomes a borrow-checker error?"*

On the surface, CIVITAS reads like an open-source Indonesian civic-tech meme. Under the hood, it is an **AI-operated, human-accountable governance kernel** built in strict modular Rust + WebAssembly (`crates/civitas-wasm`) + Three.js (`apps/web-console`).

```rust
#![forbid(unsafe_code)]

/// Core philosophical inspirations — not a claim of normative legal force.
pub mod pancasila {
    pub enum Principle {
        KetuhananYangMahaEsa,                     // Pluralism without coercion
        KemanusiaanYangAdilDanBeradab,            // Human dignity & due process
        PersatuanIndonesia,                       // Interoperability across communities
        KerakyatanYangDipimpinOlehHikmatKebijaksanaan, // Participatory deliberation
        KeadilanSosialBagiSeluruhRakyatIndonesia, // Verifiable economic inclusion
    }
}

/// Constitutional boundary: Citizens are never owned by the state runtime.
#[test]
fn power_must_not_corrupt_its_owner() {
    let gov = Government::new();
    assert!(gov.is_accountable_to_citizens());
    assert!(!gov.is_above_the_policy_engine());
}
```

And the one compiler error even Rust `rustc` cannot solve alone:

```text
error[E0425]: cannot find value `integrity` in module `government`
  --> src/government.rs:42:9
   |
42 |     assert!(government.integrity > 0);
   |                        ^^^^^^^^^ not found in `government`

note: cargo test might pass. Democracy still needs runtime validation. 💀
```

We don't assume officials or AI agents are inherently virtuous. Instead, we build a deterministic runtime where **conflicts of interest (`ordal`), invoice mark-ups, and unauthorized disbursements freeze at compile/policy time (`OnHold`)** before cash ever leaves the treasury.

---

## 🎮 Live Playable 3D City & Telescopic Perspectives

Playable right now in your browser at **[web-console-ecru.vercel.app](https://web-console-ecru.vercel.app)** powered by **Rust WebAssembly (`crates/civitas-wasm`)**, **Three.js 0.187**, and custom **Sculta-3D `.glb` geometry**:

| Governor Layer (Isometric 3D OS) | Citizen Layer (`Street 3D` First-Person) |
| :---: | :---: |
| <img src="assets/images/game-iso-3d.png" alt="CIVITAS Governor Isometric 3D View" width="100%" /> | <img src="assets/images/game-street-3d.png" alt="CIVITAS Citizen Street 3D View" width="100%" /> |
| **God-view civic governance**: clickable 3D parcels, articulated citizens & dump trucks, rotating inspection drone, draggable spatial desktop windows (`Audit`, `Treasury`, `OCDS`, `Cases`), and strict `OnHold` flags. | **1.68m eye-level walk (`WASD` + mouse look + `[F]` inspect)**: walk down the avenue over **Canal Span Bridge**, inspect the frozen **Clean Water Plant** (`60` billed vs `48` verified), and examine construction crews firsthand. |

<p align="center">
  <img src="assets/gifs/civitas-demo.gif" alt="CIVITAS Core Demo Animation" width="680" />
</p>

---

## 🦀 Meet the Mascot & Official Coat of Arms

| Official Seal | System Guardian: **Mas Ferris** |
| :---: | :---: |
| <img src="assets/images/civitas-emblem.jpg" alt="CIVITAS Emblem" width="220" /> | <img src="assets/images/civitas-mascot.jpg" alt="Mas Ferris Mascot" width="220" /> |
| **CIVITAS Emblem** — *"Open Source Civic Infrastructure — Verified by Math, Accountable to Citizens."* | **Mas Ferris** — Rust crab auditor holding a policy gavel & magnifying glass. Denies `SelfApprovalDenied` before lunch. |

---

## 🐛 Hall of Indonesian Governance Bugs

Why translate bureaucratic cynicism into systems programming? Because institutional failures behave just like memory-safety bugs:

| Civic Reality (Satire) | Systems Engineering Failure | How CIVITAS Prevents It Deterministically |
| :--- | :--- | :--- |
| **Korupsi / Kebocoran APBD** | `Memory Leak` | Integer-only `Money` (`BIGINT` minor units, zero floats) + double-entry ledger invariant (`trial_balance == 0`). |
| **Vendor Ordal / KKN (`CV Ordal Abadi`)** | `Aliasing &mut` | **Separation of Duties (`SoD`)**: proposer, budget reviewer, vendor selector, authorizer, verifier, and treasury approver can never collapse into one actor. |
| **Nota Mark-Up (60 ditagih, 48 terpasang)** | `Out-of-Bounds Write` | **Three-Way Matching**: Contract vs. Independent Verification (`BAST`) vs. Invoice mismatch automatically freezes payment in `ProjectState::OnHold` + opens a `ReviewCase`. |
| **Proyek Roro Jonggrang (Cepat Tapi Bodong)** | `Unverified Side-Effect` | AI Agents are strictly confined to Class-1/2 actions; Class-3 settlement requires human quorum + cryptographic audit trail. |
| **SPPD Fiktif / Laporan Asal Jadi** | `Dangling Reference` | Append-only SHA-256 hash-chained `AuditEvent` log (`prev_hash` -> `event_hash`) inside atomic `with_write_tx`. |
| **Amandemen Siluman / Perpu Tengah Malam** | `unsafe { ... }` | `#![forbid(unsafe_code)]`, explicit `PolicyVersion`, and allowlisted public projections (`PublicProjectView`). |
| **Deadlock Antar-Lembaga / Ping-Pong Izin** | `Mutex Deadlock` | Explicit state machine transitions + measurable time-bounded escalation workflows. |

See the complete translation table & satire guidelines in **[docs/MEMES_AND_SATIRE.md](docs/MEMES_AND_SATIRE.md)**.

---

## 🏗️ Modular Architecture (Pure Rust Core to 3D Browser Runtime)

```text
apps/web-console (SvelteKit + Three.js 0.187 + Sculta GLB) ──▶ crates/civitas-wasm
apps/api-server (Axum REST + OpenAPI)  ──┐
apps/civitas-mcp (JSON-RPC 2.0 MCP)    ──┼──▶ crates/civitas-workflow (Services + Ports)
                                               ├── crates/civitas-policy  (SoD + Class 1/2/3 + Determinism)
                                               ├── crates/civitas-audit   (SHA-256 Hash Chain)
                                               └── crates/civitas-domain  (i64 Money + Pure State Machine)
```

<p align="center">
  <img src="assets/images/civitas-architecture.jpg" alt="CIVITAS Operational Architecture Diagram" width="760" />
</p>

1. **Zero Floating-Point Money:** Every amount uses integer minor units (`i64` / `BIGINT`) — never `f32`/`f64`.
2. **LLMs Are Never Authorities:** AI suggestions enter as untrusted proposals (`TB-2`). Rust policy rules pass 100% deterministically with zero AI running.
3. **Discrepancies Go to `OnHold`:** Mismatches never silently fail or auto-pay; they trigger public review + due-process appeal.
4. **Zero Fake Tokens / Social Credit:** No speculative coinomics, no proprietary L1 blockchain, no citizen morality scores, and no claims of official government status.

---

## ⚡ Quickstart

```bash
# 1. Verify formatting & Rust workspace tests
cargo fmt --check
cargo test --workspace

# 2. Build Rust -> WebAssembly kernel & run the 3D Governance Simulator locally
cd apps/web-console
bun install
bun run check   # 29 tests + svelte-check (0 errors)
bun run dev     # http://localhost:5173
```

Consume CIVITAS directly as a Rust governance library (`crates/civitas`):

```rust
use civitas::prelude::*;

let world = GovernanceWorld::in_memory();
assert_eq!(world.workflow().trial_balance_net().unwrap(), 0);
```

---

## 📚 Key Documentation

- **[MASTER_PROMPT.md](MASTER_PROMPT.md)** — Constitution, invariants, and architectural discipline.
- **[docs/MEMES_AND_SATIRE.md](docs/MEMES_AND_SATIRE.md)** — Indonesian constitutional & procurement satire Rosetta Stone.
- **[docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md)** & **[POLICY_CATALOG.md](docs/architecture/POLICY_CATALOG.md)** — Crate DAG, SoD rules, and Three-Way Match invariants.
- **[docs/sandikodev/UI_SPATIAL_AND_3D_SPEC.md](docs/sandikodev/UI_SPATIAL_AND_3D_SPEC.md)** — Spatial window manager, modal pause queue, and Three.js dual telescopic design.
- **[docs/sandikodev/AGENTIC_FACTORY_WORKFLOW.md](docs/sandikodev/AGENTIC_FACTORY_WORKFLOW.md)** — How `@sandikodev` coordinates Antigravity (`agy`), OpenCode (`muse`/`big-pickle`), `tmux`, Playwright QA, and Sculta-3D in closed loops.
- **[docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md)** — Honest scope boundaries and container toolchain notes.

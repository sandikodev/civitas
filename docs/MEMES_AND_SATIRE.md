# CIVITAS Satire & Civic Rosetta Stone

> **Editorial Principle:** *"The meme is fictional. The engineering is real. The non-negotiable invariants are deterministic Rust."*

---

## Origin Story: `republic-of-indonesia.rs`

CIVITAS began as a half-serious thought experiment: *"Rewrite government, UUD 1945, and Pancasila into Rust (`#![forbid(unsafe_code)]`) so corruption becomes a compile-time error."*

```rust
#![forbid(unsafe_code)]

pub enum Principle {
    KetuhananYangMahaEsa,
    KemanusiaanYangAdilDanBeradab,
    PersatuanIndonesia,
    KerakyatanYangDipimpinOlehHikmatKebijaksanaan,
    KeadilanSosialBagiSeluruhRakyatIndonesia,
}

#[test]
fn power_must_not_corrupt_its_owner() {
    let government = Government::new();
    assert!(government.is_accountable());
    assert!(!government.is_above_the_law());
}
```

And the one compiler error even Rust `rustc` cannot patch alone:

```text
error[E0425]: cannot find value `integrity` in module `government`
  --> src/government.rs:42:9
   |
42 |     assert!(government.integrity > 0);
   |                        ^^^^^^^^^ not found in `government`

note: cargo test might pass. Democracy still needs runtime validation.
```

That joke became a real systems architecture: **don't hope every official stays saintly—design a deterministic runtime where abuse fails at `PolicyEngine::evaluate` and hits `ProjectState::OnHold` before money leaves treasury.**

---

## Technical Satire Translation Map

| Indonesian Civic Meme | Compiler / Runtime Metaphor | Real Engine Component in CIVITAS |
| :--- | :--- | :--- |
| **Korupsi APBD / Kebocoran** | `Memory Leak` / `Use-After-Free` | Double-entry balanced ledger checks (`debit - credit == 0`) & reserve accounting |
| **Vendor Ordal / KKN** | `Aliasing Mutable Borrows` | Separation of Duties (`SoD`): proposer != reviewer != selector != authorizer != verifier != approver |
| **Mark-Up Nota (60 dibayar, 48 terpasang)** | `Out-of-Bounds Write` | Three-way matching discrepancy -> automatic transition to `ProjectState::OnHold` + `ReviewCase` |
| **Proyek Roro Jonggrang** | `Unbounded Loop Without Proof` | AI agents confined to Class 1/2 actions; Class-3 settlement requires human quorum + verified `BAST` |
| **SPPD Fiktif & Nota Kosong** | `Dangling Reference / Phantom Read` | Cryptographic `AuditEvent` SHA-256 hash chain verifying state progression |
| **Amandemen Siluman / Perpu Tengah Malam** | `unsafe { ... }` block | `#![forbid(unsafe_code)]` + versioned, immutable `PolicyVersion` (`v1`, `v2`) |
| **Deadlock Antar-Lembaga / Ping-Pong Izin** | `Mutex Deadlock` | Explicit state-machine transitions (`Proposed -> UnderReview -> Approved -> InProgress`) |
| **Laporan Publik Penuh Sensor (`[REDACTED]`)** | `Debug Trait Leakage` | Strict allowlist `PublicProjectView` + OCDS 1.1 exports masking internal actor IDs |
| **Klaim Token "GarudaCoin Official"** | `Undefined Behavior` | Explicit non-goal in `MASTER_PROMPT.md`: zero tokenomics, zero proprietary chain, zero fake CBDC |

---

## Live Game Satire Loops (`apps/web-console`)

In the Three.js + WebAssembly (`crates/civitas-wasm`) interactive game:

- **District Pool Names:** `APBD-INFRA-2026`, `DAK-SANITASI-2026`, `RESERVE-MAINT-2026` (all `BIGINT` IDR integers, zero `f64`).
- **Live Scenario (`PRJ-004 Clean Water Plant`):** Vendor **`PT Tirta Roro Jonggrang`** (`VND-004`) bills **60 filtration units (`Rp 290,000,000`)**; field telemetry verifies only **48 units (`Rp 232,000,000`)** -> automatically frozen in **`OnHold`**.
- **Conflict of Interest Trap (`VND-015`):** **`CV Ordal Abadi (COI)`** immediately triggers deterministic policy denial + immutable `AuditEvent`.
- **Two Telescopic Perspectives:**
  1. **Governor View (Iso 3D):** God-view city builder & governance OS with live walkable streets, dump trucks, rotating inspection drone, clickable 3D parcels, and draggable desktop windows (`WindowFrame`).
  2. **Citizen View (`Street 3D`):** First-person `1.68m` street walk past Canal Span Bridge, Clean Water Plant, swaying trees, and construction crews to inspect infrastructure `[F]` firsthand.

---

## Rules for Contributors Adding Satire

1. **Zero Personal Defamation:** Keep satire focused on structural institutional bugs (*mark-up*, *ordal*, *SPPD fiktif*, *deadlock*), never real private individuals or sitting politicians.
2. **Real Engineering Behind Every Joke:** Every meme badge, error code, or dialog in the repository maps directly to a deterministic test or policy invariant in `crates/civitas-*` or `apps/web-console`.
3. **Human Dignity Above All:** The goal is making civic systems inspectable, low-friction, educational, and hard to corrupt—never reducing citizens to social credit scores.

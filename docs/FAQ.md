# Frequently Asked Questions (FAQ)

### 1. Is CIVITAS trying to replace the Indonesian government, Pancasila, or the Constitution?
**No.** CIVITAS is an open-source research and engineering simulator (`CIVITAS Public Works Simulator`). It is not a government, political party, legal authority, or replacement for any public institution. Pancasila and Indonesian statutory roles inform the ethical and institutional design context, while legal legitimacy always remains with humans and constitutional institutions.

### 2. Why start with programmer memes (`republic-of-indonesia.rs`) if the engineering is serious?
Public-governance discussions are often trapped between dry bureaucratic PDFs and cynical slogans. Humor and programmer satire invite engineers, students, and citizens to inspect the repo; once inside, they find real domain modeling, threat models, primary regulatory research, and testable invariants.

### 3. Does CIVITAS use a blockchain or launch a cryptocurrency token?
**No.** Blockchain, cryptocurrencies, and tokenomics are explicitly deferred/excluded ([ADR-010](decisions/ADR-010-blockchain-deferral.md)). A blockchain does not verify whether concrete was actually poured in a street drain, and immutable public ledgers conflict with personal data correction/deletion rules (`UU PDP`). CIVITAS uses PostgreSQL ACID transactions, deterministic Rust policy checks, and SHA-256 audit hash chaining (with external signed checkpoints planned later).

### 4. What about Rupiah Digital or Indonesian digital assets?
CIVITAS does not issue any coin or claim monetary authority. As documented in [PROJECT_CONTEXT.md](../PROJECT_CONTEXT.md), the architecture cleanly separates synthetic simulator accounting from regulated OJK digital asset rails (`POJK 27/2024`, `POJK 23/2025`) and Bank Indonesia's *Proyek Garuda* (Rupiah Digital), leaving future compatibility open only via authorized institutional adapters.

### 5. Why not let an LLM / AI agent approve budgets or contracts?
LLMs are probabilistic and vulnerable to prompt injection (for instance, malicious text hidden inside a contractor's bid or invoice note). In CIVITAS, **LLMs never make authorization decisions**. Every permission, budget ceiling, Separation-of-Duties rule, and three-way match is evaluated by deterministic Rust code (`civitas-policy`). AI agents (Phase 5) are scoped operational assistants subject to the exact same backend enforcement.

### 6. Why Rust instead of Python, Node.js, or Go for the core engine?
Rust provides compile-time strong typing (preventing stringly-typed IDs or bypassed states), memory safety without garbage-collection pauses, explicit error handling (`Result`), and zero-cost abstraction between pure domain logic and storage/HTTP adapters. Meanwhile, TypeScript + SvelteKit is planned for the Phase 6 web consoles.

### 7. What happens if the database administrator (DBA) themselves alters the database?
CIVITAS is explicitly honest about this in [THREAT_MODEL.md](security/THREAT_MODEL.md) (`T-10`) and [ADR-006](decisions/ADR-006-audit-integrity.md): an internal SHA-256 hash chain stored inside the same database detects ordinary tampering or bugs, **not** a compromised administrator with full write access to the database. Mitigating full-DBA compromise requires external signed checkpoints / WORM witness storage, which is tracked for Phase 3/4.

### 8. How does CIVITAS protect citizen privacy while being transparent?
Public transparency (`UU 14/2008 KIP`) and personal data protection (`UU 27/2022 PDP`) operate together through an allowlist projection ([ADR-011](decisions/ADR-011-public-data-projection.md)). The public API (`/api/v1/public/projects`) returns only `PublicProjectView` (title, category, budget, state, contracted/settled totals), structurally omitting reporter identities, internal review notes, and audit actor metadata.

### 9. Can I run CIVITAS today?
Yes, with caveats documented transparently in [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md). The Phase 1–2 Rust workspace and vertical slice are authored and formatted (`cargo fmt --check` passes), using `LocalFileRepository` for local persistence. Live compilation and `cargo test` require a standard C linker (`gcc`/`libc6-dev`), which is absent in the initial build container, and live PostgreSQL `sqlx` integration is tracked as `TASK-007`.

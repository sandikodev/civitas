# The Hall of Governance Bugs (Satire & Civic Engineering)

> *"People come for the meme. They stay for the borrow checker."*

CIVITAS uses systems-programming humor to explain serious institutional failure modes. Below is the official Rosetta Stone between our memes and the real engineering controls implemented in this repository.

---

## Compiler Errors of Civilization

| Satirical Diagnostic | Institutional Reality | CIVITAS Engineering Control |
|---|---|---|
| `error[E0425]: cannot find integrity in government.rs` | Software compiles cleanly, yet human ethics cannot be imported as a crate. | Deterministic rules reduce abuse surface, while humans remain accountable (`MASTER_PROMPT.md` §1). |
| `unsafe { power() }` | Unchecked executive discretion operating without bounds or review. | `#![forbid(unsafe_code)]` spirit + mandatory `PolicyEngine::evaluate` before every mutation. |
| `memory leak` | Public funds disappearing without matching physical assets or records. | Exact integer `Money`, `BudgetSource` ceilings, Three-Way Match, and asset tracking. |
| `deadlock` | Agencies blocking one another across disconnected silos. | Unified workflow state machine + reviewable `OnHold` / `ReviewCase` resolution paths. |
| `double free()` | Paying the same vendor invoice twice or racing concurrent settlements. | Unique `(contract_id, external_invoice_number)` + `idempotency_key` enforcement (`Invariant #2 & #12`). |
| `use-after-free` | An official or AI agent exercising expired or revoked authority. | `ActorContext::is_active_at(now)` rejecting `ACTOR_REVOKED` and `CREDENTIAL_EXPIRED` (`Invariant #8`). |
| `data race` | Two simultaneous payment requests draining the same budget allocation. | Serialized transactional lock (`with_write_tx`) and PostgreSQL `CHECK (reserved + disbursed <= ceiling)`. |
| `breaking change` | Changing a policy retroactively to justify past questionable approvals. | Immutable `PolicyVersion` bound permanently to each `PolicyDecision` (`Invariant #15`). |
| `404: Institutional Memory Not Found` | Losing project rationale, exceptions, and maintenance history on staff rotation. | Hash-chained `AuditEvent` trail, `ReviewCase` history, and asset memory. |

---

## Simulated Terminal Output

![CIVITAS Terminal Demo](../assets/gifs/civitas-demo.gif)

---

## Want to Contribute a Satire / AI-Assisted Experiment?

We warmly welcome clever civic metaphors, diagrams, mascots, adversarial prompt-injection fixtures, and experimental Rust/UI prototypes—**even AI-assisted ones**—as long as they obey three rules:
1. **Zero slop in invariants:** All tests, types, and policy gates stay intact.
2. **No hype tokens or surveillance:** No crypto coins, no social-credit scoring, no sovereign AI.
3. **Honest status:** Never claim a test passed unless you actually observed it pass.

Open an issue using [Satire & Experiment Template](../.github/ISSUE_TEMPLATE/satire_and_experiment.md)!

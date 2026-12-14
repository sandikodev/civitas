# AI Agent Security Specification

**Document Status:** Phase 0/1 Security Architecture (`MASTER_PROMPT.md` Sections 7, 14.1, 14.3)

---

## 1. Core Security Invariant

> *"LLMs must never be the authority that decides whether an action is permitted. Treat all LLM output as untrusted input."*

AI agents in CIVITAS are bounded operational workers (`ActorType::Agent`), never sovereign decision-makers.

## 2. Mandatory Identity & Lifecycle Controls

Every `AgentIdentity` registered in CIVITAS must carry:
1. Unique `ActorId` and `AgentRole` (`Planning`, `Budget`, `Procurement`, `Verification`, `Audit`).
2. Explicit allowlisted `Permission` set and `AuthorityScope` (organization, project bounds, monetary cap).
3. Execution budget (`max_actions_per_task`, token/cost ceiling in Phase 5).
4. Explicit `expires_at` timestamp and immediate `revoked: bool` kill-switch.
5. Explicit stop conditions (halt and escalate to `ReviewCase` on ambiguity, missing evidence, or policy denial).

## 3. Hard Prohibitions Enforced at Policy Layer

- **No Self-Privilege Escalation:** Policy rejects any request by an agent to alter roles, permissions, scopes, or policy versions.
- **No Self-Approval:** An agent cannot approve a proposal, verify delivery evidence, or close an audit finding that it authored (`prior_stage_actors` SoD check).
- **No Class 3/4 Autonomous Execution:** Budget modifications, contract authorization, vendor award finality, and payment authorization require `ActorType::Human` (`RequireHumanApproval` if attempted by an agent).
- **No Direct Infrastructure Access:** No raw SQL generation, no arbitrary shell execution, no filesystem traversal, no secret environment reads.

## 4. Prompt Injection Defense-in-Depth

1. **Structural Separation:** Untrusted text (bid narratives, contractor remarks, community complaints) is never concatenated into privileged control instructions or policy predicates.
2. **Deterministic Validation:** Policy checks run exclusively in Rust against typed domain structs (`Money`, `VendorId`, `Quantity`), ignoring prose fields.
3. **Human Review Context:** When an agent recommendation reaches a human official, the UI/API presents underlying source evidence and discrepancies independently so misleading summaries cannot hide numeric mismatches.

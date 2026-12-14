# Data Classification Standard

**Document Status:** Phase 0/1 Security & Privacy Architecture (`MASTER_PROMPT.md` Sections 9.1, 13.3, 14.3; grounded in UU 14/2008 KIP & UU 27/2022 PDP)

---

| Classification | Definition | Examples in CIVITAS | Access Policy | Public Explorer Exposure | Logging Policy |
|---|---|---|---|---|---|
| **PUBLIC** | Information legally and intentionally open for public transparency (proactive disclosure under UU KIP). | Project title, district/category, approved budget ceiling, public procurement status, milestone progress, verified completion summary, aggregate settlement total. | Accessible to unauthenticated `PublicExplorer` via explicit `PublicProjectView` projection. | **Allowed** (via sanitized projection only). | Safe to log aggregate IDs/states. |
| **INTERNAL** | Operational records used by authorized agency officials and auditors during active execution. | Internal review comments, draft proposals, bid evaluation worksheets, `ReviewCase` discrepancy details, full `AuditEvent` metadata, agent execution logs. | Restricted to authenticated agency operators (scoped by role/org) and read-only Auditors. | **Prohibited** until explicitly sanitized/resolved where legally appropriate. | Log IDs and reason codes; avoid dumping large raw narratives. |
| **CONFIDENTIAL / PII** | Personal data protected under UU 27/2022 (PDP) or exempted under Art. 17 UU 14/2008 (KIP). | Citizen reporter identities/contacts, individual official contact details, vendor beneficial-owner personal identifiers, active fraud investigation files. | Strictly least-privilege need-to-know; subject to access, correction, and retention/deletion rules. | **Strictly Prohibited**. | **Never log** PII fields in application logs. |
| **RESTRICTED / SECRETS** | Cryptographic keys, credentials, session tokens, signing secrets, internal security configurations. | API keys, JWT signing keys, HMAC/Ed25519 checkpoint keys, database connection strings, LLM provider keys. | Environment/secret-manager injected only; never stored in domain tables or repository files. | **Strictly Prohibited**. | **Never log** under any circumstance. |

## Data Minimization Rules
- Community reports in the simulator do not require full civil identity numbers (`NIK`); synthetic pseudonymous or optional contact references are minimized.
- `PublicExplorer` queries read from a dedicated `PublicProjectView` DTO rather than filtering internal `Project` JSON fields at the frontend.

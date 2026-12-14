# Security Policy

## Scope and Posture

CIVITAS is an open-source research and engineering simulator for programmable governance workflows (**CIVITAS Public Works Simulator**). It is **not** intended for production deployment with real public funds or real citizen PII in its current stage.

Security is treated as a foundational architectural requirement rather than a post-hoc addition. Key invariants include:

- **Deterministic Policy Boundary:** LLMs and AI agents never act as authorization authorities.
- **Separation of Duties (SoD):** No single human or agent identity may control an end-to-end financial transaction lifecycle.
- **No Unbounded Trust in Storage Alone:** Database tamper-evidence (hash chaining) is explicitly documented as insufficient against a compromised database administrator; external checkpoints are designed for future phases.
- **Data Minimization:** Public interfaces serve explicit public-data projections and must never expose PII, secrets, or internal security metadata.
- **No Secrets in Code or Logs:** Credentials, tokens, and private keys must never be committed or logged.

## Reporting Vulnerabilities

If you discover a security vulnerability or invariant bypass in this repository:

1. Do **not** open a public issue with exploit details for sensitive vulnerabilities in deployed instances.
2. Document the affected component, reproduction steps, violated invariant (referencing [docs/security/THREAT_MODEL.md](docs/security/THREAT_MODEL.md)), and potential impact.
3. Submit a private report to the repository maintainers via the project's designated security contact channel once configured.

## Out of Scope (Initial Simulator Stage)

- Real government financial rails, real LKPP/SPSE credentials, or real citizen NIK/IKD records (explicitly prohibited in the simulator).

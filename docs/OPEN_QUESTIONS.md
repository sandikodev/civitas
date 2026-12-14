# Open Questions

Unresolved architectural, regulatory, and product questions that must be settled through evidence or explicit human decision rather than hidden assumptions.

---

## Regulatory & Institutional Questions
1. **Perpres 46/2025 Threshold & E-Catalog v6 Rules:** Which exact monetary thresholds and mini-competition triggers in Perpres 46/2025 and its implementing LKPP regulations should govern the simulator's default policy ruleset (vs configurable policy parameters)?
2. **Permenkomdigi 6/2025 Technical Alignment:** Which specific SPBE application architecture, API gateway, and security audit procedures in Permenkomdigi 6/2025 apply to open-source reference prototypes versus real government *Aplikasi Khusus*?
3. **UU 27/2022 (PDP) Data Retention vs UU 14/2008 (KIP) Transparency:** For community reports (`CommunityReport`) and vendor ownership records (conflict-of-interest detection), what is the minimum lawful retention window and anonymization boundary after project completion?
4. **Digital Signature Alignment (PP 71/2019 & BSrE):** When simulating human payment/contract authorization, should Phase 3 adopt simulated Ed25519 approval signatures modeling BSrE/PSrE non-repudiation semantics?

## Technical & Architecture Questions
5. **Policy Language Long-Term Choice (`ADR-004`):** Should CIVITAS remain purely in deterministic Rust policy evaluators for performance and type-safety, or embed OPA/Rego (`regorus`) for hot-reloadable declarative policies in Phase 3?
6. **External Audit Checkpoint Target (`ADR-006`):** In a local/OCI deployment without blockchain, what lightweight external checkpoint mechanism (e.g., signed Merkle root published to an append-only S3/WORM bucket or independent auditor witness service) provides the best operational simplicity?
7. **Three-Way Matching Tolerance Rules:** Should quantity/price tolerances (e.g., partial deliveries, unit price rounding, or contract addendum tolerance under Perpres 16/2018 / 46/2025) be configurable per procurement method in `PolicyVersion`?
8. **Outbox Delivery Mechanism (`ADR-008`):** Is PostgreSQL `LISTEN/NOTIFY` + polling outbox worker sufficient for single-node modular monolith scale, avoiding RabbitMQ/Kafka until proven necessary?

## Product & Simulation Questions
9. **Remaining 5 Configurable Simulator Projects:** Section 3.1 lists 5 concrete example projects (Drainage, Road, Waste, Clean Water, Street Lighting) and calls for 10 total configurable projects. Which 5 additional public-works archetypes (e.g., school roof rehabilitation, bridge maintenance, public health post renovation, flood retention basin, market sanitation) best exercise diverse procurement and verification edge cases?
10. **Human Challenge / Appeal Workflow:** What SLA and escalation hierarchy should apply when a vendor or citizen challenges an `OnHold` decision or a public outcome report?

# Existing Systems and Interoperability Analysis

**Document Status:** Phase 0 Research Artifact  
**Principle:** *"CIVITAS should not automatically reinvent existing systems. Prefer interoperability and adapters over duplicating authoritative systems."* (`MASTER_PROMPT.md` Section 4.3)

---

## 1. Existing Indonesian Authoritative Systems

| System | Owner / Custodian | Primary Authoritative Domain | Known Capabilities & Role | Integration / Adapter Implications for CIVITAS |
|---|---|---|---|---|
| **INAPROC** | LKPP | National e-procurement portal gateway | Unified gateway integrating procurement services and centralized vendor/buyer account ecosystems (`inaproc.id`). | Target upstream identity/catalog gateway in future adapter design. |
| **SiRUP** | LKPP | General Procurement Plan (*Rencana Umum Pengadaan*) | Public announcement of planned procurement packages prior to vendor selection. | CIVITAS `ProcurementPackage` should retain an optional external `sirup_code` reference rather than claiming authority over RUP publication. |
| **SPSE** | LKPP / LPSE | Electronic tendering & vendor selection | Facilitates e-tendering, bid submission, evaluation, and winner announcement via institutional LPSE nodes. | CIVITAS simulates vendor selection internally in the laboratory, with an adapter port (`ProcurementAdapter`) for external tender events. |
| **E-Katalog v6** | LKPP (with GovTech Procurement) | Electronic catalog purchasing (*E-Purchasing*) | Supports direct catalog selection, price negotiation, and mini-competition; strengthened as a primary method under Perpres 46/2025. | Model catalog/mini-competition metadata and price-comparison audit checks in simulation. |
| **SIPD** | Kemendagri | Regional planning & financial management | End-to-end regional development planning, APBD budgeting, financial administration, and reporting under PP 12/2019. | CIVITAS `BudgetSource` / `BudgetAllocation` acts as a synthetic budget mirror; real deployments would read authoritative budget ceilings via `FinanceAdapter`. |
| **SAKTI & SPAN** | Kemenkeu | Central agency accounting (SAKTI) & National Treasury (SPAN) | Central APBN budgeting, commitment tracking, payment order (`SPM/SP2D`), and fiscal accounting under UU 17/2003 & UU 1/2004. | CIVITAS payment settlement is strictly **simulated**; real disbursement would remain exclusively inside treasury rails (`SPAN`/banks). |
| **INA Digital (GovTech)** | Perum Peruri (mandated under Perpres 82/2023) | Cross-agency digital public service integration | Orchestrates SPBE interoperability, digital identity integration, and citizen-facing portal consolidation. | Align APIs with open REST/JSON, OpenTelemetry, and modular building-block principles (GovStack/DPI). |

---

## 2. International Digital Public Infrastructure & Standards Context

1. **Open Contracting Data Standard (OCDS):** Maintained by the Open Contracting Partnership, OCDS defines a structured JSON schema spanning Planning, Tender, Award, Contract, and Implementation stages. Aligning CIVITAS's `PublicExplorer` projections and procurement identifiers with OCDS stage semantics improves international interoperability and independent auditability.
2. **GovStack / Digital Public Infrastructure (DPI):** Emphasizes modular, reusable building blocks (Identity, Consent/Data Exchange, Payments, Workflow) with open APIs rather than monolithic silos. CIVITAS's bounded contexts map naturally to this pattern.

---

## 3. Data Boundaries, Access Constraints, and Unknowns

| Question / Dimension | Current Assessment | Status |
|---|---|---|
| **Publicly documented APIs for SPSE / SiRUP / E-Katalog v6 / SIPD** | Official portals publish functional documentation and public procurement summaries, while transactional write APIs require institutional MoUs, LPSE/agency credentials, and SPBE clearance. | **Verified Constraint** (exact partner API specs not accessed in offline sandbox) |
| **Authoritative data that CIVITAS must NOT own** | Citizen civil registry (`Dukcapil/IKD`), national treasury cash settlement (`SPAN`), and legally binding tax/vendor registries. | **Design Rule** |
| **Demonstrable integration gaps (Hypothesis)** | Cross-system reconciliation between RUP planning, SPSE/E-Katalog contracting, physical progress verification, and treasury disbursement often relies on manual cross-referencing or batch exports—creating latency and reconciliation blind spots. | **Hypothesis requiring empirical verification per agency** |

---

## 4. Adapter Strategy

All external institutional boundaries in CIVITAS are abstracted behind Rust adapter ports (`adapters/identity/`, `adapters/finance/`, `adapters/procurement/`, `adapters/ai-providers/`):
- **In the Simulator (Phases 1–7):** Deterministic synthetic fixtures populate budgets, contractors, and simulated settlements.
- **In Future Interoperability Experiments:** Adapters translate external authoritative records (e.g., OCDS exports or budget ceiling snapshots) without altering core domain invariants.

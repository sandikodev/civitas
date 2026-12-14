# Indonesian Institutional Context

**Document Status:** Phase 0 Research Artifact  
**Access Date for Referenced Sources:** 2026-12-14  
**Epistemic Boundary:** Institutional structures summarized below reflect official Indonesian statutory roles and public documentation retrieved during discovery. Specific municipal/ministerial SOPs vary across jurisdictions and remain outside verified claims unless cited.

---

## 1. Why Indonesia Is the Initial Research Context

CIVITAS uses Indonesia as its initial institutional grounding because Indonesia operates a large, decentralized public-works and procurement ecosystem governed by explicit statutory separation of roles, nationwide e-procurement platforms, and structured digital governance standards (SPBE). At the same time, CIVITAS's underlying protocol (identity, policy, workflow, ledger, verification, audit) is designed to remain jurisdiction-adaptable via adapters and versioned policies.

---

## 2. Key Institutional Actors in Indonesian Public Procurement & Finance

Based on **Perpres No. 16 Tahun 2018** (as amended by Perpres No. 12 Tahun 2021 and Perpres No. 46 Tahun 2025), **UU No. 17 Tahun 2003**, **UU No. 1 Tahun 2004**, **PP No. 12 Tahun 2019**, **UU No. 15 Tahun 2004**, and **PP No. 60 Tahun 2008**:

| Indonesian Role / Institution | Core Statutory Mandate | CIVITAS Mapping / Insight |
|---|---|---|
| **PA / KPA** (*Pengguna Anggaran / Kuasa Pengguna Anggaran*) | Budget holder authority (Pasal 1 & 9–10 Perpres 16/2018); approves RUP, authorizes high-value awards, appoints PPK/Pejabat Pengadaan, responsible for budget expenditure. | `BudgetAuthority` / Senior `HumanOfficial` approving project budgets and high-value thresholds. |
| **PPK** (*Pejabat Pembuat Komitmen*) | Prepares technical specs/KAK, owner's estimate (HPS), draft contract; executes/controls contract and signs payment-triggering commitments (Pasal 11 Perpres 16/2018). | `ContractingOfficer` (`HumanOfficial`) responsible for procurement prep, contract authorization, and execution oversight. |
| **UKPBJ & Pokja Pemilihan** | UKPBJ is the procurement center of excellence; Pokja Pemilihan (min. 3 members) evaluates competitive tenders/selections and determines winners within thresholds (Pasal 13). | `ProcurementCommittee` / separation between procurement preparation (PPK) and vendor evaluation (Pokja). |
| **Pejabat Pengadaan** | Conducts direct procurement (*Pengadaan Langsung*), direct appointment (*Penunjukan Langsung* up to Rp200M for goods/construction/other services), and designated e-purchasing (Pasal 12). | Scoped `ProcurementOfficer` bounded by value thresholds and method rules. |
| **Penyedia** (Vendor/Contractor) | External legal entity delivering goods, construction works, or services under contract. | `Vendor` entity with conflict-of-interest checks and no internal approval privileges. |
| **LKPP** | National Public Procurement Policy Agency (*Lembaga Kebijakan Pengadaan Barang/Jasa Pemerintah*) formulating procurement policy and operating INAPROC/SPSE/SiRUP/E-Katalog. | Policy standardizer; target for external adapter alignment rather than duplication. |
| **APIP / BPKP / BPK** | Internal government auditors (APIP/Inspektorat under PP 60/2008 SPIP; BPKP) and Supreme Audit Board (BPK under UU 15/2004). | `AuditTeam` (read-only on transactional state + scoped audit findings & SoD inspection). |
| **Public / Masyarakat** | Beneficiaries and citizens exercising transparency rights under UU 14/2008 (KIP) and submitting community reports/complaints. | `CommunityReporter` & `PublicExplorer` user (accessing strictly projected public data). |

---

## 3. Public Works Workflow Reality vs. Simulator Simplification

**Verified Fact:** In real Indonesian public works (*Pekerjaan Konstruksi* / *Pengadaan Barang/Jasa*), projects traverse distinct statutory phases across separate administrative systems:
1. Development planning & budgeting (`RPJMD/RKPD/RKA` in `SIPD` at regional level or `SAKTI` at central level).
2. Procurement planning announcement (`RUP` in `SiRUP`).
3. Electronic vendor selection (`SPSE`) or electronic catalog purchasing (`E-Katalog v6 / INAPROC`).
4. Contract execution, physical progress inspection (*Pemeriksaan Hasil Pekerjaan*), and invoicing.
5. Treasury disbursement (`SPM/SP2D` via `SIPD` or `SPAN`).
6. Asset recording (`BMD/BMN`) and internal/external audit (`APIP`, `BPK`).

**Design Assumption for Simulator:** CIVITAS models an integrated 18-stage lifecycle across these phases in a single cohesive simulator to study **end-to-end traceability and control invariants**, while preserving clean adapter boundaries so real institutions would never be asked to rip-and-replace `SIPD`, `SPAN`, `SAKTI`, or `INAPROC`.

---

## 4. Recommendations for Institutional Alignment

1. **Preserve Statutory Separation:** Never collapse `PA/KPA`, `PPK`, `Pokja Pemilihan`, `Verification`, and `Treasury/Payment` into one user role or one AI agent.
2. **Support E-Purchasing & Competitive Methods:** Model both catalog/direct thresholds and competitive comparison to reflect the post-Perpres 46/2025 emphasis on `E-Katalog` and mini-competition.
3. **Respect Dual Transparency/Privacy Mandate:** Design a hard architectural barrier between internal PII/investigative records (UU PDP / KIP Art. 17 exemptions) and public project transparency (UU KIP).

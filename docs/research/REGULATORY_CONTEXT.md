# Regulatory Context

**Document Status:** Phase 0 Research Artifact  
**Access Date:** 2026-12-14  
**Disclaimer:** This register documents public Indonesian statutes and regulations relevant to CIVITAS's simulation domain for engineering research. It does **not** constitute legal advice. CIVITAS does not claim to encode or replace statutory law; legal interpretation remains with authorized human institutions.

---

## 1. Procurement & Electronic Governance Regulations

### 1.1 Perpres No. 46 Tahun 2025
- **Full Title:** Peraturan Presiden Nomor 46 Tahun 2025 tentang Perubahan Kedua atas Peraturan Presiden Nomor 16 Tahun 2018 tentang Pengadaan Barang/Jasa Pemerintah
- **Issuing Institution:** President of the Republic of Indonesia
- **Publication / Effective Date:** Established 30 April 2025; promulgated in *Lembaran Negara RI Tahun 2025 Nomor 67*
- **Sources Consulted:** `bpk.go.id` (JDIH BPK), `lkpp.go.id` (JDIH LKPP), `peraturan.go.id`, `inaproc.id` (via web search, 2026-12-14)
- **Relevant Substance Verified:**
  - Second amendment to Perpres 16/2018 (following Perpres 12/2021).
  - Strengthens *e-purchasing* via Electronic Catalog (*E-Katalog V6*) as a primary procurement method when required goods/construction/services are listed.
  - Emphasizes price negotiation and electronic mini-competition (*mini-kompetisi*) within catalog purchasing, alignment of PPK technical specs with catalog availability, and stricter electronic documentation to mitigate audit findings.
- **Practical Implications for CIVITAS:**
  - Procurement policy rules must model procurement methods (`E-Purchasing / Mini-Competition`, `Tender`, `Direct Procurement`) and preserve electronic decision documentation from planning through delivery acceptance.
- **Uncertainty / Limitations:** Verbatim text of all amended articles and subordinate Peraturan Kepala LKPP rules was not read end-to-end in the offline sandbox; exact monetary threshold defaults in the simulator are treated as configurable policy fixtures.

### 1.2 Perpres No. 16 Tahun 2018 (jo. Perpres No. 12 Tahun 2021)
- **Full Title:** Peraturan Presiden Nomor 16 Tahun 2018 tentang Pengadaan Barang/Jasa Pemerintah
- **Issuing Institution:** President of the Republic of Indonesia
- **Relevant Articles Verified:**
  - **Pasal 1, 9, 10:** PA / KPA authority over budget usage, RUP approval, and high-value award decisions.
  - **Pasal 11:** PPK authority (specs/KAK, HPS, contract design, contract signing, execution control, provider performance assessment).
  - **Pasal 12:** Pejabat Pengadaan authority (Direct Procurement, Direct Appointment up to Rp200M for goods/construction/other services, designated e-purchasing).
  - **Pasal 13:** Pokja Pemilihan (minimum 3 members appointed by UKPBJ) for competitive tender/selection evaluation and winner determination.
- **Practical Implications for CIVITAS:** Directly informs CIVITAS's separation-of-duties matrix (`PA/KPA` vs. `PPK` vs. `Pokja/Procurement` vs. `Verification`).

### 1.3 Permenkomdigi No. 6 Tahun 2025
- **Full Title:** Peraturan Menteri Komunikasi dan Digital Nomor 6 Tahun 2025 tentang Standar Teknis dan Prosedur Pembangunan dan Pengembangan Aplikasi Sistem Pemerintahan Berbasis Elektronik (SPBE)
- **Issuing Institution:** Ministry of Communication and Digital Affairs (*Kementerian Komunikasi dan Digital*)
- **Publication / Effective Date:** Established 25 March 2025; promulgated 27 March 2025 (*Berita Negara RI Tahun 2025 Nomor 245*)
- **Sources Consulted:** `bpk.go.id`, `komdigi.go.id` (via web search, 2026-12-14)
- **Relevant Substance Verified:**
  - Implements Pasal 36 ayat (5) and Pasal 39 ayat (5) of Perpres 95/2018.
  - Sets technical standards and development procedures for both General SPBE Applications (*Aplikasi Umum*) and Agency-Specific Applications (*Aplikasi Khusus*), emphasizing architecture alignment, information security, data interoperability, and ICT expenditure efficiency.
- **Practical Implications for CIVITAS:** Supports modular architecture, documented APIs, security-by-design, and lifecycle documentation (`Section 17.4`).
- **Uncertainty / Limitations:** Detailed technical annex checklists of Permenkomdigi 6/2025 were not retrieved in full; exact compliance mapping remains an open task.

### 1.4 SPBE & Digital Transformation Framework
- **Perpres No. 95 Tahun 2018** (SPBE): Foundational regulation on electronic government governance, management, services, and audits.
- **Perpres No. 132 Tahun 2022** (*Arsitektur SPBE Nasional*): Mandates unified business process, data, infrastructure, application, and security architectures across agencies to eliminate silos.
- **Perpres No. 82 Tahun 2023** (*Percepatan Transformasi Digital dan Keterpaduan Layanan Digital Nasional*): Accelerates integrated priority services and GovTech Indonesia (`INA Digital` / Perum Peruri).
- **Perpres No. 17 Tahun 2023**: Acceleration of digital transformation in public procurement.

---

## 2. Public Finance, Audit, Transparency, Privacy & Electronic Transactions

| Regulation | Subject | Issuing / Scope | Practical Implication for CIVITAS |
|---|---|---|---|
| **UU No. 17 Tahun 2003** | State Finances (*Keuangan Negara*) | National & Regional APBN/APBD | Budget ceilings, fiscal accountability, explicit appropriation boundaries. |
| **UU No. 1 Tahun 2004** | State Treasury (*Perbendaharaan Negara*) | Budget execution & payment verification | Payment cannot precede verified expenditure commitments and authorized payment orders. |
| **PP No. 12 Tahun 2019** | Regional Financial Management | Regional APBD & SIPD alignment | Models budget source allocation, commitment, and payment authorization separation. |
| **UU No. 15 Tahun 2004** | Audit of State Financial Management & Responsibility | BPK audit authority | Independent auditors need complete traceable evidence without silent record modification. |
| **PP No. 60 Tahun 2008** | Government Internal Control System (*SPIP*) | Internal control & risk management | Control environment, segregation of duties, physical/document verification, audit trail. |
| **UU No. 14 Tahun 2008** | Public Information Disclosure (*KIP*) | Public bodies' transparency duty | Drives `PublicExplorer` disclosure of budgets, procurement status, and project progress—bounded by **Pasal 17** exempted information. |
| **UU No. 27 Tahun 2022** | Personal Data Protection (*PDP*) | Personal data controllers/processors | Enforces data minimization, purpose limitation, access/correction rights (Section 9.1), and exclusion of citizen/reporter PII from public projections. |
| **UU No. 11/2008 jo. UU No. 1/2024 & PP No. 71/2019** | Electronic Information & Transactions (ITE / PSTE) | Electronic systems, audit logs, digital signatures | Requires reliable electronic record integrity, non-repudiation design for approvals, and explicit security controls. |

---

## 3. Compliance Boundary Statement

CIVITAS is a **research simulator**. Compliance references above guide architectural design and domain realism; they do **not** certify CIVITAS for live government deployment without formal institutional assessment, legal review, and security accreditation.

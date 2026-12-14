# CIVITAS Cross-Disciplinary Glossary

CIVITAS sits at the intersection of **Indonesian public governance** and **systems engineering**. This glossary translates key terms across both worlds.

---

## A. Indonesian Public Governance & Regulatory Terms

| Term | Meaning & Role in CIVITAS Context |
|---|---|
| **APBN / APBD** | *Anggaran Pendapatan dan Belanja Negara / Daerah* — National and regional government budgets governed under UU 17/2003 and PP 12/2019. |
| **APIP** | *Aparat Pengawasan Intern Pemerintah* — Internal government inspectorates operating under SPIP (PP 60/2008). |
| **BAST** | *Berita Acara Serah Terima* — Formal handover / delivery acceptance certificate verifying goods or construction works before payment. |
| **BPK / BPKP** | Supreme Audit Board (*Badan Pemeriksa Keuangan*, UU 15/2004) and Financial & Development Supervisory Agency (*BPKP*). |
| **DTSEN** | *Data Tunggal Sosial dan Ekonomi Nasional* — Unified national socio-economic registry governed by Peraturan BPS No. 6 Tahun 2025. |
| **E-Katalog (V6) / INAPROC** | LKPP's national electronic procurement catalog and integrated portal gateway, strengthened by Perpres 46/2025 for *e-purchasing* and mini-competition. |
| **LKPP** | *Lembaga Kebijakan Pengadaan Barang/Jasa Pemerintah* — Indonesia's national public procurement policy agency. |
| **OSS** | *Online Single Submission* — Risk-based business licensing platform governed under PP No. 28 Tahun 2025. |
| **PA / KPA** | *Pengguna Anggaran / Kuasa Pengguna Anggaran* — Senior budget authority holding expenditure power (Perpres 16/2018 Art. 1, 9–10). |
| **Pejabat Pengadaan** | Procurement officer authorized for direct procurement/appointment within statutory ceilings (Perpres 16/2018 Art. 12). |
| **Pokja Pemilihan** | Procurement selection committee (min. 3 members under UKPBJ) evaluating competitive bids (Perpres 16/2018 Art. 13). |
| **PPK** | *Pejabat Pembuat Komitmen* — Commitment-making / contracting officer preparing technical specs, HPS, and signing/controlling contracts (Perpres 16/2018 Art. 11). |
| **SAKTI / SPAN / SIPD** | Authoritative Indonesian treasury/budget platforms (SAKTI & SPAN at central Kemenkeu; SIPD at regional Kemendagri). |
| **SiRUP** | *Sistem Informasi Rencana Umum Pengadaan* — Public portal announcing General Procurement Plans before tendering. |
| **SPBE** | *Sistem Pemerintahan Berbasis Elektronik* — Electronic government framework (Perpres 95/2018, Perpres 132/2022, Perpres 82/2023, Permenkomdigi 6/2025). |
| **SPIP** | *Sistem Pengendalian Intern Pemerintah* — Internal government control framework (PP 60/2008). |
| **SPSE** | *Sistem Pengadaan Secara Elektronik* — Electronic tendering platform operated via institutional LPSE nodes. |
| **UKPBJ** | *Unit Kerja Pengadaan Barang/Jasa* — Institutional procurement center of excellence managing Pokja Pemilihan and LPSE. |
| **UU KIP (UU 14/2008)** | Public Information Disclosure Law balancing proactive public transparency with Art. 17 exempted secrets/privacy. |
| **UU PDP (UU 27/2022)** | Personal Data Protection Law establishing data minimization, purpose limitation, access, and correction rights. |

---

## B. Software Engineering & Security Terms

| Term | Meaning & Role in CIVITAS |
|---|---|
| **ADR (Architecture Decision Record)** | A structured document recording an architectural choice, alternatives considered, security impact, and when to revisit it. |
| **Deterministic Policy Engine** | Code (`civitas-policy`) that always produces the exact same `Allow`/`Deny`/`RequireHumanApproval` decision for the same inputs—never relying on an LLM. |
| **Fixed-Point Integer Money** | Storing currency as exact integer units (`i64` Rupiah) rather than floating-point numbers (`f64`) so rounding bugs cannot corrupt accounting. |
| **Hash Chain** | Linking each `AuditEvent` to the SHA-256 cryptographic digest of the previous event (`prev_hash -> event_hash`) to detect mid-log edits or deletions. |
| **Idempotency Key** | A unique request identifier on payments (`idempotency_key`) ensuring retries or double-clicks never disburse money twice. |
| **Modular Monolith** | One deployable application separated internally into strict crate boundaries (`domain`, `policy`, `audit`, `workflow`, `api`), avoiding microservices complexity prematurely. |
| **Public Data Projection** | An explicit allowlist DTO (`PublicProjectView`) exposing safe public facts while structurally excluding internal notes and personal data. |
| **ReviewCase / OnHold** | A reversible pause state opened when evidence is missing or numbers disagree, allowing human investigation instead of silent rejection. |
| **Separation of Duties (SoD)** | Enforcing that no single person or agent can initiate, approve, verify, and pay out the same transaction. |
| **Three-Way Matching** | Verifying that `Contract/PurchaseOrder`, `Verified DeliveryReceipt`, and `Vendor Invoice` agree before payment authorization is allowed. |
| **Transactional Outbox** | Storing outgoing domain events inside the same database transaction as state updates so events are never lost on crash. |

# Trust Boundaries

**Document Status:** Phase 0/1 Security Architecture (`MASTER_PROMPT.md` Section 14.3)

---

```mermaid
flowchart TB
    subgraph TB1["TB-1: Untrusted Public & External Clients"]
        PublicClient["Public Browser / Reporter"]
        VendorClient["Vendor Portal Client"]
    end

    subgraph TB2["TB-2: Untrusted LLM & External Providers (Phase 5)"]
        LLMProvider["External LLM API"]
    end

    subgraph TB3["TB-3: API & Authentication Perimeter (Axum)"]
        AuthExtract["ActorContext Extraction & Input Validation"]
        PublicProj["Public Projection Mapper"]
    end

    subgraph TB4["TB-4: Deterministic Core & Security Boundary"]
        Policy["civitas-policy (Deterministic Evaluator + SoD)"]
        Workflow["civitas-workflow (State Machine + 3-Way Match)"]
        Audit["civitas-audit (Hash-Chained Event Ledger)"]
    end

    subgraph TB5["TB-5: Authoritative Storage Boundary"]
        Storage[("PostgreSQL / LocalFileStore")]
    end

    TB1 -->|"HTTPS / JSON (Untrusted Input)"| TB3
    TB2 -.->|"Untrusted Model Outputs"| TB4
    TB3 -->|"Typed Commands + ActorContext"| TB4
    TB4 -->|"Atomic State + Audit Commits"| TB5
    TB4 -->|"Sanitized PublicProjectView Only"| PublicProj
```

## Boundary Rules

1. **TB-1 -> TB-3 (Public/External Perimeter):** Every external HTTP payload is untrusted. Identifiers are parsed into strongly typed UUIDs; money is parsed as exact integer units (no floats). Public routes only invoke read-only sanitized projection queries.
2. **TB-2 -> TB-4 (AI Output Boundary):** LLM completions and tool proposals are treated identically to untrusted user input. They may propose structured drafts or flag anomalies, never bypass `PolicyEngine` or write directly to storage.
3. **TB-3 -> TB-4 (Domain Authorization Boundary):** HTTP handlers must never perform business mutations directly on storage; every consequential action passes through `WorkflowService`, which enforces `PolicyEngine::evaluate` before committing state + `AuditEvent`.
4. **TB-4 -> TB-5 (Persistence Boundary):** Only the repository adapter communicates with storage. Audit events are append-only from the application's perspective; historical `PolicyVersion` records are immutable.

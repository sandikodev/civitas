-- CIVITAS Initial Authoritative PostgreSQL Schema (Phase 1 Specification)
-- Grounded in MASTER_PROMPT.md Sections 6.3, 11, 12, and 17.3.
-- All monetary quantities use BIGINT exact integer minor units (IDR, scale 0).

CREATE TABLE IF NOT EXISTS organizations (
    id UUID PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS actors (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    actor_type TEXT NOT NULL CHECK (actor_type IN ('human', 'agent')),
    role_code TEXT NOT NULL,
    display_name TEXT NOT NULL,
    max_transaction_idr BIGINT CHECK (max_transaction_idr IS NULL OR max_transaction_idr >= 0),
    expires_at TIMESTAMPTZ,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS policy_versions (
    id UUID PRIMARY KEY,
    version_label TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL,
    rules_digest_sha256 TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS policy_decisions (
    id UUID PRIMARY KEY,
    policy_version_id UUID NOT NULL REFERENCES policy_versions(id),
    policy_version_label TEXT NOT NULL,
    actor_id UUID NOT NULL,
    operation TEXT NOT NULL,
    outcome TEXT NOT NULL CHECK (outcome IN (
        'allow',
        'deny',
        'require_human_approval',
        'require_additional_evidence',
        'escalate_for_review'
    )),
    context_hash_sha256 TEXT NOT NULL,
    reason_codes TEXT[] NOT NULL DEFAULT '{}',
    evidence_refs TEXT[] NOT NULL DEFAULT '{}',
    evaluated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS budget_sources (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    fiscal_year INTEGER NOT NULL,
    ceiling_idr BIGINT NOT NULL CHECK (ceiling_idr >= 0),
    reserved_idr BIGINT NOT NULL DEFAULT 0 CHECK (reserved_idr >= 0),
    disbursed_idr BIGINT NOT NULL DEFAULT 0 CHECK (disbursed_idr >= 0),
    CHECK (reserved_idr + disbursed_idr <= ceiling_idr)
);

CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    estimated_budget_idr BIGINT NOT NULL CHECK (estimated_budget_idr > 0),
    state TEXT NOT NULL,
    version BIGINT NOT NULL DEFAULT 1,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS budget_allocations (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL UNIQUE REFERENCES projects(id),
    budget_source_id UUID NOT NULL REFERENCES budget_sources(id),
    reserved_amount_idr BIGINT NOT NULL CHECK (reserved_amount_idr > 0),
    authorized_by UUID NOT NULL,
    authorized_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS vendors (
    id UUID PRIMARY KEY,
    registration_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS procurements (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL UNIQUE REFERENCES projects(id),
    selected_vendor_id UUID NOT NULL REFERENCES vendors(id),
    method TEXT NOT NULL,
    quoted_amount_idr BIGINT NOT NULL CHECK (quoted_amount_idr > 0),
    selected_by UUID NOT NULL,
    selected_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS contracts (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL UNIQUE REFERENCES projects(id),
    procurement_id UUID NOT NULL REFERENCES procurements(id),
    vendor_id UUID NOT NULL REFERENCES vendors(id),
    agreed_amount_idr BIGINT NOT NULL CHECK (agreed_amount_idr > 0),
    ordered_quantity BIGINT NOT NULL CHECK (ordered_quantity > 0),
    authorized_by UUID NOT NULL,
    authorized_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id UUID PRIMARY KEY,
    contract_id UUID NOT NULL UNIQUE REFERENCES contracts(id),
    project_id UUID NOT NULL REFERENCES projects(id),
    ordered_quantity BIGINT NOT NULL CHECK (ordered_quantity > 0),
    agreed_amount_idr BIGINT NOT NULL CHECK (agreed_amount_idr > 0),
    issued_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS delivery_receipts (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id),
    contract_id UUID NOT NULL REFERENCES contracts(id),
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id),
    delivered_quantity BIGINT NOT NULL CHECK (delivered_quantity >= 0),
    evidence_sha256 TEXT NOT NULL,
    submitted_by UUID NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS verification_records (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id),
    delivery_receipt_id UUID NOT NULL REFERENCES delivery_receipts(id),
    accepted_quantity BIGINT NOT NULL CHECK (accepted_quantity >= 0),
    passed BOOLEAN NOT NULL,
    notes TEXT NOT NULL,
    verified_by UUID NOT NULL,
    verified_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS invoices (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id),
    contract_id UUID NOT NULL REFERENCES contracts(id),
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id),
    delivery_receipt_id UUID NOT NULL REFERENCES delivery_receipts(id),
    vendor_id UUID NOT NULL REFERENCES vendors(id),
    external_invoice_number TEXT NOT NULL,
    invoiced_quantity BIGINT NOT NULL CHECK (invoiced_quantity > 0),
    invoiced_amount_idr BIGINT NOT NULL CHECK (invoiced_amount_idr > 0),
    submitted_by UUID NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL,
    UNIQUE (vendor_id, external_invoice_number),
    UNIQUE (contract_id, external_invoice_number)
);

CREATE TABLE IF NOT EXISTS review_cases (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES projects(id),
    status TEXT NOT NULL CHECK (status IN ('open', 'resolved_approved', 'escalated_dispute')),
    reason_codes TEXT[] NOT NULL,
    discrepancy_summary TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    resolved_by UUID,
    resolved_at TIMESTAMPTZ,
    resolution_note TEXT
);

CREATE TABLE IF NOT EXISTS payment_authorizations (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL UNIQUE REFERENCES projects(id),
    invoice_id UUID NOT NULL UNIQUE REFERENCES invoices(id),
    authorized_amount_idr BIGINT NOT NULL CHECK (authorized_amount_idr > 0),
    policy_decision_id UUID NOT NULL REFERENCES policy_decisions(id),
    policy_version_label TEXT NOT NULL,
    authorized_by UUID NOT NULL,
    rationale TEXT NOT NULL,
    authorized_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS settlements (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL UNIQUE REFERENCES projects(id),
    payment_authorization_id UUID NOT NULL UNIQUE REFERENCES payment_authorizations(id),
    invoice_id UUID NOT NULL UNIQUE REFERENCES invoices(id),
    budget_source_id UUID NOT NULL REFERENCES budget_sources(id),
    amount_idr BIGINT NOT NULL CHECK (amount_idr > 0),
    idempotency_key TEXT NOT NULL UNIQUE,
    settled_by UUID NOT NULL,
    settled_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_events (
    seq_no BIGSERIAL PRIMARY KEY,
    event_id UUID NOT NULL UNIQUE,
    event_type TEXT NOT NULL,
    actor_id UUID NOT NULL,
    actor_type TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    resource_id TEXT NOT NULL,
    action TEXT NOT NULL,
    prev_state TEXT,
    new_state TEXT,
    policy_version TEXT NOT NULL,
    policy_decision_id UUID,
    correlation_id UUID NOT NULL,
    causation_id UUID,
    occurred_at TIMESTAMPTZ NOT NULL,
    evidence_refs TEXT[] NOT NULL DEFAULT '{}',
    outcome TEXT NOT NULL,
    reason_codes TEXT[] NOT NULL DEFAULT '{}',
    prev_hash TEXT NOT NULL,
    event_hash TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS outbox_events (
    id UUID PRIMARY KEY,
    event_type TEXT NOT NULL,
    aggregate_type TEXT NOT NULL,
    aggregate_id TEXT NOT NULL,
    payload JSONB NOT NULL,
    correlation_id UUID NOT NULL,
    causation_id UUID,
    idempotency_key TEXT NOT NULL UNIQUE,
    retry_count INTEGER NOT NULL DEFAULT 0,
    published_at TIMESTAMPTZ,
    dead_lettered_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_projects_org_state ON projects (organization_id, state);
CREATE INDEX IF NOT EXISTS idx_audit_events_resource ON audit_events (resource_type, resource_id, seq_no);
CREATE INDEX IF NOT EXISTS idx_outbox_pending ON outbox_events (created_at) WHERE published_at IS NULL AND dead_lettered_at IS NULL;

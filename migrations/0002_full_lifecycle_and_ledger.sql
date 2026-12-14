-- CIVITAS Migration 0002: Double-Entry Ledger, Institutional Memory (Assets & Maintenance),
-- Community Reports, Outcome Evaluations, and Scoped Audit Findings.

CREATE TABLE IF NOT EXISTS community_reports (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    project_id UUID REFERENCES projects(id),
    category TEXT NOT NULL,
    summary TEXT NOT NULL,
    location_label TEXT NOT NULL,
    evidence_sha256 TEXT,
    submitted_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger_journal_entries (
    id UUID PRIMARY KEY,
    project_id UUID REFERENCES projects(id),
    reference_type TEXT NOT NULL,
    reference_id UUID NOT NULL,
    description TEXT NOT NULL,
    reverses_entry_id UUID REFERENCES ledger_journal_entries(id),
    posted_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger_journal_lines (
    id UUID PRIMARY KEY,
    entry_id UUID NOT NULL REFERENCES ledger_journal_entries(id),
    account_code TEXT NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('debit', 'credit')),
    amount_idr BIGINT NOT NULL CHECK (amount_idr > 0)
);

CREATE TABLE IF NOT EXISTS outcome_evaluations (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL UNIQUE REFERENCES projects(id),
    impact_score SMALLINT NOT NULL CHECK (impact_score BETWEEN 1 AND 5),
    beneficiary_summary TEXT NOT NULL,
    environmental_notes TEXT NOT NULL,
    evaluated_by UUID NOT NULL,
    evaluated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS assets (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL UNIQUE REFERENCES projects(id),
    organization_id UUID NOT NULL REFERENCES organizations(id),
    asset_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    recorded_value_idr BIGINT NOT NULL CHECK (recorded_value_idr >= 0),
    registered_by UUID NOT NULL,
    registered_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS maintenance_records (
    id UUID PRIMARY KEY,
    asset_id UUID NOT NULL REFERENCES assets(id),
    project_id UUID NOT NULL REFERENCES projects(id),
    summary TEXT NOT NULL,
    cost_idr BIGINT NOT NULL CHECK (cost_idr >= 0),
    recorded_by UUID NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_findings (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    project_id UUID REFERENCES projects(id),
    severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
    title TEXT NOT NULL,
    details TEXT NOT NULL,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ledger_lines_entry ON ledger_journal_lines (entry_id);
CREATE INDEX IF NOT EXISTS idx_assets_org ON assets (organization_id);
CREATE INDEX IF NOT EXISTS idx_audit_findings_project ON audit_findings (project_id);

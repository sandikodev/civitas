-- CIVITAS Migration 0003: Transactional Runtime Snapshot, Pluggable Governance Votes,
-- Due-Process Challenges, Environmental Metrics, and Signed Audit Checkpoints.

CREATE TABLE IF NOT EXISTS civitas_state_snapshots (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    version BIGINT NOT NULL DEFAULT 0,
    state_json JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS governance_votes (
    project_id UUID NOT NULL REFERENCES projects(id),
    voter_id UUID NOT NULL,
    approve BOOLEAN NOT NULL,
    rationale TEXT NOT NULL,
    cast_at TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (project_id, voter_id)
);

CREATE TABLE IF NOT EXISTS challenge_cases (
    id UUID PRIMARY KEY,
    organization_id UUID NOT NULL REFERENCES organizations(id),
    project_id UUID NOT NULL REFERENCES projects(id),
    challenger_id UUID NOT NULL,
    reason TEXT NOT NULL,
    requested_correction TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('open', 'upheld_correction_applied', 'dismissed_with_reason')),
    created_at TIMESTAMPTZ NOT NULL,
    resolved_by UUID,
    resolution_rationale TEXT,
    resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS environmental_metrics (
    project_id UUID PRIMARY KEY REFERENCES projects(id),
    waste_managed_kg BIGINT NOT NULL CHECK (waste_managed_kg >= 0),
    energy_saved_kwh BIGINT NOT NULL CHECK (energy_saved_kwh >= 0),
    compliance_notes TEXT NOT NULL,
    recorded_by UUID NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_checkpoints (
    checkpoint_id TEXT PRIMARY KEY,
    event_count BIGINT NOT NULL CHECK (event_count >= 0),
    tip_seq_no BIGINT NOT NULL CHECK (tip_seq_no >= 0),
    tip_event_hash TEXT NOT NULL,
    generated_at TIMESTAMPTZ NOT NULL,
    hmac_sha256 TEXT NOT NULL
);

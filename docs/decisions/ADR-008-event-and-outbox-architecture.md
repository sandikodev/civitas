# ADR-008: Event and Outbox Architecture

- **Status:** Accepted (Design Specification); Runtime Worker Deferred to Phase 5
- **Date:** 2026-12-14

## Context
CIVITAS must deliver reliable domain events for asynchronous audit indexing, notifications, and future AI agent workflows without risking dual-write inconsistency between state changes and emitted events (Section 11.2).

## Problem
How should domain events be persisted and dispatched reliably without introducing premature distributed message brokers?

## Considered Options
1. **PostgreSQL Transactional Outbox table (`outbox_events`)** committed atomically in the same SQL transaction as workflow/ledger updates, paired with idempotent consumers.
2. **Best-effort in-process fire-and-forget async channels or immediate external broker publishing.**
3. **Kafka/NATS cluster from Phase 1.**

## Decision
Specify the **Transactional Outbox pattern** in `migrations/0001_initial_schema.sql` (`outbox_events` with `correlation_id`, `causation_id`, `idempotency_key`, `retry_count`, `dead_lettered_at`), while keeping the Phase 1–2 synchronous vertical slice free of unnecessary background workers until Phase 5/6 async consumers exist.

## Rationale
Eliminates dual-write loss between PostgreSQL commits and async event consumers while adhering to Section 11.2 ("Do not implement distributed infrastructure prematurely").

## Consequences
- Outbox schema is designed from Day 1 alongside domain tables.
- Consumers built in Phases 5–6 must be strictly idempotent and deduplicate by `event_id`.

## Security Implications
Outbox payloads must exclude secrets/credentials and obey data classification boundaries.

## Rejected Alternatives
- **Kafka/RabbitMQ in Phase 1:** Premature distributed infrastructure.

## Revisit Conditions
Activate polling/LISTEN-NOTIFY outbox dispatcher when Phase 5 agent triggers or Phase 6 real-time notifications are implemented.

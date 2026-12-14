//! Authoritative PostgreSQL `CivitasRepository` implementation via `sqlx`.
//!
//! Preserves atomic `StateSnapshot` row locking (`SELECT ... FOR UPDATE`), appends
//! hash-chained audit records into the relational `audit_events` table, and writes
//! transactional outbox events inside the same database commit boundary.

#![forbid(unsafe_code)]

use civitas_domain::ActorType;
use civitas_workflow::{CivitasRepository, StateSnapshot};
use sqlx::{PgPool, Postgres, Row, postgres::PgPoolOptions, types::Json};
use std::future::Future;
use std::sync::{Arc, mpsc};
use tokio::runtime::Runtime;

#[derive(Debug, Clone)]
pub struct PostgresRepository {
    pool: PgPool,
    rt: Arc<Runtime>,
}

impl PostgresRepository {
    /// Connects to PostgreSQL at `database_url`, runs baseline schema migrations,
    /// and ensures the singleton authoritative snapshot row exists.
    pub fn connect_and_migrate(database_url: &str) -> Result<Self, String> {
        let rt = Arc::new(
            Runtime::new().map_err(|e| format!("failed creating tokio runtime for pg: {e}"))?,
        );
        let pool = rt
            .block_on(async {
                PgPoolOptions::new()
                    .max_connections(8)
                    .connect(database_url)
                    .await
            })
            .map_err(|e| format!("failed connecting to postgres: {e}"))?;

        let repo = Self { pool, rt };
        repo.initialize_schema()?;
        Ok(repo)
    }

    pub fn from_pool(pool: PgPool) -> Result<Self, String> {
        let rt = Arc::new(
            Runtime::new().map_err(|e| format!("failed creating tokio runtime for pg: {e}"))?,
        );
        Ok(Self { pool, rt })
    }

    /// Runs idempotent DDL migrations `0001`, `0002`, and `0003` and initializes snapshot row 1.
    pub fn initialize_schema(&self) -> Result<(), String> {
        let sql_0001 = include_str!("../../../migrations/0001_initial_schema.sql");
        let sql_0002 = include_str!("../../../migrations/0002_full_lifecycle_and_ledger.sql");
        let sql_0003 = include_str!("../../../migrations/0003_runtime_snapshot_and_governance.sql");
        let initial_snap = serde_json::to_value(StateSnapshot::default())
            .map_err(|e| format!("failed serializing empty snapshot: {e}"))?;

        self.run_blocking(async {
            for migration in [sql_0001, sql_0002, sql_0003] {
                sqlx::raw_sql(migration)
                    .execute(&self.pool)
                    .await
                    .map_err(|e| format!("postgres migration error: {e}"))?;
            }
            sqlx::query(
                "INSERT INTO civitas_state_snapshots (id, version, state_json)
                 VALUES (1, 0, $1)
                 ON CONFLICT (id) DO NOTHING",
            )
            .bind(Json(initial_snap))
            .execute(&self.pool)
            .await
            .map_err(|e| format!("failed initializing snapshot row: {e}"))?;
            Ok(())
        })
    }

    fn run_blocking<T: Send>(
        &self,
        fut: impl Future<Output = Result<T, String>> + Send,
    ) -> Result<T, String> {
        if tokio::runtime::Handle::try_current().is_ok() {
            std::thread::scope(|scope| {
                scope
                    .spawn(|| self.rt.block_on(fut))
                    .join()
                    .map_err(|_| "postgres worker thread panicked".to_string())?
            })
        } else {
            self.rt.block_on(fut)
        }
    }

    /// Reads relational `audit_events` count to verify transactional mirroring in tests/audits.
    pub fn relational_audit_count(&self) -> Result<i64, String> {
        self.run_blocking(async {
            let row = sqlx::query("SELECT COUNT(*) AS cnt FROM audit_events")
                .fetch_one(&self.pool)
                .await
                .map_err(|e| format!("failed counting audit_events: {e}"))?;
            row.try_get::<i64, _>("cnt")
                .map_err(|e| format!("failed decoding count: {e}"))
        })
    }
}

impl CivitasRepository for PostgresRepository {
    fn with_read<T>(&self, f: impl FnOnce(&StateSnapshot) -> T) -> Result<T, String> {
        let snap: StateSnapshot = self.run_blocking(async {
            let row = sqlx::query("SELECT state_json FROM civitas_state_snapshots WHERE id = 1")
                .fetch_one(&self.pool)
                .await
                .map_err(|e| format!("failed reading postgres snapshot: {e}"))?;
            let Json(snapshot): Json<StateSnapshot> = row
                .try_get("state_json")
                .map_err(|e| format!("failed decoding snapshot json: {e}"))?;
            Ok(snapshot)
        })?;
        Ok(f(&snap))
    }

    fn with_write_tx<T>(
        &self,
        f: impl FnOnce(&mut StateSnapshot) -> Result<T, String>,
    ) -> Result<T, String> {
        // Hold a real `FOR UPDATE` PostgreSQL transaction on a dedicated async worker while
        // executing the domain closure `f` on the caller thread (no `Send` bound required on `T`).
        let (snap_tx, snap_rx) = mpsc::sync_channel::<Result<StateSnapshot, String>>(1);
        let (commit_tx, commit_rx) = mpsc::sync_channel::<Option<StateSnapshot>>(1);

        std::thread::scope(|scope| {
            let worker = scope.spawn(move || -> Result<(), String> {
                self.rt.block_on(async {
                    let mut tx: sqlx::Transaction<'_, Postgres> = self
                        .pool
                        .begin()
                        .await
                        .map_err(|e| format!("failed beginning postgres tx: {e}"))?;

                    let row = match sqlx::query(
                        "SELECT state_json FROM civitas_state_snapshots WHERE id = 1 FOR UPDATE",
                    )
                    .fetch_one(&mut *tx)
                    .await
                    {
                        Ok(r) => r,
                        Err(e) => {
                            let msg = format!("failed locking postgres snapshot row: {e}");
                            let _ = snap_tx.send(Err(msg.clone()));
                            return Err(msg);
                        }
                    };

                    let Json(prev_snap): Json<StateSnapshot> = match row.try_get("state_json") {
                        Ok(s) => s,
                        Err(e) => {
                            let msg = format!("failed decoding snapshot json: {e}");
                            let _ = snap_tx.send(Err(msg.clone()));
                            return Err(msg);
                        }
                    };

                    let prev_audit_len = prev_snap.audit_events.len();
                    if snap_tx.send(Ok(prev_snap)).is_err() {
                        return Err("caller dropped before receiving snapshot".to_string());
                    }

                    let Some(updated_snap) = commit_rx.recv().ok().flatten() else {
                        let _ = tx.rollback().await;
                        return Ok(());
                    };

                    sqlx::query(
                        "UPDATE civitas_state_snapshots
                         SET version = version + 1, state_json = $1, updated_at = NOW()
                         WHERE id = 1",
                    )
                    .bind(Json(&updated_snap))
                    .execute(&mut *tx)
                    .await
                    .map_err(|e| format!("failed persisting snapshot update: {e}"))?;

                    for event in updated_snap.audit_events.iter().skip(prev_audit_len) {
                        let actor_type = match event.actor_type {
                            ActorType::Human => "human",
                            ActorType::Agent => "agent",
                        };
                        sqlx::query(
                            "INSERT INTO audit_events (
                                seq_no, event_id, event_type, actor_id, actor_type,
                                resource_type, resource_id, action, prev_state, new_state,
                                policy_version, policy_decision_id, correlation_id, causation_id,
                                occurred_at, evidence_refs, outcome, reason_codes, prev_hash, event_hash
                            ) VALUES (
                                $1, $2, $3, $4, $5,
                                $6, $7, $8, $9, $10,
                                $11, $12, $13, $14,
                                $15, $16, $17, $18, $19, $20
                            ) ON CONFLICT (event_id) DO NOTHING",
                        )
                        .bind(event.seq_no as i64)
                        .bind(event.event_id.as_uuid())
                        .bind(&event.event_type)
                        .bind(event.actor_id.as_uuid())
                        .bind(actor_type)
                        .bind(&event.resource_type)
                        .bind(&event.resource_id)
                        .bind(&event.action)
                        .bind(&event.prev_state)
                        .bind(&event.new_state)
                        .bind(&event.policy_version)
                        .bind(event.policy_decision_id.map(|id| id.as_uuid()))
                        .bind(event.correlation_id.as_uuid())
                        .bind(event.causation_id.map(|id| id.as_uuid()))
                        .bind(event.timestamp)
                        .bind(&event.evidence_refs)
                        .bind(&event.outcome)
                        .bind(&event.reason_codes)
                        .bind(&event.prev_hash)
                        .bind(&event.event_hash)
                        .execute(&mut *tx)
                        .await
                        .map_err(|e| format!("failed inserting audit_event mirror row: {e}"))?;

                        let outbox_payload = serde_json::to_value(event)
                            .map_err(|e| format!("failed encoding outbox payload: {e}"))?;
                        sqlx::query(
                            "INSERT INTO outbox_events (
                                id, event_type, aggregate_type, aggregate_id,
                                payload, correlation_id, causation_id, idempotency_key
                            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                            ON CONFLICT (idempotency_key) DO NOTHING",
                        )
                        .bind(uuid::Uuid::new_v4())
                        .bind(&event.event_type)
                        .bind(&event.resource_type)
                        .bind(&event.resource_id)
                        .bind(Json(outbox_payload))
                        .bind(event.correlation_id.as_uuid())
                        .bind(event.causation_id.map(|id| id.as_uuid()))
                        .bind(format!("audit:{}:{}", event.seq_no, event.event_id))
                        .execute(&mut *tx)
                        .await
                        .map_err(|e| format!("failed inserting outbox_event row: {e}"))?;
                    }

                    tx.commit()
                        .await
                        .map_err(|e| format!("failed committing postgres tx: {e}"))?;

                    Ok(())
                })
            });

            let mut snap = match snap_rx.recv() {
                Ok(Ok(s)) => s,
                Ok(Err(e)) => {
                    let _ = commit_tx.send(None);
                    let _ = worker.join();
                    return Err(e);
                }
                Err(_) => {
                    let _ = worker.join();
                    return Err("postgres tx worker terminated unexpectedly".to_string());
                }
            };

            let outcome = match f(&mut snap) {
                Ok(val) => {
                    let _ = commit_tx.send(Some(snap));
                    Ok(val)
                }
                Err(e) => {
                    let _ = commit_tx.send(None);
                    Err(e)
                }
            };

            let worker_res = worker
                .join()
                .map_err(|_| "postgres tx worker thread panicked".to_string())?;
            worker_res?;
            outcome
        })
    }
}

use thiserror::Error;

/// Structured domain errors for state transitions, financial invariants, and validation.
#[derive(Debug, Error, Clone, PartialEq, Eq)]
pub enum DomainError {
    #[error("validation failed: {0}")]
    Validation(String),

    #[error("invalid state transition from {from} to {to}")]
    InvalidStateTransition { from: String, to: String },

    #[error("monetary arithmetic overflow")]
    ArithmeticOverflow,

    #[error("negative money amount is not allowed: {0}")]
    NegativeMoney(i64),

    #[error("currency mismatch: expected {expected}, got {actual}")]
    CurrencyMismatch { expected: String, actual: String },

    #[error("insufficient budget: available {available}, requested {requested}")]
    InsufficientBudget { available: i64, requested: i64 },
}

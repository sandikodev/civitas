//! Deterministic, versioned policy evaluation engine for CIVITAS.
//! LLMs never act as policy authorities.

pub mod engine;
pub mod types;

pub use engine::PolicyEngine;
pub use types::{Operation, PolicyContext, PolicyDecision, PolicyOutcome, PolicyVersion};

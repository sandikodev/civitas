# ADR-007: Financial Representation

- **Status:** Accepted
- **Date:** 2026-12-14

## Context
CIVITAS simulates public budgets, contract pricing, invoice matching, and settlements in Indonesian Rupiah (`IDR`) and requires exact, auditable financial math (Section 6.3).

## Problem
How should money values be represented and manipulated across domain logic, APIs, and storage?

## Considered Options
1. **Exact integer fixed-point `Money` struct (`i64` minor units + explicit `Currency` + `scale`)** with checked arithmetic.
2. **IEEE-754 floating-point (`f64`).**
3. **External arbitrary-precision `rust_decimal` crate.**

## Decision
Represent monetary values using a domain **`Money` struct backed by exact integer `i64` (`BIGINT` in PostgreSQL) with explicit `Currency::IDR` and `scale`**, using checked arithmetic (`checked_add`, `checked_sub`) and prohibiting floats.

## Rationale
`f64` causes binary rounding errors unsuitable for accounting. Integer minor-unit representation (`i64` up to ~9.2 quintillion IDR) maps cleanly to PostgreSQL `BIGINT`, requires zero external dependencies in `civitas-domain`, and prevents silent overflow via checked operations.

## Consequences
- JSON APIs serialize `Money` as structured `{ "amount": 250000000, "currency": "IDR", "scale": 0 }` (never `f64`).
- Multi-currency FX conversion (not needed in simulator) would require an explicit rate table if added later.

## Security Implications
Prevents floating-point rounding exploitation and silent integer overflow bugs.

## Rejected Alternatives
- **`f64` floats:** Rejected unconditionally per Section 6.3.

## Revisit Conditions
Revisit adopting `i128` or `rust_decimal` if sub-unit fractional tax/currency calculations beyond `scale: 0` / `scale: 2` become necessary.

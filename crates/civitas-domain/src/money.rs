use crate::DomainError;
use serde::{Deserialize, Serialize};
use std::fmt;

/// Supported simulation currencies.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub enum Currency {
    IDR,
}

impl fmt::Display for Currency {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::IDR => write!(f, "IDR"),
        }
    }
}

/// Exact integer fixed-point money representation.
/// Never uses floating-point arithmetic.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct Money {
    amount: i64,
    currency: Currency,
    scale: u8,
}

impl Money {
    /// Creates a non-negative IDR money amount (scale 0, whole Rupiah).
    pub fn idr(amount: i64) -> Result<Self, DomainError> {
        if amount < 0 {
            return Err(DomainError::NegativeMoney(amount));
        }
        Ok(Self {
            amount,
            currency: Currency::IDR,
            scale: 0,
        })
    }

    /// Zero IDR.
    #[must_use]
    pub const fn zero_idr() -> Self {
        Self {
            amount: 0,
            currency: Currency::IDR,
            scale: 0,
        }
    }

    #[must_use]
    pub const fn amount(self) -> i64 {
        self.amount
    }

    #[must_use]
    pub const fn currency(self) -> Currency {
        self.currency
    }

    #[must_use]
    pub const fn scale(self) -> u8 {
        self.scale
    }

    #[must_use]
    pub const fn is_zero(self) -> bool {
        self.amount == 0
    }

    #[must_use]
    pub const fn is_positive(self) -> bool {
        self.amount > 0
    }

    /// Checked addition ensuring matching currency/scale and no integer overflow.
    pub fn checked_add(self, rhs: Self) -> Result<Self, DomainError> {
        self.ensure_same_unit(rhs)?;
        let sum = self
            .amount
            .checked_add(rhs.amount)
            .ok_or(DomainError::ArithmeticOverflow)?;
        Ok(Self {
            amount: sum,
            currency: self.currency,
            scale: self.scale,
        })
    }

    /// Checked subtraction ensuring non-negative result.
    pub fn checked_sub(self, rhs: Self) -> Result<Self, DomainError> {
        self.ensure_same_unit(rhs)?;
        let diff = self
            .amount
            .checked_sub(rhs.amount)
            .ok_or(DomainError::ArithmeticOverflow)?;
        if diff < 0 {
            return Err(DomainError::NegativeMoney(diff));
        }
        Ok(Self {
            amount: diff,
            currency: self.currency,
            scale: self.scale,
        })
    }

    fn ensure_same_unit(self, rhs: Self) -> Result<(), DomainError> {
        if self.currency != rhs.currency {
            return Err(DomainError::CurrencyMismatch {
                expected: self.currency.to_string(),
                actual: rhs.currency.to_string(),
            });
        }
        if self.scale != rhs.scale {
            return Err(DomainError::Validation(format!(
                "money scale mismatch: {} vs {}",
                self.scale, rhs.scale
            )));
        }
        Ok(())
    }
}

impl fmt::Display for Money {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} {}", self.currency, self.amount)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_negative_idr() {
        let err = Money::idr(-1).expect_err("negative money must fail");
        assert_eq!(err, DomainError::NegativeMoney(-1));
    }

    #[test]
    fn checked_arithmetic_enforces_overflow_and_underflow() {
        let a = Money::idr(250_000_000).expect("valid");
        let b = Money::idr(100_000_000).expect("valid");
        assert_eq!(a.checked_add(b).expect("sum").amount(), 350_000_000);
        assert_eq!(a.checked_sub(b).expect("diff").amount(), 150_000_000);
        assert!(b.checked_sub(a).is_err());
        assert_eq!(
            Money::idr(i64::MAX)
                .expect("max")
                .checked_add(Money::idr(1).expect("one")),
            Err(DomainError::ArithmeticOverflow)
        );
    }
}

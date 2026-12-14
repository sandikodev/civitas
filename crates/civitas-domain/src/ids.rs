use serde::{Deserialize, Serialize};
use std::fmt;
use std::str::FromStr;
use uuid::Uuid;

macro_rules! define_id {
    ($name:ident, $doc:expr) => {
        #[doc = $doc]
        #[derive(
            Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize,
        )]
        #[serde(transparent)]
        pub struct $name(Uuid);

        impl $name {
            /// Generates a new random v4 identifier.
            #[must_use]
            pub fn new_v4() -> Self {
                Self(Uuid::new_v4())
            }

            /// Wraps an existing UUID.
            #[must_use]
            pub const fn from_uuid(uuid: Uuid) -> Self {
                Self(uuid)
            }

            /// Returns the inner UUID value.
            #[must_use]
            pub const fn as_uuid(self) -> Uuid {
                self.0
            }
        }

        impl fmt::Display for $name {
            fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                write!(f, "{}", self.0)
            }
        }

        impl FromStr for $name {
            type Err = uuid::Error;

            fn from_str(s: &str) -> Result<Self, Self::Err> {
                Uuid::parse_str(s).map(Self)
            }
        }
    };
}

define_id!(
    OrganizationId,
    "Strongly typed identifier for an Organization."
);
define_id!(
    ActorId,
    "Strongly typed identifier for a human or AI actor."
);
define_id!(
    PolicyVersionId,
    "Strongly typed identifier for a PolicyVersion."
);
define_id!(
    PolicyDecisionId,
    "Strongly typed identifier for a PolicyDecision."
);
define_id!(ProjectId, "Strongly typed identifier for a Project.");
define_id!(
    BudgetSourceId,
    "Strongly typed identifier for a BudgetSource."
);
define_id!(
    BudgetAllocationId,
    "Strongly typed identifier for a BudgetAllocation."
);
define_id!(
    ProcurementId,
    "Strongly typed identifier for a ProcurementPackage."
);
define_id!(
    VendorId,
    "Strongly typed identifier for a Vendor/Contractor."
);
define_id!(ContractId, "Strongly typed identifier for a Contract.");
define_id!(
    PurchaseOrderId,
    "Strongly typed identifier for a PurchaseOrder."
);
define_id!(
    EvidenceId,
    "Strongly typed identifier for an Evidence artifact."
);
define_id!(
    DeliveryReceiptId,
    "Strongly typed identifier for a DeliveryReceipt."
);
define_id!(
    VerificationId,
    "Strongly typed identifier for a VerificationRecord."
);
define_id!(InvoiceId, "Strongly typed identifier for an Invoice.");
define_id!(
    PaymentAuthorizationId,
    "Strongly typed identifier for a PaymentAuthorization."
);
define_id!(SettlementId, "Strongly typed identifier for a Settlement.");
define_id!(ReviewCaseId, "Strongly typed identifier for a ReviewCase.");
define_id!(AuditEventId, "Strongly typed identifier for an AuditEvent.");
define_id!(
    CommunityReportId,
    "Strongly typed identifier for a CommunityReport."
);
define_id!(
    OutcomeEvaluationId,
    "Strongly typed identifier for an OutcomeEvaluation."
);
define_id!(AssetId, "Strongly typed identifier for a registered Asset.");
define_id!(
    MaintenanceRecordId,
    "Strongly typed identifier for a MaintenanceRecord."
);
define_id!(
    AuditFindingId,
    "Strongly typed identifier for a scoped AuditFinding."
);
define_id!(
    ChallengeId,
    "Strongly typed identifier for a human/vendor ChallengeCase."
);
define_id!(
    CorrelationId,
    "Strongly typed identifier for cross-stage correlation."
);
define_id!(
    CausationId,
    "Strongly typed identifier for causal event linkage."
);

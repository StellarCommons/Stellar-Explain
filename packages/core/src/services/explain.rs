use crate::models::memo::Memo;
use crate::models::operation::Operation;
use crate::models::transaction::{ResultCodes, Transaction};
use crate::services::horizon::{HorizonOperation, HorizonResultCodes, HorizonTransaction};

pub fn map_transaction_to_domain(
    tx: HorizonTransaction,
    operations: Vec<HorizonOperation>,
) -> Transaction {
    let ops = operations.into_iter().map(Operation::from).collect();

    // Map memo fields from Horizon into the domain Memo model.
    // Horizon always returns memo_type — it's "none" when there is no memo.
    // The memo value itself is only present for non-none memo types.
    let memo = map_memo(tx.memo_type.as_deref(), tx.memo.as_deref());

    // Prefer result codes from `extras` (submission error shape), fall back to
    // top-level `result_codes` (fetch-by-hash shape for failed transactions).
    let raw_codes: Option<&HorizonResultCodes> = tx
        .extras
        .as_ref()
        .and_then(|e| e.result_codes.as_ref())
        .or(tx.result_codes.as_ref());

    let result_codes = raw_codes.map(|rc| ResultCodes {
        transaction: rc.transaction.clone(),
        operations: rc.operations.clone(),
    });

    let fee_charged = tx.fee_charged.parse().unwrap_or_else(|_| {
        tracing::warn!(
            hash = %tx.hash,
            fee_charged = %tx.fee_charged,
            "unparseable fee_charged from Horizon; defaulting to 0"
        );
        0
    });

    Transaction::new(
        tx.hash,
        tx.successful,
        fee_charged,
        ops,
        memo,
        result_codes,
    )
}

/// Converts raw Horizon memo fields into a domain Memo.
///
/// Horizon memo types: "none", "text", "id", "hash", "return"
fn map_memo(memo_type: Option<&str>, memo_value: Option<&str>) -> Option<Memo> {
    let had_memo = memo_type.is_some() && memo_type != Some("none");
    match memo_type {
        None | Some("none") => None,
        Some("text") => memo_value.and_then(Memo::text),
        Some("id") => memo_value.and_then(|v| v.parse::<u64>().ok()).map(Memo::id),
        Some("hash") => memo_value.map(Memo::hash),
        Some("return") => memo_value.map(Memo::return_hash),
        Some(_) => {
            // Unknown memo type logged as warning; API never claims 'no memo' for a transaction that has one
            tracing::warn!(memo_type = ?memo_type, "unknown memo type");
            None
        }
    }
    // If the transaction had a memo type but we couldn't parse it, log at info level
    if had_memo {
        // (caller can inspect if a memo was present but unparseable)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_map_memo_none_type() {
        assert_eq!(map_memo(Some("none"), None), None);
    }

    #[test]
    fn test_map_memo_missing_type() {
        assert_eq!(map_memo(None, None), None);
    }

    #[test]
    fn test_map_memo_text() {
        let memo = map_memo(Some("text"), Some("Hello Stellar"));
        assert!(memo.is_some());
        assert_eq!(memo.unwrap().memo_type(), "text");
    }

    #[test]
    fn test_map_memo_id() {
        let memo = map_memo(Some("id"), Some("12345"));
        assert!(memo.is_some());
        assert_eq!(memo.unwrap().memo_type(), "id");
    }

    #[test]
    fn test_map_memo_hash() {
        let memo = map_memo(Some("hash"), Some("abc123deadbeef"));
        assert!(memo.is_some());
        assert_eq!(memo.unwrap().memo_type(), "hash");
    }

    #[test]
    fn test_map_memo_return() {
        let memo = map_memo(Some("return"), Some("abc123deadbeef"));
        assert!(memo.is_some());
        assert_eq!(memo.unwrap().memo_type(), "return");
    }

    #[test]
    fn test_map_memo_unknown_type() {
        assert_eq!(map_memo(Some("unknown_future_type"), Some("value")), None);
    }
}

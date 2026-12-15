use utoipa::OpenApi;

#[derive(OpenApi)]
#[openapi(
    paths(
        health::health,
        tx::get_tx_explanation,
        account::get_account_explanation,
        account::get_account_transactions,
        analytics::get_analytics_summary,
        analytics::ingest_event,
    ),
    components(
        schemas(
            health::HealthResponse,
            tx::TxExplanationResponse,
            account::AccountExplanationResponse,
            account::AccountHistoryTransaction,
            account::AccountHistoryResponse,
            analytics::EventCount,
            analytics::SummaryResponse,
            crate::errors::ApiError,
            crate::errors::ErrorBody,
        )
    ),
    tags(
        (name = "health", description = "Health check endpoints"),
        (name = "transactions", description = "Transaction explanation endpoints"),
        (name = "accounts", description = "Account explanation and history endpoints"),
        (name = "analytics", description = "Analytics event ingestion and summary endpoints")
    )
)]
pub struct ApiDoc;

pub mod account;
pub mod analytics;
pub mod health;
pub mod tx;

#[cfg(test)]
mod tests {
    use super::ApiDoc;
    use utoipa::OpenApi;

    #[test]
    fn openapi_spec_includes_all_mounted_routes() {
        let doc = ApiDoc::openapi();
        let expected_paths = [
            "/health",
            "/tx/{hash}",
            "/account/{address}",
            "/account/{address}/history",
            "/analytics/summary",
            "/analytics/events",
        ];

        for path in expected_paths {
            assert!(
                doc.paths.paths.contains_key(path),
                "OpenAPI spec is missing mounted route: {path}"
            );
        }
    }
}

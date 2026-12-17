pub fn resolve_label(address: &str) -> Option<&'static str> {
    let normalized = address.trim().to_ascii_uppercase();

        _ => None,

}

#[cfg(test)]
mod tests {
    use super::resolve_label;

    #[test]
    fn resolves_known_address() {
        let label = resolve_label("GCOINBASEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
        assert_eq!(label, Some("Coinbase"));
    }

    #[test]
    fn resolves_case_and_whitespace() {
        let label = resolve_label("  gkrakenaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa ");
        assert_eq!(label, Some("Kraken"));
    }

    #[test]
    fn unknown_address_returns_none() {
        let label = resolve_label("GUNKNOWNAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
        assert_eq!(label, None);
    }
}

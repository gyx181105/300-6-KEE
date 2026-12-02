//! Fine-grained read policy (OR-03 / V0.2 §4.2) — type-level PDP.
//!
//! Call **after** [`crate::access::require_kb`]. Missing / unparseable policy
//! for an enabled gate fails closed (`Deny` / `Error`), never open.
//!
//! Stored on `knowledge_bases.read_policy` (JSONB). Empty `{}` = disabled.
//! Lab overrides: `KEE_READ_POLICY_JSON`, `KEE_FINE_GRAINED_POLICY_V2`.

use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use uuid::Uuid;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Effect {
    Allow,
    Filter,
    Deny,
    Error,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PolicyDecision {
    pub effect: Effect,
    pub policy_version: String,
    pub decision_id: Uuid,
    pub reasons: Vec<String>,
}

impl PolicyDecision {
    fn make(effect: Effect, version: &str, reasons: Vec<String>) -> Self {
        Self {
            effect,
            policy_version: version.to_owned(),
            decision_id: Uuid::now_v7(),
            reasons,
        }
    }
}

/// Type-level read policy for one KB.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PolicySpec {
    /// When false, every decide returns Allow (legacy bases).
    #[serde(default)]
    pub enabled: bool,
    pub version: String,
    /// Entity type **keys** the actor may not see at all.
    #[serde(default)]
    pub deny_entity_types: Vec<String>,
    /// If non-empty, only these type keys are visible (intersected with deny).
    #[serde(default)]
    pub allow_entity_types: Vec<String>,
}

impl PolicySpec {
    pub fn parse(raw: &str) -> Result<Self, String> {
        serde_json::from_str(raw).map_err(|e| format!("policy_parse: {e}"))
    }

    /// Fail closed: bad JSON → Error decision, not Allow.
    pub fn parse_or_error(raw: &str) -> Result<Self, PolicyDecision> {
        Self::parse(raw).map_err(|reason| {
            PolicyDecision::make(Effect::Error, "invalid", vec![reason])
        })
    }

    pub fn decide_entity_type(&self, type_key: &str) -> PolicyDecision {
        if !self.enabled {
            return PolicyDecision::make(Effect::Allow, &self.version, vec![]);
        }
        let denied: HashSet<&str> = self.deny_entity_types.iter().map(String::as_str).collect();
        if denied.contains(type_key) {
            return PolicyDecision::make(
                Effect::Deny,
                &self.version,
                vec!["ENTITY_TYPE_DENIED".into()],
            );
        }
        if !self.allow_entity_types.is_empty() {
            let allowed: HashSet<&str> =
                self.allow_entity_types.iter().map(String::as_str).collect();
            if !allowed.contains(type_key) {
                return PolicyDecision::make(
                    Effect::Filter,
                    &self.version,
                    vec!["ENTITY_TYPE_NOT_ALLOWED".into()],
                );
            }
        }
        PolicyDecision::make(Effect::Allow, &self.version, vec![])
    }

    /// Drop entities whose type is Deny or Filter. Does not reveal why in the
    /// returned list (side-channel safe for callers that only expose the list).
    pub fn filter_entities<'a, T>(
        &self,
        items: impl IntoIterator<Item = (T, &'a str)>,
    ) -> Vec<T> {
        items
            .into_iter()
            .filter(|(_, type_key)| {
                matches!(
                    self.decide_entity_type(type_key).effect,
                    Effect::Allow
                )
            })
            .map(|(item, _)| item)
            .collect()
    }

    /// Counts only Allow — denied types must not inflate existence probes.
    pub fn visible_count<'a>(&self, type_keys: impl IntoIterator<Item = &'a str>) -> usize {
        type_keys
            .into_iter()
            .filter(|k| matches!(self.decide_entity_type(k).effect, Effect::Allow))
            .count()
    }
}

/// After KB RBAC succeeded: evaluate a resource label set for a read.
pub fn decide_read(spec: &PolicySpec, entity_type_key: Option<&str>) -> PolicyDecision {
    match entity_type_key {
        None if spec.enabled => PolicyDecision::make(
            Effect::Filter,
            &spec.version,
            vec!["UNKNOWN_RESOURCE_TYPE".into()],
        ),
        None => PolicyDecision::make(Effect::Allow, &spec.version, vec![]),
        Some(key) => spec.decide_entity_type(key),
    }
}

fn env_read_policy_json() -> Option<String> {
    match std::env::var("KEE_READ_POLICY_JSON") {
        Ok(v) if !v.trim().is_empty() => Some(v),
        _ => None,
    }
}

fn env_force_enabled() -> bool {
    match std::env::var("KEE_FINE_GRAINED_POLICY_V2") {
        Ok(v) => {
            let v = v.trim();
            !(v.is_empty()
                || v == "0"
                || v.eq_ignore_ascii_case("false")
                || v.eq_ignore_ascii_case("off"))
        }
        Err(_) => false,
    }
}

/// Fail-closed stand-in when JSON cannot be parsed.
fn unsatisfiable(version: &str) -> PolicySpec {
    PolicySpec {
        enabled: true,
        version: version.into(),
        deny_entity_types: Vec::new(),
        allow_entity_types: vec!["__policy_unsatisfiable__".into()],
    }
}

fn from_json_value(raw: serde_json::Value) -> PolicySpec {
    if raw.as_object().is_some_and(|o| o.is_empty()) || raw.is_null() {
        return PolicySpec::default();
    }
    match serde_json::from_value::<PolicySpec>(raw) {
        Ok(mut spec) => {
            if env_force_enabled() {
                spec.enabled = true;
            }
            spec
        }
        Err(_) => unsatisfiable("invalid"),
    }
}

/// Load the KB's read policy (or `KEE_READ_POLICY_JSON` lab override).
pub async fn load_for_kb(pool: &sqlx::PgPool, kb_id: Uuid) -> kee_core::AppResult<PolicySpec> {
    if let Some(raw) = env_read_policy_json() {
        return Ok(match PolicySpec::parse(&raw) {
            Ok(mut spec) => {
                spec.enabled = true;
                spec
            }
            Err(_) => unsatisfiable("invalid_env"),
        });
    }
    let raw: Option<serde_json::Value> =
        sqlx::query_scalar("SELECT read_policy FROM knowledge_bases WHERE id = $1")
            .bind(kb_id)
            .fetch_optional(pool)
            .await?;
    Ok(from_json_value(raw.unwrap_or_else(|| serde_json::json!({}))))
}

/// Drop graph nodes the policy rejects; drop edges that touch a dropped node.
pub fn filter_graph(
    spec: &PolicySpec,
    nodes: Vec<kee_core::models::GraphNode>,
    edges: Vec<kee_core::models::GraphEdge>,
) -> (Vec<kee_core::models::GraphNode>, Vec<kee_core::models::GraphEdge>) {
    if !spec.enabled {
        return (nodes, edges);
    }
    let nodes: Vec<_> = nodes
        .into_iter()
        .filter(|n| {
            matches!(
                decide_read(spec, n.type_key.as_deref()).effect,
                Effect::Allow
            )
        })
        .collect();
    let keep: HashSet<Uuid> = nodes.iter().map(|n| n.id).collect();
    let edges: Vec<_> = edges
        .into_iter()
        .filter(|e| keep.contains(&e.source) && keep.contains(&e.target))
        .collect();
    (nodes, edges)
}

/// Filter a search page. When the policy is on, `total` is the kept page size
/// (never the pre-filter count) so denied types cannot inflate existence probes.
pub fn filter_entity_page(
    spec: &PolicySpec,
    entities: Vec<kee_core::models::GraphNode>,
    reported_total: i64,
) -> (Vec<kee_core::models::GraphNode>, i64) {
    if !spec.enabled {
        return (entities, reported_total);
    }
    let kept: Vec<_> = entities
        .into_iter()
        .filter(|n| {
            matches!(
                decide_read(spec, n.type_key.as_deref()).effect,
                Effect::Allow
            )
        })
        .collect();
    let n = kept.len() as i64;
    (kept, n)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn gated() -> PolicySpec {
        PolicySpec {
            enabled: true,
            version: "v0-test".into(),
            deny_entity_types: vec!["secret_finding".into()],
            allow_entity_types: vec!["disease".into(), "drug".into()],
        }
    }

    #[test]
    fn disabled_policy_allows_everything() {
        let spec = PolicySpec {
            enabled: false,
            version: "off".into(),
            deny_entity_types: vec!["anything".into()],
            allow_entity_types: vec![],
        };
        assert_eq!(spec.decide_entity_type("anything").effect, Effect::Allow);
    }

    #[test]
    fn deny_list_blocks_type() {
        let d = gated().decide_entity_type("secret_finding");
        assert_eq!(d.effect, Effect::Deny);
        assert!(d.reasons.iter().any(|r| r == "ENTITY_TYPE_DENIED"));
    }

    #[test]
    fn allow_list_filters_unknown_type() {
        let d = gated().decide_entity_type("procedure");
        assert_eq!(d.effect, Effect::Filter);
    }

    #[test]
    fn allow_list_passes_listed_type() {
        assert_eq!(gated().decide_entity_type("disease").effect, Effect::Allow);
    }

    #[test]
    fn bad_json_fails_closed() {
        let err = PolicySpec::parse_or_error("{not json").unwrap_err();
        assert_eq!(err.effect, Effect::Error);
    }

    #[test]
    fn filter_and_count_hide_denied_types() {
        let spec = gated();
        let ids = spec.filter_entities([
            (1u32, "disease"),
            (2, "secret_finding"),
            (3, "procedure"),
            (4, "drug"),
        ]);
        assert_eq!(ids, vec![1, 4]);
        assert_eq!(
            spec.visible_count(["disease", "secret_finding", "procedure", "drug"]),
            2
        );
    }

    #[test]
    fn unknown_type_on_enabled_policy_is_filter_not_allow() {
        let d = decide_read(&gated(), None);
        assert_eq!(d.effect, Effect::Filter);
    }

    #[test]
    fn empty_json_object_is_disabled() {
        let spec = from_json_value(serde_json::json!({}));
        assert!(!spec.enabled);
    }

    #[test]
    fn invalid_json_value_is_unsatisfiable() {
        let spec = from_json_value(serde_json::json!("not-an-object"));
        assert!(spec.enabled);
        assert_eq!(spec.decide_entity_type("disease").effect, Effect::Filter);
    }
}

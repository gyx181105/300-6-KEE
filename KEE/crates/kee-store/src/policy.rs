//! Fine-grained read policy (OR-03 / V0.2 §4.2) — type-level PDP.
//!
//! Call **after** [`crate::access::require_kb`]. Missing / unparseable policy
//! for an enabled gate fails closed (`Deny` / `Error`), never open.
//!
//! v0 stores no DB column yet: callers pass a [`PolicySpec`] from tests or a
//! future KB setting. Empty denied/allowed lists with `enabled = false` means
//! Allow (compatible with bases that have not opted in).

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
}

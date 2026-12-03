//! Evidence Trace (OR-02 / V0.2 §4.3): request-scoped provenance chain.
//!
//! Open extraction stays ontology-free. This module only records what was
//! already resolved — document version, chunk, statement, binding, typed fact,
//! retrieval hit, and answer — linked by a single `trace_id`. Callers must
//! filter user-visible traces through policy (OR-03) before returning them.

use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

/// Node kinds from V0.2 §4.3.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum TraceNodeKind {
    SourceDocumentVersion,
    Chunk,
    Statement,
    Binding,
    TypedFact,
    Rule,
    Derivation,
    Retrieval,
    Answer,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TraceNode {
    pub id: Uuid,
    pub kind: TraceNodeKind,
    /// Optional stable handle (chunk uuid, statement uuid, …) as text.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ref_id: Option<String>,
    /// Optional entity type key for OR-03 filtering of user-visible traces.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub type_key: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct TraceLink {
    pub from: Uuid,
    pub to: Uuid,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rel: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct EvidenceTrace {
    pub trace_id: Uuid,
    pub operation: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub actor_pseudonym: Option<String>,
    pub kb_id: Uuid,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub as_of: Option<DateTime<Utc>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub valid_at: Option<DateTime<Utc>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ontology_version: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub policy_version: Option<String>,
    pub nodes: Vec<TraceNode>,
    pub links: Vec<TraceLink>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub output_refs: Vec<String>,
    pub truncated: bool,
    pub created_at: DateTime<Utc>,
}

impl EvidenceTrace {
    pub fn new(operation: impl Into<String>, kb_id: Uuid) -> Self {
        Self {
            trace_id: Uuid::now_v7(),
            operation: operation.into(),
            actor_pseudonym: None,
            kb_id,
            as_of: None,
            valid_at: None,
            ontology_version: None,
            policy_version: None,
            nodes: Vec::new(),
            links: Vec::new(),
            output_refs: Vec::new(),
            truncated: false,
            created_at: Utc::now(),
        }
    }

    pub fn add_node(&mut self, kind: TraceNodeKind, ref_id: Option<String>) -> Uuid {
        self.add_node_typed(kind, ref_id, None)
    }

    pub fn add_node_typed(
        &mut self,
        kind: TraceNodeKind,
        ref_id: Option<String>,
        type_key: Option<String>,
    ) -> Uuid {
        let id = Uuid::now_v7();
        self.nodes.push(TraceNode {
            id,
            kind,
            ref_id,
            type_key,
        });
        id
    }

    /// Drop nodes the reader may not see; drop links that touch them.
    /// Nodes without `type_key` are kept (structural retrieval/answer frames).
    pub fn filter_by_type_allowance(&mut self, allow: impl Fn(Option<&str>) -> bool) {
        let before = self.nodes.len();
        self.nodes
            .retain(|n| n.type_key.is_none() || allow(n.type_key.as_deref()));
        if self.nodes.len() < before {
            self.truncated = true;
        }
        let keep: std::collections::HashSet<Uuid> = self.nodes.iter().map(|n| n.id).collect();
        self.links
            .retain(|l| keep.contains(&l.from) && keep.contains(&l.to));
        self.output_refs
            .retain(|r| Uuid::parse_str(r).ok().is_some_and(|id| keep.contains(&id)));
    }

    pub fn link(&mut self, from: Uuid, to: Uuid, rel: impl Into<String>) {
        self.links.push(TraceLink {
            from,
            to,
            rel: Some(rel.into()),
        });
    }

    /// Ordered kinds along the primary path (first link chain from first node).
    pub fn kind_order(&self) -> Vec<TraceNodeKind> {
        self.nodes.iter().map(|n| n.kind).collect()
    }

    /// Build a retrieval→answer skeleton from chat source objects that carry
    /// `chunk_id` / `document_id`. Does not invent statements or bindings.
    pub fn from_chat_sources(kb_id: Uuid, sources: &[serde_json::Value]) -> Self {
        let mut trace = Self::new("chat", kb_id);
        let answer = trace.add_node(TraceNodeKind::Answer, None);
        let retrieval = trace.add_node(TraceNodeKind::Retrieval, None);
        trace.link(retrieval, answer, "supports");
        for source in sources {
            let doc_ref = source
                .get("document_id")
                .and_then(|v| v.as_str())
                .map(str::to_owned);
            let chunk_ref = source
                .get("chunk_id")
                .and_then(|v| v.as_str())
                .map(str::to_owned);
            let doc = trace.add_node(TraceNodeKind::SourceDocumentVersion, doc_ref);
            let chunk = trace.add_node(TraceNodeKind::Chunk, chunk_ref);
            trace.link(doc, chunk, "contains");
            trace.link(chunk, retrieval, "retrieved");
        }
        trace.output_refs.push(answer.to_string());
        trace
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn chunk_to_answer_chain_serialises_and_lists_order() {
        let kb = Uuid::nil();
        let mut trace = EvidenceTrace::new("test", kb);
        let doc = trace.add_node(
            TraceNodeKind::SourceDocumentVersion,
            Some("doc-v1".into()),
        );
        let chunk = trace.add_node(TraceNodeKind::Chunk, Some("chunk-1".into()));
        let statement = trace.add_node(TraceNodeKind::Statement, Some("stmt-1".into()));
        let binding = trace.add_node(TraceNodeKind::Binding, Some("bind-1".into()));
        let fact = trace.add_node(TraceNodeKind::TypedFact, Some("fact-1".into()));
        let retrieval = trace.add_node(TraceNodeKind::Retrieval, None);
        let answer = trace.add_node(TraceNodeKind::Answer, None);
        for (a, b, rel) in [
            (doc, chunk, "contains"),
            (chunk, statement, "evidences"),
            (statement, binding, "aligned"),
            (binding, fact, "materialised"),
            (fact, retrieval, "hit"),
            (retrieval, answer, "supports"),
        ] {
            trace.link(a, b, rel);
        }

        assert_eq!(
            trace.kind_order(),
            vec![
                TraceNodeKind::SourceDocumentVersion,
                TraceNodeKind::Chunk,
                TraceNodeKind::Statement,
                TraceNodeKind::Binding,
                TraceNodeKind::TypedFact,
                TraceNodeKind::Retrieval,
                TraceNodeKind::Answer,
            ]
        );

        let json = serde_json::to_value(&trace).expect("serialize");
        assert_eq!(json["trace_id"], json!(trace.trace_id));
        assert_eq!(json["nodes"].as_array().unwrap().len(), 7);
        assert_eq!(json["links"].as_array().unwrap().len(), 6);
        let round: EvidenceTrace = serde_json::from_value(json).expect("deserialize");
        assert_eq!(round.trace_id, trace.trace_id);
        assert_eq!(round.kind_order(), trace.kind_order());
    }

    #[test]
    fn filter_drops_typed_nodes_and_their_links() {
        let mut trace = EvidenceTrace::new("test", Uuid::nil());
        let keep = trace.add_node_typed(
            TraceNodeKind::Chunk,
            Some("c1".into()),
            Some("disease".into()),
        );
        let drop = trace.add_node_typed(
            TraceNodeKind::Chunk,
            Some("c2".into()),
            Some("secret_finding".into()),
        );
        let answer = trace.add_node(TraceNodeKind::Answer, None);
        trace.link(keep, answer, "supports");
        trace.link(drop, answer, "supports");
        trace.filter_by_type_allowance(|key| key == Some("disease"));
        assert_eq!(trace.nodes.len(), 2);
        assert!(trace.nodes.iter().all(|n| n.id != drop));
        assert_eq!(trace.links.len(), 1);
        assert!(trace.truncated);
    }

    #[test]
    fn from_chat_sources_links_chunks_into_retrieval_and_answer() {
        let kb = Uuid::now_v7();
        let sources = vec![
            json!({"n": 1, "document_id": "d1", "chunk_id": "c1"}),
            json!({"n": 2, "document_id": "d1", "chunk_id": "c2"}),
        ];
        let trace = EvidenceTrace::from_chat_sources(kb, &sources);
        assert_eq!(trace.operation, "chat");
        assert_eq!(trace.kb_id, kb);
        assert!(trace
            .kind_order()
            .contains(&TraceNodeKind::SourceDocumentVersion));
        assert!(trace.kind_order().contains(&TraceNodeKind::Chunk));
        assert!(trace.kind_order().contains(&TraceNodeKind::Retrieval));
        assert!(trace.kind_order().contains(&TraceNodeKind::Answer));
        assert!(trace.links.len() >= 4);
        assert!(!trace.output_refs.is_empty());
    }
}

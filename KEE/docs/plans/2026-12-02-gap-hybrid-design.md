# Gap Hybrid Delivery Design

> Status: Accepted 2026-12-02  
> Sources: `需求文档/多模态知识工程平台.docx` §2.3, `需求文档/2-需求整理与缺口对照.md`  
> Approach: **V0.2 kernel continuity + thin demo vertical slice** (user-approved)

## Intent

Ship a **hybrid** delivery: tender-facing coverage of all nine modules, while engineering commits only to kernel work that fits KEE’s open-graph → alignment → typed ledger contract, plus one demonstrable end-to-end path.

## Delivery tags (every requirement row)

| Tag | Meaning |
|-----|---------|
| **底座** | Change generic `KEE/` runtime |
| **场景包** | Installable medical vocabulary / metadata; no clinical hardcoding in crates |
| **对接** | External platforms / licensed corpora connectors |
| **缓做** | Explicitly out of near-term commitment |

## Near-term shape

### M1 — Observability + alignment hardness + demo skeleton

1. Pipeline **process printing** (temp requirement).
2. Finish / harden **OR-01** wiring already started (`kee_reason::alignment_validation`, `alignment_gate`, `alignment_validation_v2` flag) with E2E oracles.
3. **Medical scenario pack v0**: classes/relations + competency questions + evidence-grade / authority metadata conventions only.
4. **Thin demo**: one guideline-like PDF → parse/chunk → open extract → align/review → search/chat with citations. Local LLM OK.

### M2 — Trace + policy hook + demo close

1. **OR-02** `trace_id` spanning doc → chunk → statement → binding → fact → retrieval → answer.
2. **OR-03** minimal PDP after KB RBAC (type-level allow/filter/deny + side-channel tests).
3. Same demo shows openable evidence, queryable trace, unauthorized types filtered.

## Demo boundaries

**In:** one sample doc E2E; pack v0; existing Review queues; RAG with sources.  
**Out:** full ICD/SNOMED distribution; DICOM; three-tier medical affairs roles; dataset-platform OpenAPI productization; instruction-dataset factory.

## Documents

| Path | Role |
|------|------|
| `需求文档/3-开发计划-混合口径.md` | A — module matrix + milestone narrative |
| `docs/plans/2026-12-02-kee-gap-near-term.md` | B — executable near-term tasks |
| `docs/plans/KEE-V0.2-ONTOLOGY-RUNTIME.md` | Normative OR-* contracts (unchanged) |

## Non-goals (unchanged from V0.2)

No microservice rewrite; no ontology-in-extract-prompt; no autonomous clinical decisions; no silent fail-open on policy errors.

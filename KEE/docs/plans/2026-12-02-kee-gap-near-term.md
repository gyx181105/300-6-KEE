# KEE Gap Near-Term (M1–M2) Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make extraction pipeline stages observable, harden OR-01 alignment validation end-to-end, ship a medical scenario pack v0, and prove one thin demo path; then add OR-02 Trace and a minimal OR-03 PDP on the same path.

**Architecture:** Keep open extraction ontology-free ([0044](../decisions/0044-the-ontology-is-a-view-over-what-documents-say.md)). Validation stays on the alignment/materialise boundary (`kee_reason::alignment_validation` + `kee_store::alignment_gate`). Medical content installs only via scenario packs ([0073](../decisions/0073-a-scenario-pack-is-a-vocabulary-with-its-questions.md)). Demo uses existing Library / Review / Chat UI and local OpenAI-compatible LLM.

**Tech Stack:** Rust crates (`kee-server`, `kee-store`, `kee-reason`, `kee-extract`), PostgreSQL, existing web SPA, scenario JSON under `crates/kee-server/packs/scenarios/`.

**Normative contracts:** [KEE-V0.2-ONTOLOGY-RUNTIME.md](./KEE-V0.2-ONTOLOGY-RUNTIME.md) §§4.1–4.3; [0076](../decisions/0076-alignment-validation-names-why-a-candidate-may-not-type.md).  
**Product overview:** [需求文档/3-开发计划-混合口径.md](../../../需求文档/3-开发计划-混合口径.md).

---

## Milestone M1

### Task 1: Pipeline stage process printing

**Files:**
- Modify: `crates/kee-server/src/pipeline.rs`
- Modify: any extraction entry that `pipeline` queues (follow `process_document` → extract job in `main.rs`)
- Test: `crates/kee-server/src/` existing pipeline/extract tests, or add `pipeline_progress_tests.rs` if none fit

**Context:** Temp req `需求文档/1-临时需求.md` — operators need to see which stage a document is in (parse / chunk / index / embed / extract / align) without digging SQL.

**Step 1: Write the failing test**

Assert that when `process_document` runs successfully through parse+chunk (use existing test harness / fixture doc), structured logs or a progress API field include stage names in order. Prefer `tracing` events with stable `stage=` fields if no progress API exists yet — test via a tracing subscriber capture **or** document status transitions already emitted (`set_status_if_current`).

Minimal oracle if using statuses only:

```rust
// Pseudocode — adapt to existing test helpers in kee-server
assert!(statuses.contains(&"parsing"));
// after chunk write:
assert!(statuses.contains(&"chunking") || statuses.iter().any(|s| s.starts_with("index") || s == "embedding" || s == "ready"));
```

If statuses already cover stages, the test should assert **log lines** with `stage="parse"|"chunk"|"index"|"embed"|"extract_queued"` so ops can `RUST_LOG` filter.

**Step 2: Run test to verify it fails**

```bash
cd KEE && cargo test -p kee-server pipeline_progress -- --nocapture
```

Expected: FAIL (missing events or test module).

**Step 3: Implement minimal printing**

In `pipeline.rs` `run`, at each major boundary emit:

```rust
tracing::info!(
    document = %document_id,
    kb = %doc.kb_id,
    stage = "parse", // chunk | index | embed | ready | extract_queued
    "pipeline stage"
);
```

Do not change stage semantics; only add observability. Keep messages English to match codebase logging style unless local convention is Chinese comments + English events.

**Step 4: Run test to verify it passes**

```bash
cd KEE && cargo test -p kee-server pipeline_progress -- --nocapture
```

Expected: PASS

**Step 5: Commit** (only when user asks to commit)

```bash
git add crates/kee-server/src/pipeline.rs crates/kee-server/src/*pipeline*test*
git commit -m "feat: emit stable pipeline stage events for ops visibility"
```

---

### Task 2: OR-01 — audit gate wiring gaps

**Files:**
- Read: `crates/kee-reason/src/alignment_validation.rs`
- Read: `crates/kee-store/src/alignment_gate.rs`
- Read: `crates/kee-store/src/materialize.rs` (blocks typing when v2 on)
- Read: `crates/kee-store/src/phrase_bindings.rs` (reason_codes persistence)
- Modify only where W0 audit still says **missing**: stable API exposure / E2E path
- Reference: `docs/plans/KEE-V0.2-W0-BASELINE-AUDIT.md` §2.1

**Step 1: Reproduce W0 gaps as tests**

Add or extend tests so that with `alignment_validation_v2 = true`:

1. Domain mismatch → decision `rejected`, reason `DOMAIN_MISMATCH`, **no** typed materialisation, open statement retained.
2. Unknown object type → `needs_review` + `UNKNOWN_ENDPOINT_TYPE`, not hard reject.
3. `accepted` → may materialise.

Use pure unit tests in `kee-reason` where possible; store integration for materialize block.

**Step 2: Run tests**

```bash
cd KEE && cargo test -p kee-reason alignment_validation
cd KEE && cargo test -p kee-store alignment_gate
cd KEE && cargo test -p kee-store materialize
```

**Step 3: Fill only failing gaps**

Do not rewrite open extraction. Prefer calling `alignment_gate` from materialize / binding writers already present. If Review UI does not show `reason_codes`, add read-path field only (no new product workflow).

**Step 4: Re-run tests — all PASS**

**Step 5: Commit when asked**

```bash
git commit -m "feat: close OR-01 reason_code and materialize gate gaps"
```

---

### Task 3: Medical scenario pack v0

**Files:**
- Create: `crates/kee-server/packs/scenarios/clinical-knowledge-v0.json`
- Modify: `crates/kee-server/src/scenario_packs.rs` (auto-loads JSON from packs; verify registration)
- Modify: `crates/kee-server/packs/README.md` (one paragraph)
- Test: `cargo test -p kee-server scenario_packs`

**Step 1: Write failing pack validation**

Pack must include:

- `id`: `clinical-knowledge-v0`
- Small class set (examples): `Disease`, `Finding`, `Procedure`, `Drug`, `Observation` — **generic clinical vocabulary**, not HCC-hardcoded pathways
- Relations: e.g. `presentsWith`, `treatedWith`, `indicatedBy` (names in pack language conventions — follow existing scenario JSON shape in `enterprise-profile.json`)
- ≥2 competency questions (`accepted`, pack install path)
- Optional metadata keys documented in pack README comment: `evidence_grade`, `authority_level` as **conventions for future facts**, not new DB columns in v0 unless already supported

Copy structure from:

```text
crates/kee-server/packs/scenarios/enterprise-profile.json
```

**Step 2: Run**

```bash
cd KEE && cargo test -p kee-server scenario_packs
```

Expected: FAIL until JSON valid and listed.

**Step 3: Add JSON + ensure `PACKS` loads it**

**Step 4: Re-run tests — PASS**

**Step 5: Manual smoke**

```bash
# server up; create KB with scenario_packs: ["clinical-knowledge-v0"]
# GET /api/v1/scenario-packs should list it
```

**Step 6: Commit when asked**

```bash
git commit -m "feat: add clinical-knowledge-v0 scenario pack skeleton"
```

---

### Task 4: Demo vertical slice checklist (manual + script notes)

**Files:**
- Create: `docs/plans/2026-12-02-demo-vertical-slice.md` (runbook only; no production code required)
- Sample PDF: keep **out of git** or use a tiny public-domain fixture under `crates/kee-server/tests/fixtures/` if license-clear

**Runbook steps:**

1. Start DB + server + web (`项目文档/0-快速启动.md`).
2. Configure chat model → local `llama-server` (`http://127.0.0.1:8080/v1`, model id from `/v1/models`).
3. Create KB with `clinical-knowledge-v0` + `alignment_validation_v2=true`.
4. Upload guideline-like PDF.
5. Wait pipeline stages (watch new `stage=` logs).
6. Confirm open statements in UI/API.
7. Run / wait alignment; resolve one Review item if needed.
8. Search + Chat: answer cites chunk; open evidence.

**Pass/fail:** record in the runbook checkbox list. Failures file issues; do not expand scope to ICD loaders.

**Commit when asked:** runbook only.

---

## Milestone M2

### Task 5: OR-02 Trace schema + request threading

**Files (suggested):**
- Create: `crates/kee-core/src/trace.rs` (or `kee-store`) — `Trace` / `TraceNode` types matching V0.2 §4.3
- Modify: extraction / alignment / retrieval / chat paths to attach `trace_id`
- Modify: `crates/kee-server/src/retrieval.rs`, chat API modules
- Test: unit + one API test that chat response includes `trace_id` and nodes resolve

**Step 1: Failing test** — building a tiny in-memory trace with nodes `chunk → statement → binding → typed_fact → retrieval → answer` serialises and lists link order.

**Step 2: Implement types + ID generation (UUID).**

**Step 3: Thread `trace_id` through one read path (retrieval or chat) first; expand.

**Step 4: Policy note** — user-visible trace must be filterable later by OR-03; until OR-03, do not put unauthorized entity names into trace payloads in tests that assume open KB.

**Step 5: Commit when asked**

```bash
git commit -m "feat: add evidence trace_id schema and chat/retrieval threading"
```

---

### Task 6: OR-03 minimal PDP (type-level)

**Files:**
- Modify: `crates/kee-store/src/access.rs` (call PDP after `require_kb`)
- Create: `crates/kee-store/src/policy.rs` — `Allow | Filter | Deny`
- Modify: graph / search / MCP read entries to apply Filter
- Test: negative tests — Viewer without type grant cannot see denied class via search count or graph neighbor

**Step 1: Failing security tests** (CI-able).

**Step 2: Minimal policy table or KB settings JSON for denied/allowed entity types — YAGNI: start with in-memory/test fixtures + one DB column only if required.

**Step 3: Fail closed on policy parse errors.

**Step 4: Re-run access + new policy tests.**

**Step 5: Commit when asked**

```bash
git commit -m "feat: add type-level PDP after KB RBAC with side-channel tests"
```

---

### Task 7: Demo close on Trace + policy

Update `docs/plans/2026-12-02-demo-vertical-slice.md`:

- Same PDF path shows `trace_id` on chat/search.
- Configure a denied type; confirm absence from results and traces.

---

## Out of scope (do not implement in this plan)

- JDBC / PubMed / CNKI connectors  
- DICOM / video ASR productization  
- Three-tier medical affairs roles  
- Dataset production / scheduler platform APIs  
- Full SPARQL, Context Package OR-05, Guided Graph OR-06 (remain V0.2 P1)

---

## Execution handoff

Plan saved to `KEE/docs/plans/2026-12-02-kee-gap-near-term.md`.

**1. Subagent-Driven (this session)** — fresh subagent per task, review between tasks  

**2. Parallel Session (separate)** — new session with executing-plans  

Which approach?

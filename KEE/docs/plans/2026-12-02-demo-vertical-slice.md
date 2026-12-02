# Demo vertical slice runbook (thin)

> Companion to [2026-12-02-kee-gap-near-term.md](./2026-12-02-kee-gap-near-term.md) Task 4 / Task 7.  
> Status: checklist skeleton — fill results while executing M1/M2.

## Preconditions

- [ ] Postgres up (`docker compose up -d db` in `KEE/`)
- [ ] Server on `:1516`, web on `:5173`
- [ ] Local `llama-server` (or other OpenAI-compatible) on `http://127.0.0.1:8080/v1`
- [ ] Chat model saved under Administration → Models
- [ ] Sample guideline-like PDF ready (license-clear; prefer not committing large binaries)

## M1 checklist

| # | Step | Pass? | Notes |
|---|------|-------|-------|
| 1 | Create KB with `clinical-knowledge-v0` | | |
| 2 | Enable `alignment_validation_v2` | | |
| 3 | Upload sample PDF | | |
| 4 | Pipeline stage logs visible (`stage=…`) | | |
| 5 | Open statements present with evidence | | |
| 6 | Alignment binds or Review item exists | | |
| 7 | Hard constraint does not materialise typed fact | | |
| 8 | Search or Chat cites source chunk | | |

## M2 checklist

| # | Step | Pass? | Notes |
|---|------|-------|-------|
| 1 | Chat/search returns `trace_id` | | |
| 2 | Trace nodes resolve doc→…→answer | | |
| 3 | Denied type absent from results | | |
| 4 | Denied type absent from user-visible trace | | |

## Explicit non-goals

ICD full load, DICOM, three-tier medical review UI, dataset-platform integration.

# Demo vertical slice runbook (thin)

> Companion to [2026-12-02-kee-gap-near-term.md](./2026-12-02-kee-gap-near-term.md) Task 4 / Task 7.  
> Status: M1 runbook ready; fill Pass?/Notes while executing. M2 rows wait on OR-02/OR-03.

## Preconditions

| # | Check | How |
|---|--------|-----|
| 1 | Postgres | `cd KEE && docker compose up -d db` |
| 2 | Backend `:1516` | `cargo run -p kee-server`（见 `项目文档/0-快速启动.md`） |
| 3 | Frontend `:5173` | `cd KEE/web && pnpm dev --port 5173` |
| 4 | Local LLM | `llama-server … --host 127.0.0.1 --port 8080`；`curl -s http://127.0.0.1:8080/v1/models` 取 `id` |
| 5 | Chat model | Admin → Models：Base URL `http://127.0.0.1:8080/v1`，Model 填上一步 `id`，Test → Save |
| 6 | Sample doc | 一份可公开/脱敏的指南类 PDF 或 `.md`（**勿提交大二进制进 git**） |
| 7 | Login | `admin@admin.com` / 见快速启动文档 |

可选日志过滤（Task 1）：

```bash
# 服务进程侧
RUST_LOG=info
# 关注字段：stage=parse|chunk|index|embed|ready|extract_queued  message="pipeline stage"
```

确认场景包已内嵌：

```bash
curl -s -H "Authorization: Bearer <token>" http://127.0.0.1:1516/api/v1/scenario-packs | jq .
# 应含 clinical-knowledge-v0
```

## M1 checklist

| # | Step | Pass? | Notes |
|---|------|-------|-------|
| 1 | 建库勾选 `clinical-knowledge-v0` | | 或 CreateKb `scenario_packs: ["clinical-knowledge-v0"]` |
| 2 | 打开 `alignment_validation_v2` | | KB 设置 / API 字段 |
| 3 | 上传样例文档 | | Library 上传即可 |
| 4 | 日志出现 `stage=` 序列 | | 至少 parse→chunk→index→ready |
| 5 | 开放 statement 带证据 | | 图/审核/API 可见 open 层 |
| 6 | 对齐绑定或进 Review | | 3B 本地模型可人工裁决 |
| 7 | 硬约束不物化 typed | | v2 开着时 DOMAIN_MISMATCH 等不进 typed |
| 8 | Search 或 Chat 引用 chunk | | 答案可点开来源 |

**M1 判定：** 1–8 全过即竖切骨架成立。失败只记 issue，不扩到 ICD/DICOM。

## M2 checklist（OR-02 / OR-03 落地后填）

| # | Step | Pass? | Notes |
|---|------|-------|-------|
| 1 | Chat SSE 出现 `trace` 帧，`done` 含 `trace_id` | | OR-02：`kee_core::trace` + chat `save` |
| 2 | Trace 含 chunk / retrieval / answer 节点 | | 完整 statement→binding 链随对齐贯通后加厚 |
| 3 | 图邻域 / 实体搜索不返回拒绝类型 | | KB `read_policy` 或 `KEE_READ_POLICY_JSON` |
| 4 | 用户可见 Trace 过滤带 `type_key` 的节点 | | Chat 构建 Trace 后按策略裁剪 |

## Explicit non-goals

ICD 全量、DICOM、三级医务审核 UI、数据集平台联调、指令数据集工厂。

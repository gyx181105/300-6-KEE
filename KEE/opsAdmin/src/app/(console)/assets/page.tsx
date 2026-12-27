"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CopyId } from "@/components/CopyId";
import { ExportButton } from "@/components/ExportButton";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { Pager } from "@/components/Pager";
import { useOps } from "@/components/useOps";
import { formatBytes, formatCount } from "@/lib/format";
import { chunkCheck, formatSourceTokens } from "@/lib/metrics";

function AssetsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const [vectorPage, setVectorPage] = useState(1);
  const vectorPageSize = 25;
  const { data, error, loading, reload } = useOps<{
    items: Array<Record<string, string | boolean | null>>;
    vectors: Array<Record<string, string | number>>;
    note: string;
    total: string;
  }>("/api/ops/v1/assets");
  if (loading) return <LoadState variant="table" />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  const kind = params.get("kind");
  const scope = [kind === "knowledge" ? "知识库" : kind === "memory" ? "记忆库" : "全部库类型", params.get("orgId") ? `用户 ${params.get("orgId")}` : null, params.get("kbId") ? `知识库 ${params.get("kbId")}` : null]
    .filter(Boolean)
    .join(" · ");
  const dimTotals = new Map<string, number>();
  for (const row of data.vectors) {
    const key = String(row.dims);
    dimTotals.set(key, (dimTotals.get(key) ?? 0) + Number(row.vectors || 0));
  }
  const dimMax = Math.max(1, ...dimTotals.values());
  return (
    <div>
      <PageHeader
        title="知识资产"
        subtitle="当前资产快照。向量分布为全平台口径。"
        actions={<ExportButton report="assets" params={params} label="导出资产明细" />}
      />
      <div className="ops-row" style={{ marginBottom: 16 }}>
        <select
          value={params.get("kind") ?? ""}
          className="ops-select"
          aria-label="库类型"
          onChange={(event) => {
            const next = new URLSearchParams(params.toString());
            if (event.target.value) next.set("kind", event.target.value);
            else next.delete("kind");
            next.set("page", "1");
            router.push(`/assets?${next.toString()}`);
          }}
        >
          <option value="">全部库类型</option>
          <option value="knowledge">知识库</option>
          <option value="memory">记忆库</option>
        </select>
      </div>
      <article className="ops-panel" style={{ marginBottom: 17 }}>
        <div className="ops-pair">
          <h2 className="ops-h2">库资产</h2>
          <span className="ops-muted">{scope}</span>
        </div>
        {data.items.length === 0 ? <LoadState empty /> : null}
        <div className="ops-table-wrap" style={{ marginTop: 12 }}>
          <table className="ops-table">
            <thead>
              <tr>
                <th>身份</th>
                <th>文档</th>
                <th>切片</th>
                <th>向量</th>
                <th>核对状态</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((row) => {
                const tokens = formatSourceTokens({
                  measured: String(row.measuredTokens ?? "0"),
                  unmeasured: String(row.unmeasuredDocs ?? "0"),
                  readyDocs: String(row.readyDocs ?? "0"),
                });
                const check = chunkCheck(
                  row.libraryChunks == null ? null : String(row.libraryChunks),
                  row.activeChunks == null ? null : String(row.activeChunks),
                  Boolean(row.chunkMismatch),
                );
                const kbHref =
                  row.orgId && row.kbId
                    ? `/tenants/${row.orgId}/kbs/${row.kbId}?${new URLSearchParams({ ...Object.fromEntries(params.entries()), fromPage: "assets" }).toString()}`
                    : null;
                return (
                  <tr key={String(row.kbId)}>
                    <td>
                      {kbHref ? (
                        <div>
                          <Link href={kbHref}>{String(row.kbId).slice(0, 8)}</Link>
                          <div className="ops-muted">{String(row.kind) === "memory" ? "记忆库" : "知识库"}</div>
                          <div className="ops-muted">
                            用户 <CopyId id={String(row.orgId)} />
                          </div>
                          <div className="ops-muted">
                            库 <CopyId id={String(row.kbId)} hideValue />
                          </div>
                        </div>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      就绪 {formatCount(String(row.readyDocs))}
                      <div className="ops-muted">原文 Tokens {tokens.display ? (tokens.display.startsWith("≥") ? tokens.display : formatCount(tokens.display)) : "未知"}</div>
                      <div className="ops-muted">
                        未就绪 {formatCount(String(row.unreadyDocs))} · 未计量 {formatCount(String(row.unmeasuredDocs))}
                      </div>
                    </td>
                    <td>
                      文库 {formatCount(String(row.libraryChunks))}
                      <div className="ops-muted">活跃 {row.activeChunks == null ? "—" : formatCount(String(row.activeChunks))}</div>
                      {check === "切片差异" ? (
                        <div className="ops-muted">
                          差值 {formatCount(String(Math.abs(Number(row.libraryChunks) - Number(row.activeChunks))))}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      原始 {row.originalVectors == null ? "—" : formatCount(String(row.originalVectors))}
                      <div className="ops-muted">
                        增强 {row.contextVectors == null ? "—" : formatCount(String(row.contextVectors))} · 覆盖{" "}
                        {row.coveredChunks == null ? "—" : formatCount(String(row.coveredChunks))}
                      </div>
                    </td>
                    <td>{check}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager total={data.total} />
      </article>
      <article className="ops-panel">
        <h2 className="ops-h2">全平台向量维度分布</h2>
        <p className="ops-muted">不随上方筛选变化。载荷为估算，不是计费空间。</p>
        {data.vectors.length === 0 ? <LoadState empty emptyHint="暂无向量分布。" /> : null}
        <div style={{ marginTop: 12 }}>
          {[...dimTotals.entries()]
            .sort((left, right) => Number(left[0]) - Number(right[0]))
            .map(([dims, count]) => (
              <div key={dims} className="ops-pair" style={{ marginBottom: 8 }}>
                <span>{dims} 维</span>
                <div className="ops-rank" style={{ flex: 1 }}>
                  <span style={{ width: `${(count / dimMax) * 100}%` }} />
                </div>
                <span className="num">{formatCount(String(count))}</span>
              </div>
            ))}
        </div>
        <div className="ops-table-wrap" style={{ marginTop: 12 }}>
          <table className="ops-table">
            <thead>
              <tr>
                {["库", "类型", "维度", "条数", "估算载荷"].map((head) => (
                  <th key={head}>{head}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.vectors.slice((vectorPage - 1) * vectorPageSize, vectorPage * vectorPageSize).map((row) => (
                <tr key={`${row.kbId}-${row.vectorKind}-${row.dims}`}>
                  <td>
                    <CopyId id={String(row.kbId)} />
                  </td>
                  <td>{String(row.vectorKind)}</td>
                  <td className="num">{String(row.dims)}</td>
                  <td className="num">{formatCount(String(row.vectors))}</td>
                  <td className="num">{formatBytes(String(row.payloadBytes ?? ""))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data.vectors.length > 0 ? (
          <div className="ops-pair ops-muted" style={{ marginTop: 12 }}>
            <span>
              共 {data.vectors.length} 条分布，不随上方库表翻页
            </span>
            <div className="ops-row">
              <button className="ops-outline" type="button" disabled={vectorPage <= 1} onClick={() => setVectorPage((page) => page - 1)}>
                上一页
              </button>
              <span>
                {vectorPage} / {Math.max(1, Math.ceil(data.vectors.length / vectorPageSize))}
              </span>
              <button
                className="ops-outline"
                type="button"
                disabled={vectorPage >= Math.ceil(data.vectors.length / vectorPageSize)}
                onClick={() => setVectorPage((page) => page + 1)}
              >
                下一页
              </button>
            </div>
          </div>
        ) : null}
      </article>
    </div>
  );
}

export default function AssetsPage() {
  return (
    <Suspense fallback={<LoadState />}>
      <AssetsInner />
    </Suspense>
  );
}

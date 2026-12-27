"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CopyId } from "@/components/CopyId";
import { ExportButton } from "@/components/ExportButton";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { Pager } from "@/components/Pager";
import { useOps } from "@/components/useOps";
import { formatCount } from "@/lib/format";
import { formatSourceTokens } from "@/lib/metrics";

function AssetsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { data, error, loading, reload } = useOps<{
    items: Array<Record<string, string | boolean | null>>;
    vectors: Array<Record<string, string | number>>;
    note: string;
    total: string;
  }>("/api/ops/v1/assets");
  if (loading) return <LoadState />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  return (
    <div>
      <PageHeader title="知识资产" subtitle={data.note} actions={<ExportButton report="assets" params={params} label="导出资产" />} />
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
        <h2 className="ops-h2">库资产</h2>
        {data.items.length === 0 ? <LoadState empty /> : null}
        <div className="ops-table-wrap" style={{ marginTop: 12 }}>
          <table className="ops-table">
            <thead>
              <tr>
                <th>身份</th>
                <th>文档</th>
                <th>切片</th>
                <th>向量</th>
                <th>对账</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((row) => {
                const tokens = formatSourceTokens({
                  measured: String(row.measuredTokens ?? "0"),
                  unmeasured: String(row.unmeasuredDocs ?? "0"),
                  readyDocs: String(row.readyDocs ?? "0"),
                });
                return (
                  <tr key={String(row.kbId)}>
                    <td>
                      {row.orgId && row.kbId ? (
                        <div className="ops-row">
                          <Link href={`/tenants/${row.orgId}/kbs/${row.kbId}?${params.toString()}`}>
                            {String(row.orgId).slice(0, 8)} / {String(row.kbId).slice(0, 8)}
                          </Link>
                          <CopyId id={String(row.orgId)} />
                          <CopyId id={String(row.kbId)} />
                        </div>
                      ) : (
                        "—"
                      )}
                      <div className="ops-muted">{String(row.kind)}</div>
                    </td>
                    <td>
                      就绪 {formatCount(String(row.readyDocs))} · 未就绪 {formatCount(String(row.unreadyDocs))}
                      <div className="ops-muted">
                        未计量 {formatCount(String(row.unmeasuredDocs))} · Tokens {tokens.display ?? "未知"}
                      </div>
                    </td>
                    <td>
                      文库 {formatCount(String(row.libraryChunks))}
                      <div className="ops-muted">活跃 {row.activeChunks == null ? "—" : formatCount(String(row.activeChunks))}</div>
                    </td>
                    <td>
                      原始 {row.originalVectors == null ? "—" : formatCount(String(row.originalVectors))}
                      <div className="ops-muted">
                        增强 {row.contextVectors == null ? "—" : formatCount(String(row.contextVectors))} · 覆盖{" "}
                        {row.coveredChunks == null ? "—" : formatCount(String(row.coveredChunks))}
                      </div>
                    </td>
                    <td>{row.chunkMismatch ? "切片差异" : "一致"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <Pager total={data.total} />
      </article>
      <article className="ops-panel">
        <h2 className="ops-h2">向量维度分布</h2>
        <p className="ops-muted">载荷为估算，与计费存储分开。</p>
        {data.vectors.length === 0 ? <LoadState empty emptyHint="暂无向量分布。" /> : null}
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
              {data.vectors.map((row) => (
                <tr key={`${row.kbId}-${row.vectorKind}-${row.dims}`}>
                  <td>
                    <CopyId id={String(row.kbId)} />
                  </td>
                  <td>{String(row.vectorKind)}</td>
                  <td className="num">{String(row.dims)}</td>
                  <td className="num">{formatCount(String(row.vectors))}</td>
                  <td className="num">{String(row.payloadBytes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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

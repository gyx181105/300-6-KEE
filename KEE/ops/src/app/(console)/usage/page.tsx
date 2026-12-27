"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CopyId } from "@/components/CopyId";
import { ExportButton } from "@/components/ExportButton";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { useOps } from "@/components/useOps";
import { dash, formatCount, formatRatio } from "@/lib/format";

function UsageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const channel = params.get("channel") ?? "api";
  const { data, error, loading, reload } = useOps<Record<string, unknown>>("/api/ops/v1/usage");
  if (loading) return <LoadState />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  const routes = (data.routes as Array<Record<string, string>> | undefined) ?? [];
  const ranks = (data.ranks as Array<Record<string, string>> | undefined) ?? [];
  const labels = (data.labels as Array<Record<string, string>> | undefined) ?? [];
  const searchRoute = data.searchRoute as { samples?: string; p50?: string | null; p95?: string | null } | undefined;
  const samples = String(data.samples ?? "0");

  function switchChannel(item: string) {
    const next = new URLSearchParams();
    for (const key of ["from", "to", "granularity", "orgId"]) {
      const value = params.get(key);
      if (value) next.set(key, value);
    }
    next.set("channel", item);
    router.push(`/usage?${next.toString()}`);
  }

  return (
    <div>
      <PageHeader title="使用分析" actions={<ExportButton report="usage" params={params} label="导出用量" />} />
      <div className="ops-seg" style={{ marginBottom: 16, width: "fit-content" }}>
        {[
          ["api", "API"],
          ["search", "检索"],
          ["model", "模型"],
        ].map(([id, label]) => (
          <button key={id} type="button" aria-pressed={channel === id} onClick={() => switchChannel(id)}>
            {label}
          </button>
        ))}
      </div>
      {channel === "api" ? (
        <>
          <div className="ops-cards">
            <div className="ops-card">
              <div className="label">请求数</div>
              <div className="value">{formatCount(String(data.calls ?? "0"))}</div>
            </div>
            <div className="ops-card">
              <div className="label">失败数</div>
              <div className="value">{formatCount(String(data.failed ?? "0"))}</div>
            </div>
            <div className="ops-card">
              <div className="label">错误率</div>
              <div className="value">{formatRatio(data.errorRate as number | null)}</div>
            </div>
            <div className="ops-card">
              <div className="label">P50 / P95</div>
              <div className="value" style={{ fontSize: 22 }}>
                {samples === "0" ? "—" : `${dash(data.p50 as string)} / ${dash(data.p95 as string)}`} ms
              </div>
              <div className="ops-muted">样本 {formatCount(samples)}</div>
            </div>
          </div>
          <p className="ops-muted" style={{ margin: "12px 0" }}>
            搜索路由 P50 {String(searchRoute?.samples ?? "0") === "0" ? "—" : dash(searchRoute?.p50)} ms · P95{" "}
            {String(searchRoute?.samples ?? "0") === "0" ? "—" : dash(searchRoute?.p95)} ms · 样本 {formatCount(searchRoute?.samples ?? "0")}
          </p>
          <article className="ops-panel">
            <h2 className="ops-h2">路由明细</h2>
            <table className="ops-table">
              <thead>
                <tr>
                  <th>路由</th>
                  <th className="num">请求</th>
                  <th className="num">失败</th>
                </tr>
              </thead>
              <tbody>
                {routes.map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    <td className="num">{formatCount(row.calls)}</td>
                    <td className="num">{formatCount(row.failed)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
        </>
      ) : null}
      {channel === "search" ? (
        <>
          <div className="ops-cards" style={{ gridTemplateColumns: "repeat(2, minmax(0,1fr))" }}>
            <div className="ops-card">
              <div className="label">准入检索次数</div>
              <div className="value">{formatCount(String(data.searches ?? "0"))}</div>
            </div>
            <div className="ops-card">
              <div className="label">搜索路由延迟</div>
              <div className="ops-muted" style={{ marginTop: 8 }}>
                本通道无时间序列，不绘制伪趋势。
              </div>
            </div>
          </div>
          <p className="ops-muted" style={{ margin: "12px 0" }}>
            {String(data.note ?? "")}
          </p>
          <article className="ops-panel">
            <h2 className="ops-h2">准入排名</h2>
            <table className="ops-table">
              <thead>
                <tr>
                  <th>租户</th>
                  <th>知识库</th>
                  <th className="num">准入次数</th>
                </tr>
              </thead>
              <tbody>
                {ranks.map((row) => (
                  <tr key={`${row.orgId}-${row.kbId}`}>
                    <td>
                      <Link href={`/tenants/${row.orgId}?${params.toString()}`}>{row.orgId.slice(0, 8)}</Link>
                      <CopyId id={row.orgId} />
                    </td>
                    <td>
                      {row.kbId.length === 36 ? (
                        <Link href={`/tenants/${row.orgId}/kbs/${row.kbId}?${params.toString()}`}>{row.kbId}</Link>
                      ) : (
                        row.kbId
                      )}
                    </td>
                    <td className="num">{formatCount(row.searches)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
        </>
      ) : null}
      {channel === "model" ? (
        <>
          <div className="ops-cards">
            <div className="ops-card">
              <div className="label">调用记录</div>
              <div className="value">{formatCount(String(data.modelCalls ?? "0"))}</div>
              {data.incomplete ? <div className="ops-muted">用量不完整</div> : null}
            </div>
            <div className="ops-card">
              <div className="label">已知输入 Tokens</div>
              <div className="value">{formatCount(String(data.inputTokens ?? "0"))}</div>
            </div>
            <div className="ops-card">
              <div className="label">已知输出 Tokens</div>
              <div className="value">{formatCount(String(data.outputTokens ?? "0"))}</div>
            </div>
            <div className="ops-card">
              <div className="label">覆盖率</div>
              <div className="value">{formatRatio(data.coverage as number | null)}</div>
            </div>
          </div>
          <p className="ops-muted" style={{ margin: "12px 0" }}>
            {String(data.note ?? "")}
          </p>
          <article className="ops-panel">
            <h2 className="ops-h2">标签明细</h2>
            <table className="ops-table">
              <thead>
                <tr>
                  <th>标签</th>
                  <th>分类</th>
                  <th className="num">次数</th>
                  <th className="num">已知输入</th>
                  <th className="num">已知输出</th>
                  <th className="num">未知次数</th>
                </tr>
              </thead>
              <tbody>
                {labels.map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    <td>{row.classified}</td>
                    <td className="num">{formatCount(row.calls)}</td>
                    <td className="num">{formatCount(row.inputTokens)}</td>
                    <td className="num">{formatCount(row.outputTokens)}</td>
                    <td className="num">{formatCount(row.unknownCalls)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>
        </>
      ) : null}
    </div>
  );
}

export default function UsagePage() {
  return (
    <Suspense fallback={<LoadState />}>
      <UsageInner />
    </Suspense>
  );
}

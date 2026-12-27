"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CopyId } from "@/components/CopyId";
import { ExportButton } from "@/components/ExportButton";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { useOps } from "@/components/useOps";
import { latencyText } from "@/lib/chart";
import { dash, formatCount, formatRatio } from "@/lib/format";

function RankBar({ value, max }: { value: string; max: number }) {
  const n = Number(value || 0);
  return (
    <div className="ops-rank" aria-hidden="true">
      <span style={{ width: `${max <= 0 ? 0 : (n / max) * 100}%` }} />
    </div>
  );
}

function UsageInner() {
  const router = useRouter();
  const params = useSearchParams();
  const channel = params.get("channel") ?? "api";
  const { data, error, loading, reload } = useOps<Record<string, unknown>>("/api/ops/v1/usage");
  if (loading) return <LoadState variant="cards" />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  const routes = (data.routes as Array<Record<string, string>> | undefined) ?? [];
  const ranks = (data.ranks as Array<Record<string, string>> | undefined) ?? [];
  const labels = (data.labels as Array<Record<string, string>> | undefined) ?? [];
  const searchRoute = data.searchRoute as { samples?: string; p50?: string | null; p95?: string | null } | undefined;
  const samples = String(data.samples ?? "0");
  const routeMax = Math.max(0, ...routes.map((row) => Number(row.calls || 0)));
  const rankMax = Math.max(0, ...ranks.map((row) => Number(row.searches || 0)));

  function channelHref(item: string) {
    const next = new URLSearchParams();
    for (const key of ["from", "to", "orgId"]) {
      const value = params.get(key);
      if (value) next.set(key, value);
    }
    next.set("channel", item);
    return `/usage?${next.toString()}`;
  }

  function switchChannel(item: string) {
    router.push(channelHref(item));
  }

  return (
    <div>
      <PageHeader
        title="使用分析"
        subtitle="请求、检索准入、模型调用分开统计，不加总。"
        actions={<ExportButton report="usage" params={params} label="导出用量摘要" />}
      />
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
                {latencyText(samples, data.p50 as string, data.p95 as string)}
              </div>
              <div className="ops-muted">样本 {formatCount(samples)}</div>
            </div>
          </div>
          <p className="ops-muted" style={{ margin: "12px 0" }}>
            搜索路由延迟 {latencyText(searchRoute?.samples, searchRoute?.p50, searchRoute?.p95)} · 样本 {formatCount(searchRoute?.samples ?? "0")}
          </p>
          <article className="ops-panel">
            <h2 className="ops-h2">接口返回的前 20 条路由</h2>
            {routes.length === 0 ? <LoadState empty emptyHint="当前区间没有路由记录。" /> : null}
            <table className="ops-table">
              <thead>
                <tr>
                  <th>路由</th>
                  <th>请求量</th>
                  <th className="num">请求</th>
                  <th className="num">失败</th>
                </tr>
              </thead>
              <tbody>
                {routes.map((row) => (
                  <tr key={row.label}>
                    <td>{row.label}</td>
                    <td>
                      <RankBar value={row.calls} max={routeMax} />
                    </td>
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
          <div className="ops-cards" style={{ gridTemplateColumns: "minmax(0,1fr)" }}>
            <div className="ops-card">
              <div className="label">检索准入次数</div>
              <div className="value">{formatCount(String(data.searches ?? "0"))}</div>
              <div className="ops-muted">{String(data.note ?? "含空命中、翻页和问答内部检索。")}</div>
            </div>
          </div>
          <p className="ops-muted" style={{ margin: "12px 0" }}>
            <Link href={channelHref("api")}>查看 API 搜索路由延迟</Link>
          </p>
          <article className="ops-panel">
            <h2 className="ops-h2">前 20 名租户 / 库</h2>
            {ranks.length === 0 ? <LoadState empty emptyHint="当前区间没有检索排名。" /> : null}
            <table className="ops-table">
              <thead>
                <tr>
                  <th>租户</th>
                  <th>知识库</th>
                  <th>相对排名</th>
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
                        <Link href={`/tenants/${row.orgId}/kbs/${row.kbId}?${params.toString()}`}>{row.kbId.slice(0, 8)}</Link>
                      ) : (
                        row.kbId
                      )}
                    </td>
                    <td>
                      <RankBar value={row.searches} max={rankMax} />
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
              {data.incomplete ? <div className="ops-muted">部分调用未返回 Token 用量</div> : null}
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
              <div className="label">用量覆盖率</div>
              <div className="value">{formatRatio(data.coverage as number | null)}</div>
            </div>
          </div>
          <article className="ops-panel" style={{ marginTop: 17 }}>
            <h2 className="ops-h2">标签与分类</h2>
            <p className="ops-muted">标签不是模型名，已知 Tokens 也不是模型成本。</p>
            {labels.length === 0 ? <LoadState empty emptyHint="当前区间没有模型标签。" /> : null}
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
                    <td>{dash(row.label)}</td>
                    <td>{row.classified || "未分类"}</td>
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

"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { Building2, Search, Users, Cpu, FileText, HardDrive } from "lucide-react";
import { DistributionCard } from "@/components/DistributionCard";
import { LoadState } from "@/components/LoadState";
import { MetricHelp } from "@/components/MetricHelp";
import { PageHeader } from "@/components/PageHeader";
import { QuotaBar } from "@/components/QuotaBar";
import { StatCard } from "@/components/StatCard";
import { StatusBadge } from "@/components/StatusBadge";
import { TrendChart } from "@/components/TrendChart";
import { useOps } from "@/components/useOps";
import { sparkValues, plotSeries, seriesHasGap } from "@/lib/chart";
import { sumSeriesField } from "@/lib/counts";
import { dash, formatBytes, formatCount, formatRatio, formatStamp, resourceLabel, shortId } from "@/lib/format";
import { hrefFor } from "@/lib/nav";

type Overview = {
  snapshots: {
    tenants: string;
    newTenants: string;
    activeTenants: string;
    activeRate: number | null;
    monthSearches: string;
    sourceTokens: string | null;
    sourceTokenWarning: string | null;
    billedStorage: string | null;
    todayIncomplete: boolean;
    comparablePeriod: boolean;
    spaceStale: boolean;
    spaceAsOf: string | null;
  };
  series: Array<Record<string, string | null>>;
  applications: Array<{ application: string; tenants: string }>;
  risks: Array<{ orgId: string; resource: string; risk: string; used: string; limit: string | null; ratio: number | null }>;
};

function OverviewInner() {
  const params = useSearchParams();
  const router = useRouter();
  const { data, meta, error, loading, reload } = useOps<Overview>("/api/ops/v1/overview");
  const [mode, setMode] = useState<"app" | "plan">("app");
  const [expand, setExpand] = useState(false);
  const plans = useOps<{ plans: Array<{ plan: string; name: string; tenants: string }> }>("/api/ops/v1/resources", mode === "plan");

  const searches = useMemo(() => (data ? sumSeriesField(data.series, "searches") : null), [data]);
  const models = useMemo(() => (data ? sumSeriesField(data.series, "model_calls", "modelCalls") : null), [data]);
  const plotted = useMemo(() => (data ? plotSeries(data.series, ["searches", "modelCalls"]) : []), [data]);

  if (loading) return <LoadState variant="cards" />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;

  const from = String(meta?.from ?? params.get("from") ?? "");
  const to = String(meta?.to ?? params.get("to") ?? "");
  const asOf = String(meta?.asOf ?? data.snapshots.spaceAsOf ?? "");
  const range = { from, to, asOf };
  const risks = expand ? data.risks : data.risks.slice(0, 4);
  const planItems =
    plans.data?.plans.map((row) => ({ key: row.plan, label: row.name || row.plan, value: row.tenants })) ?? [];
  const appItems = data.applications.map((row) => ({ key: row.application, label: row.application, value: row.tenants }));
  const searchSpark = seriesHasGap(plotted, ["searches"]) ? undefined : sparkValues(plotted, "searchesPlot");
  const modelSpark = seriesHasGap(plotted, ["modelCalls"]) ? undefined : sparkValues(plotted, "modelPlot");

  return (
    <div>
      <PageHeader
        title="运营概览"
        subtitle={`${from} 至 ${to} · 租户总量为当前快照，新增与活跃取区间${data.snapshots.todayIncomplete ? " · 今日数据尚未完整" : ""}${data.snapshots.spaceStale ? ` · 空间快照截至 ${formatStamp(data.snapshots.spaceAsOf)}，数据已过期` : ""}`}
        actions={
          <Link className="ops-outline" href={hrefFor("/tenants", params)}>
            查看租户
          </Link>
        }
      />
      <div className="ops-cards">
        <StatCard
          label="租户总数"
          value={formatCount(data.snapshots.tenants)}
          hint={`区间新增 ${formatCount(data.snapshots.newTenants)} · 当前快照`}
          icon={<Building2 size={16} strokeWidth={1.75} />}
          href={hrefFor("/tenants", params)}
        />
        <div className="ops-card">
          <div className="label">
            <Users size={16} strokeWidth={1.75} />
            <span>活跃租户</span>
            <MetricHelp id="activeTenants" range={range} />
          </div>
          <div className="value">{formatCount(data.snapshots.activeTenants)}</div>
          <div className="ops-muted">活跃率 {formatRatio(data.snapshots.activeRate)} · 资源活跃</div>
        </div>
        <StatCard
          label={searches?.incomplete ? "本月检索" : "区间检索"}
          value={formatCount(searches?.incomplete ? data.snapshots.monthSearches : searches?.total)}
          hint={
            searches?.incomplete
              ? `区间暂无完整计量，仅展示本月已使用 ${formatCount(data.snapshots.monthSearches)}`
              : `本月已使用 ${formatCount(data.snapshots.monthSearches)}`
          }
          icon={<Search size={16} strokeWidth={1.75} />}
          href={hrefFor("/usage", params, { channel: "search" })}
          spark={searchSpark}
        />
        <StatCard
          label="模型调用"
          value={models?.incomplete ? "—" : formatCount(models?.total)}
          hint={models?.incomplete ? "部分时段暂无计量数据" : "区间次数，不与检索加总"}
          icon={<Cpu size={16} strokeWidth={1.75} />}
          href={hrefFor("/usage", params, { channel: "model" })}
          spark={modelSpark}
        />
      </div>
      <div className="ops-grid">
        <article className="ops-panel">
          <div className="ops-pair">
            <h2 className="ops-h2">用量趋势</h2>
            <span className="ops-muted">单位：次 · 同一坐标</span>
          </div>
          <TrendChart data={data.series} />
        </article>
        {mode === "plan" && plans.loading ? (
          <article className="ops-panel">
            <div className="ops-pair">
              <h2 className="ops-h2">套餐分布</h2>
              <button type="button" className="ops-outline" onClick={() => setMode("app")}>
                按应用
              </button>
            </div>
            <LoadState variant="chart" />
          </article>
        ) : mode === "plan" && (plans.error || !plans.data) ? (
          <article className="ops-panel">
            <div className="ops-pair">
              <h2 className="ops-h2">套餐分布</h2>
              <button type="button" className="ops-outline" onClick={() => setMode("app")}>
                按应用
              </button>
            </div>
            <LoadState error={plans.error ?? "套餐分布加载失败"} onRetry={plans.reload} />
            <p className="ops-muted">应用分布仍保留，可切回查看。</p>
          </article>
        ) : (
          <DistributionCard
            title={mode === "app" ? "应用分布" : "套餐分布"}
            note={mode === "app" ? "表示租户归属，不解释为每次请求来源。" : "按生效套餐统计。"}
            items={mode === "app" ? appItems : planItems}
            onPick={(key) =>
              router.push(
                mode === "app"
                  ? hrefFor("/tenants", params, { application: key })
                  : hrefFor("/tenants", params, { plan: key }),
              )
            }
            extra={
              <button type="button" className="ops-outline" onClick={() => setMode(mode === "app" ? "plan" : "app")}>
                {mode === "app" ? "按套餐" : "按应用"}
              </button>
            }
          />
        )}
      </div>
      <div className="ops-grid">
        <article className="ops-panel">
          <div className="ops-pair">
            <h2 className="ops-h2">配额预警</h2>
            <Link className="ops-muted" href={hrefFor("/resources", params)}>
              查看风险清单
            </Link>
          </div>
          {data.risks.length === 0 ? <div className="ops-muted" style={{ marginTop: 12 }}>当前没有额度风险</div> : null}
          <div className="ops-table-wrap" style={{ marginTop: 12 }}>
            <table className="ops-table">
              <thead>
                <tr>
                  <th>租户</th>
                  <th>资源</th>
                  <th className="num">已用</th>
                  <th>使用率</th>
                  <th>状态</th>
                </tr>
              </thead>
              <tbody>
                {risks.map((row) => (
                  <tr key={`${row.orgId}-${row.resource}`}>
                    <td>
                      <Link href={`/tenants/${row.orgId}?${params.toString()}`}>{shortId(row.orgId)}</Link>
                    </td>
                    <td>{resourceLabel(row.resource)}</td>
                    <td className="num">{row.resource === "storage" ? formatBytes(row.used) : formatCount(row.used)}</td>
                    <td>
                      <QuotaBar limit={row.limit} used={row.used} color={row.risk === "warn" ? "var(--warning)" : row.risk === "high" ? "#c56a12" : "var(--red)"} />
                    </td>
                    <td>
                      <StatusBadge status={row.risk} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.risks.length > 4 ? (
            <button type="button" className="ops-outline" style={{ marginTop: 12 }} onClick={() => setExpand((value) => !value)}>
              {expand ? "收起" : `展开其余 ${Math.min(data.risks.length, 10) - 4} 条`}
            </button>
          ) : null}
        </article>
        <article className="ops-panel">
          <div className="ops-pair">
            <h2 className="ops-h2">知识资产</h2>
            <span className="ops-muted">当前快照</span>
          </div>
          <Link href={hrefFor("/assets", params)} className="ops-pair" style={{ padding: "18px 0", borderBottom: "1px solid var(--line)" }}>
            <div className="ops-row">
              <FileText size={18} strokeWidth={1.75} />
              <div>
                <div className="ops-muted">原文 Tokens</div>
                <strong style={{ fontSize: 25 }}>{dash(data.snapshots.sourceTokens ? formatCount(data.snapshots.sourceTokens) : data.snapshots.sourceTokens)}</strong>
                {data.snapshots.sourceTokenWarning ? <div className="ops-muted">部分文档未计量，数值为下界</div> : null}
                <div className="ops-muted">截至 {asOf ? formatStamp(asOf) : "时间未知"}</div>
              </div>
            </div>
            <span className="ops-muted">知识资产</span>
          </Link>
          <Link href={hrefFor("/resources", params)} className="ops-pair" style={{ padding: "18px 0" }}>
            <div className="ops-row">
              <HardDrive size={18} strokeWidth={1.75} />
              <div>
                <div className="ops-muted">计费存储</div>
                <strong style={{ fontSize: 25 }}>{formatBytes(data.snapshots.billedStorage)}</strong>
                <div className="ops-muted">
                  截至 {formatStamp(data.snapshots.spaceAsOf)}
                  {data.snapshots.spaceStale ? " · 数据已过期" : ""}
                </div>
              </div>
            </div>
            <span className="ops-muted">套餐与配额</span>
          </Link>
        </article>
      </div>
    </div>
  );
}

export default function OverviewPage() {
  return (
    <Suspense fallback={<LoadState variant="cards" />}>
      <OverviewInner />
    </Suspense>
  );
}

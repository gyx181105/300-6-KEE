"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { CopyId } from "@/components/CopyId";
import { DistributionCard } from "@/components/DistributionCard";
import { ExportButton } from "@/components/ExportButton";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { QuotaBar } from "@/components/QuotaBar";
import { StatusBadge } from "@/components/StatusBadge";
import { useOps } from "@/components/useOps";
import { formatBytes, formatCount, formatRatio, resourceLabel } from "@/lib/format";

function ResourcesInner() {
  const params = useSearchParams();
  const [window, setWindow] = useState<"7" | "30" | "expired">("7");
  const { data, error, loading, reload } = useOps<{
    plans: Array<{ plan: string; name: string; tenants: string }>;
    billedStorage: string;
    trashBytes: string;
    activeLeases: string;
    risks: Array<{ orgId: string; resource: string; risk: string; used: string; limit: string | null; ratio: number | null }>;
    riskTenants: number;
    expiring7: Array<{ orgId: string; name: string; expiresAt: string; assignedPlan?: string; overridePlan?: string | null; effectivePlan?: string }>;
    expiring30: Array<{ orgId: string; name: string; expiresAt: string; assignedPlan?: string; overridePlan?: string | null; effectivePlan?: string }>;
    expired: Array<{ orgId: string; name: string; expiresAt: string; assignedPlan?: string; overridePlan?: string | null; effectivePlan?: string }>;
    note: string;
  }>("/api/ops/v1/resources");
  if (loading) return <LoadState />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  const expiry = window === "7" ? data.expiring7 : window === "30" ? data.expiring30 : data.expired;
  return (
    <div>
      <PageHeader
        title="套餐与配额"
        subtitle={data.note}
        actions={<ExportButton report="risks" params={params} label="导出风险清单" />}
      />
      <div className="ops-cards">
        <div className="ops-card">
          <div className="label">计费空间</div>
          <div className="value">{formatBytes(data.billedStorage)}</div>
          <div className="ops-muted">含回收站，不是物理磁盘占用</div>
        </div>
        <div className="ops-card">
          <div className="label">回收站</div>
          <div className="value">{formatBytes(data.trashBytes)}</div>
          <div className="ops-muted">已计入计费空间</div>
        </div>
        <div className="ops-card">
          <div className="label">有效租约</div>
          <div className="value">{formatCount(data.activeLeases)}</div>
        </div>
        <div className="ops-card">
          <div className="label">本页风险租户</div>
          <div className="value">{formatCount(String(data.riskTenants))}</div>
          <div className="ops-muted">按当前返回风险去重，不是全量声明</div>
        </div>
      </div>
      <div className="ops-grid">
        <DistributionCard
          title="生效套餐"
          items={data.plans.map((plan) => ({ key: plan.plan, label: `${plan.name}（${plan.plan}）`, value: plan.tenants }))}
        />
        <article className="ops-panel">
          <div className="ops-pair">
            <h2 className="ops-h2">到期</h2>
            <div className="ops-seg">
              {[
                ["7", "7 日内"],
                ["30", "30 日内"],
                ["expired", "已到期"],
              ].map(([id, label]) => (
                <button key={id} type="button" aria-pressed={window === id} onClick={() => setWindow(id as typeof window)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <p className="ops-muted">7 日与 30 日窗口可能重叠，不做加总。</p>
          {expiry.length === 0 ? <div className="ops-muted">当前窗口没有到期租户</div> : null}
          <ul className="ops-muted" style={{ paddingLeft: 18 }}>
            {expiry.map((row) => (
              <li key={row.orgId}>
                <Link href={`/tenants/${row.orgId}?${params.toString()}`}>{row.name}</Link> · {row.expiresAt}
                {row.assignedPlan
                  ? ` · 分配 ${row.assignedPlan} · 覆盖 ${row.overridePlan ?? "—"} · 生效 ${row.effectivePlan ?? "—"}`
                  : ""}
              </li>
            ))}
          </ul>
        </article>
      </div>
      <article className="ops-panel" style={{ marginTop: 17 }}>
        <h2 className="ops-h2">配额风险</h2>
        <div className="ops-table-wrap" style={{ marginTop: 12 }}>
          <table className="ops-table">
            <thead>
              <tr>
                <th>租户</th>
                <th>资源</th>
                <th className="num">已用 / 上限</th>
                <th>使用率</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              {data.risks.map((row) => (
                <tr key={`${row.orgId}-${row.resource}`}>
                  <td>
                    <Link href={`/tenants/${row.orgId}?${params.toString()}`}>{row.orgId.slice(0, 8)}</Link>
                    <CopyId id={row.orgId} />
                  </td>
                  <td>{resourceLabel(row.resource)}</td>
                  <td className="num">
                    {formatCount(row.used)} / {row.limit == null ? "不限" : formatCount(row.limit)}
                  </td>
                  <td>
                    <QuotaBar limit={row.limit} used={row.used} />
                    <span className="ops-muted">{row.ratio != null && Number.isFinite(row.ratio) ? formatRatio(row.ratio) : ""}</span>
                  </td>
                  <td>
                    <StatusBadge status={row.risk} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="ops-muted" style={{ marginTop: 8 }}>
          当前页 {params.get("page") ?? "1"} · 服务端未返回风险总数时仅显示本页结果
        </div>
      </article>
    </div>
  );
}

export default function ResourcesPage() {
  return (
    <Suspense fallback={<LoadState />}>
      <ResourcesInner />
    </Suspense>
  );
}

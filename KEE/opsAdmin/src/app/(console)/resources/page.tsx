"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CopyId } from "@/components/CopyId";
import { DistributionCard } from "@/components/DistributionCard";
import { ExportButton } from "@/components/ExportButton";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { Pager } from "@/components/Pager";
import { QuotaBar } from "@/components/QuotaBar";
import { StatusBadge } from "@/components/StatusBadge";
import { useOps } from "@/components/useOps";
import { formatBytes, formatCount, formatQuotaPair, formatStamp, resourceLabel } from "@/lib/format";
import { pageRisks } from "@/lib/risks";

function ResourcesInner() {
  const router = useRouter();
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
  if (loading) return <LoadState variant="cards" />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  const expiry = window === "7" ? data.expiring7 : window === "30" ? data.expiring30 : data.expired;
  const riskFilter = params.get("risk") ?? "";
  const filtered = riskFilter ? data.risks.filter((row) => row.risk === riskFilter) : data.risks;
  const page = Number(params.get("page") ?? "1");
  const pageSize = Number(params.get("pageSize") ?? "25");
  const paged = pageRisks(filtered, page, pageSize);
  return (
    <div>
      <PageHeader
        title="套餐与配额"
        subtitle="当前快照。回收站已计入计费空间。"
        actions={<ExportButton report="risks" params={params} label="导出全部匹配风险" />}
      />
      <div className="ops-cards">
        <div className="ops-card">
          <div className="label">计费空间</div>
          <div className="value">{formatBytes(data.billedStorage)}</div>
          <div className="ops-muted">含回收站，不是物理磁盘占用</div>
        </div>
        <div className="ops-card">
          <div className="label">其中回收站</div>
          <div className="value">{formatBytes(data.trashBytes)}</div>
          <div className="ops-muted">已计入计费空间</div>
        </div>
        <div className="ops-card">
          <div className="label">有效租约</div>
          <div className="value">{formatCount(data.activeLeases)}</div>
        </div>
        <div className="ops-card">
          <div className="label">风险租户</div>
          <div className="value">{formatCount(String(data.riskTenants))}</div>
          <div className="ops-muted">按完整风险清单去重</div>
        </div>
      </div>
      <div className="ops-grid ops-resource-grid">
        <DistributionCard
          title="生效套餐"
          note="平台范围，不受下方风险筛选影响。"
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
          <p className="ops-muted">三个窗口独立读取，不相加。平台范围。</p>
          {expiry.length === 0 ? <div className="ops-muted">当前窗口没有到期租户</div> : null}
          <ul style={{ paddingLeft: 18 }}>
            {expiry.map((row) => (
              <li key={row.orgId} style={{ marginBottom: 8 }}>
                <Link href={`/tenants/${row.orgId}?${params.toString()}`}>{row.name}</Link>
                <div className="ops-muted">
                  {formatStamp(row.expiresAt)} · 分配 {row.assignedPlan ?? "—"} · 覆盖 {row.overridePlan ?? "—"} · 生效 {row.effectivePlan ?? "—"}
                </div>
              </li>
            ))}
          </ul>
        </article>
      </div>
      <article className="ops-panel" style={{ marginTop: 17 }}>
        <div className="ops-pair">
          <h2 className="ops-h2">配额风险</h2>
          <select
            className="ops-select"
            aria-label="风险等级"
            value={riskFilter}
            onChange={(event) => {
              const next = new URLSearchParams(params.toString());
              if (event.target.value) next.set("risk", event.target.value);
              else next.delete("risk");
              next.set("page", "1");
              router.push(`/resources?${next.toString()}`);
            }}
          >
            <option value="">全部风险</option>
            <option value="closed_with_usage">未开放且有占用</option>
            <option value="reached">已达限</option>
            <option value="high">高风险</option>
            <option value="warn">提醒</option>
          </select>
        </div>
        {filtered.length === 0 ? (
          <LoadState empty emptyHint="当前无配额预警" />
        ) : (
          <>
            <p className="ops-muted" style={{ marginTop: 8 }}>
              共 {filtered.length} 项风险，涉及 {new Set(filtered.map((row) => row.orgId)).size} 家租户
              {riskFilter ? "（当前筛选）" : `，接口去重 ${data.riskTenants} 家`}
            </p>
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
                  {paged.items.map((row) => (
                    <tr key={`${row.orgId}-${row.resource}`}>
                      <td>
                        <Link href={`/tenants/${row.orgId}?${params.toString()}`}>{row.orgId.slice(0, 8)}</Link>
                        <CopyId id={row.orgId} hideValue />
                      </td>
                      <td>{resourceLabel(row.resource)}</td>
                      <td className="num" title={row.resource === "storage" ? `${row.used} / ${row.limit ?? "不限"} 字节` : undefined}>
                        {formatQuotaPair(row.resource, row.used, row.limit)}
                      </td>
                      <td>
                        <QuotaBar limit={row.limit} used={row.used} />
                      </td>
                      <td>
                        <StatusBadge status={row.risk} />
                        {row.limit === "0" && Number(row.used) > 0 ? <div className="ops-muted">未开放但仍有占用</div> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager total={String(paged.total)} />
          </>
        )}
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

"use client";

import Link from "next/link";
import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import { CopyId } from "@/components/CopyId";
import { FilterBar } from "@/components/FilterBar";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { QuotaBar } from "@/components/QuotaBar";
import { StatusBadge } from "@/components/StatusBadge";
import { TrendChart } from "@/components/TrendChart";
import { useOps } from "@/components/useOps";
import { dash, formatCount, formatQuotaPair, formatStamp, knownFlag } from "@/lib/format";

function TenantInner({ orgId }: { orgId: string }) {
  const params = useSearchParams();
  const { data, error, loading, reload } = useOps<{
    tenant: Record<string, unknown>;
    limits: Record<string, unknown> | null;
    kbs: Array<Record<string, string>>;
    events: Array<Record<string, unknown>>;
    series: Array<Record<string, string | null>>;
  }>(`/api/ops/v1/tenants/${orgId}`);
  if (loading) return <LoadState variant="cards" />;
  if (error || !data) return <LoadState error={error?.includes("不存在") ? "用户不可用" : error} onRetry={reload} />;
  const tenant = data.tenant;
  const limits = data.limits;
  const cards = limits
    ? [
        {
          label: "计费存储",
          resource: "storage",
          used: limits.storage_bytes == null ? null : String(limits.storage_bytes),
          limit: limits.storage_limit == null ? null : String(limits.storage_limit),
        },
        {
          label: "文档",
          resource: "documents",
          used: limits.documents == null ? null : String(limits.documents),
          limit: limits.document_limit == null ? null : String(limits.document_limit),
        },
        {
          label: "知识库",
          resource: "bases",
          used: limits.bases == null ? null : String(limits.bases),
          limit: limits.base_limit == null ? null : String(limits.base_limit),
        },
        {
          label: "本月检索",
          resource: "searches",
          used: limits.month_searches == null ? null : String(limits.month_searches),
          limit: limits.search_limit == null ? null : String(limits.search_limit),
        },
      ]
    : [];
  return (
    <div>
      <PageHeader title={String(tenant.name)} subtitle="配额按当前状态。最近事件独立于趋势日期。" time="none" />
      <div className="ops-row" style={{ flexWrap: "wrap", marginBottom: 16 }}>
        <CopyId id={String(tenant.org_id)} />
        <span className="ops-muted">{tenant.application ? String(tenant.application) : "未绑定应用"}</span>
        <StatusBadge status={String(tenant.status)} />
        <span className="ops-badge">平台停用 {knownFlag(tenant.platform_disabled)}</span>
        <span className="ops-badge">应用暂停 {knownFlag(tenant.app_suspended)}</span>
      </div>
      <div className="ops-cards ops-detail-summary" style={{ marginBottom: 17 }}>
        <div className="ops-card">
          <div className="label">组织规模</div>
          <div className="ops-muted" style={{ marginTop: 8 }}>
            工作区 {String(tenant.workspace_count)} · 成员 {String(tenant.member_count)} · 服务账号 {String(tenant.service_account_count)}
          </div>
        </div>
        <div className="ops-card">
          <div className="label">生效套餐 {dash(tenant.effective_plan as string)}</div>
          <div className="ops-muted" style={{ marginTop: 8 }}>
            分配 {dash(tenant.assigned_plan as string)} · 覆盖 {dash(tenant.override_plan as string)} · 手工 {knownFlag(tenant.manual)}
          </div>
          <div className="ops-muted">到期 {tenant.expires_at ? formatStamp(String(tenant.expires_at)) : "—"}</div>
        </div>
        <div className="ops-card">
          <div className="label">知识库</div>
          <div className="value">{formatCount(String(data.kbs.length))}</div>
        </div>
      </div>
      {limits ? (
        <div className="ops-cards" style={{ marginBottom: 17 }}>
          {cards.map((card) => (
            <div key={card.label} className="ops-card">
              <div className="label">{card.label}</div>
              <div className="value" style={{ fontSize: 22 }} title={card.resource === "storage" ? `${card.used ?? "—"} / ${card.limit ?? "不限"} 字节` : undefined}>
                {card.used == null ? "—" : formatQuotaPair(card.resource, card.used, card.limit)}
              </div>
              <QuotaBar limit={card.limit} used={card.used} />
            </div>
          ))}
        </div>
      ) : (
        <div className="ops-empty">暂无配额数据</div>
      )}
      <article className="ops-panel" style={{ marginBottom: 17 }}>
        <div className="ops-pair">
          <h2 className="ops-h2">检索趋势</h2>
          <FilterBar time="day" granularity={false} />
        </div>
        <p className="ops-muted">日期只影响本图。选择今日时按小时统计，其他区间按日统计。</p>
        <TrendChart data={data.series} series={[{ key: "searches", name: "检索次数" }]} />
      </article>
      <article className="ops-panel" style={{ marginBottom: 17 }}>
        <h2 className="ops-h2">知识库</h2>
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>知识库</th>
                <th>类型</th>
                <th className="num">就绪文档</th>
                <th className="num">原文 Tokens</th>
              </tr>
            </thead>
            <tbody>
              {data.kbs.map((kb) => (
                <tr key={kb.kbId}>
                  <td>
                    <Link href={`/tenants/${orgId}/kbs/${kb.kbId}?${params.toString()}`}>{kb.name || kb.kbId.slice(0, 8)}</Link>
                    <div>
                      <CopyId id={kb.kbId} />
                    </div>
                  </td>
                  <td>{kb.kind}</td>
                  <td className="num">{formatCount(kb.readyDocs)}</td>
                  <td className="num">{kb.unmeasuredDocs !== "0" ? `≥ ${formatCount(kb.measuredTokens)}` : formatCount(kb.measuredTokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
      <article className="ops-panel">
        <h2 className="ops-h2">最近事件</h2>
        <p className="ops-muted">最近 50 条，不随上方趋势日期变化。</p>
        {data.events.length === 0 ? <LoadState empty emptyHint="暂无最近事件。" /> : null}
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>事件类型</th>
                <th>标签</th>
              </tr>
            </thead>
            <tbody>
              {data.events.map((event) => (
                <tr key={String(event.id)}>
                  <td>{formatStamp(String(event.occurredAt ?? ""))}</td>
                  <td>{String(event.kind)}</td>
                  <td title={String(event.label ?? "")}>{String(event.label ?? "—")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}

export default function TenantPage({ params }: { params: Promise<{ orgId: string }> }) {
  const { orgId } = use(params);
  return (
    <Suspense fallback={<LoadState />}>
      <TenantInner orgId={orgId} />
    </Suspense>
  );
}

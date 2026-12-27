"use client";

import Link from "next/link";
import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import { CopyId } from "@/components/CopyId";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { QuotaBar } from "@/components/QuotaBar";
import { StatusBadge } from "@/components/StatusBadge";
import { TrendChart } from "@/components/TrendChart";
import { useOps } from "@/components/useOps";
import { dash, formatBytes, formatCount } from "@/lib/format";

function TenantInner({ orgId }: { orgId: string }) {
  const params = useSearchParams();
  const { data, error, loading, reload } = useOps<{
    tenant: Record<string, unknown>;
    limits: Record<string, unknown> | null;
    kbs: Array<Record<string, string>>;
    events: Array<Record<string, unknown>>;
    series: Array<Record<string, string | null>>;
  }>(`/api/ops/v1/tenants/${orgId}`);
  if (loading) return <LoadState />;
  if (error || !data) return <LoadState error={error?.includes("不存在") ? "租户不可用" : error} onRetry={reload} />;
  const tenant = data.tenant;
  const limits = data.limits;
  const cards = limits
    ? [
        { label: "计费存储", used: formatBytes(limits.storage_bytes == null ? null : String(limits.storage_bytes)), limit: limits.storage_limit, raw: limits.storage_bytes },
        { label: "配额文档", used: dash(limits.documents as string), limit: limits.document_limit, raw: limits.documents },
        { label: "知识库", used: dash(limits.bases as string), limit: limits.base_limit, raw: limits.bases },
        { label: "本月检索", used: formatCount(String(limits.month_searches ?? "0")), limit: limits.search_limit, raw: limits.month_searches },
      ]
    : [];
  return (
    <div>
      <PageHeader
        title={String(tenant.name)}
        subtitle={`${String(tenant.org_id)} · ${tenant.application ? String(tenant.application) : "未绑定应用"}`}
      />
      <div className="ops-row" style={{ flexWrap: "wrap", marginBottom: 16 }}>
        <StatusBadge status={String(tenant.status)} />
        <span className="ops-badge">平台停用 {tenant.platform_disabled === true || tenant.platform_disabled === "t" || tenant.platform_disabled === "true" ? "是" : "否"}</span>
        <span className="ops-badge">应用暂停 {tenant.app_suspended === true || tenant.app_suspended === "t" || tenant.app_suspended === "true" ? "是" : "否"}</span>
        <CopyId id={String(tenant.org_id)} short={false} />
      </div>
      <div className="ops-cards" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))", marginBottom: 17 }}>
        <div className="ops-card">
          <div className="label">组织规模</div>
          <div className="ops-muted" style={{ marginTop: 8 }}>
            工作区 {String(tenant.workspace_count)} · 成员 {String(tenant.member_count)} · 服务账号 {String(tenant.service_account_count)}
          </div>
        </div>
        <div className="ops-card">
          <div className="label">套餐</div>
          <div className="ops-muted" style={{ marginTop: 8 }}>
            生效 {String(tenant.effective_plan)} / 分配 {String(tenant.assigned_plan)} / 覆盖 {String(tenant.override_plan ?? "—")}
          </div>
          <div className="ops-muted">到期 {String(tenant.expires_at ?? "—")} · 手工 {tenant.manual === true || tenant.manual === "t" || tenant.manual === "true" ? "是" : "否"}</div>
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
              <div className="value" style={{ fontSize: 22 }}>
                {card.used} / {card.limit == null ? "不限" : String(card.limit)}
              </div>
              <QuotaBar limit={card.limit} used={card.raw} />
            </div>
          ))}
        </div>
      ) : (
        <div className="ops-empty">暂无配额数据</div>
      )}
      <article className="ops-panel" style={{ marginBottom: 17 }}>
        <h2 className="ops-h2">检索趋势</h2>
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
                  <td className="ops-row">
                    <Link href={`/tenants/${orgId}/kbs/${kb.kbId}?${params.toString()}`}>{kb.kbId.slice(0, 8)}</Link>
                    <CopyId id={kb.kbId} />
                  </td>
                  <td>{kb.kind}</td>
                  <td className="num">{formatCount(kb.readyDocs)}</td>
                  <td className="num">{kb.unmeasuredDocs !== "0" ? `≥${kb.measuredTokens}` : formatCount(kb.measuredTokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
      <article className="ops-panel">
        <h2 className="ops-h2">最近计量事件</h2>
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
                  <td>{String(event.occurredAt)}</td>
                  <td>{String(event.kind)}</td>
                  <td>{String(event.label)}</td>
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

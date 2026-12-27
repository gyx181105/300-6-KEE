"use client";

import Link from "next/link";
import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import { CopyId } from "@/components/CopyId";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { useOps } from "@/components/useOps";
import { dash, formatCount } from "@/lib/format";

function show(data: Record<string, unknown>, key: string) {
  if (data[key] == null || data[key] === "") return "—";
  if (key === "measuredTokens") {
    const unmeasured = Number(data.unmeasuredDocs ?? 0);
    const ready = Number(data.readyDocs ?? 0);
    if (unmeasured > 0 && Number(data.measuredTokens ?? 0) === 0 && unmeasured === ready) return "全部未计量";
    if (unmeasured > 0) return `≥ ${formatCount(String(data.measuredTokens))}`;
  }
  if (key === "contextModel" || key === "kind") return String(data[key]);
  return formatCount(String(data[key]));
}

function KbInner({ orgId, kbId }: { orgId: string; kbId: string }) {
  const params = useSearchParams();
  const { data, error, loading } = useOps<Record<string, unknown>>(`/api/ops/v1/tenants/${orgId}/kbs/${kbId}`);
  if (loading) return <LoadState variant="cards" />;
  const from = params.get("fromPage");
  const backQuery = new URLSearchParams(params.toString());
  backQuery.delete("fromPage");
  if (error || !data || String(data.orgId) !== orgId || String(data.kbId) !== kbId) {
    return (
      <div>
        <LoadState error="知识库不可用" />
        <div className="ops-row" style={{ marginTop: 12 }}>
          {from === "assets" ? <Link href={`/assets?${backQuery.toString()}`}>返回资产列表</Link> : null}
          {from === "context" ? <Link href={`/context?${backQuery.toString()}`}>返回增强检索</Link> : null}
          <Link href={`/tenants/${orgId}`}>返回所属租户</Link>
        </div>
      </div>
    );
  }
  return (
    <div>
      <PageHeader
        title="知识库汇总"
        subtitle={`${dash(data.kind as string)} · L${dash(data.contextLevel as string)} · 仅展示汇总元数据`}
        time="none"
      />
      <div className="ops-row" style={{ flexWrap: "wrap", marginBottom: 12 }}>
        {from === "assets" ? <Link href={`/assets?${backQuery.toString()}`}>返回资产列表</Link> : null}
        {from === "context" ? <Link href={`/context?${backQuery.toString()}`}>返回增强检索</Link> : null}
        <Link href={`/tenants/${orgId}?${backQuery.toString()}`}>所属租户</Link>
      </div>
      <article className="ops-panel" style={{ marginBottom: 17 }}>
        <div className="ops-row" style={{ flexWrap: "wrap" }}>
          <span>租户</span>
          <CopyId id={dash(data.orgId as string)} short={false} />
          <span>工作区</span>
          <CopyId id={dash(data.workspaceId as string)} />
          <span>知识库</span>
          <CopyId id={dash(data.kbId as string)} />
        </div>
      </article>
      <article className="ops-panel" style={{ marginBottom: 17 }}>
        <h2 className="ops-h2">文档与文本</h2>
        <dl className="ops-kb-grid">
          {[
            ["readyDocs", "就绪"],
            ["unreadyDocs", "未就绪"],
            ["unmeasuredDocs", "未计量"],
            ["measuredTokens", "原文 Tokens"],
          ].map(([key, label]) => (
            <div key={key}>
              <dt className="ops-muted">{label}</dt>
              <dd>{show(data, key)}</dd>
            </div>
          ))}
        </dl>
      </article>
      <article className="ops-panel" style={{ marginBottom: 17 }}>
        <h2 className="ops-h2">切片与向量</h2>
        <dl className="ops-kb-grid">
          {[
            ["libraryChunks", "文库切片"],
            ["activeChunks", "活跃切片"],
            ["originalVectors", "原始向量"],
            ["contextVectors", "增强向量"],
            ["coveredChunks", "覆盖切片"],
          ].map(([key, label]) => (
            <div key={key}>
              <dt className="ops-muted">{label}</dt>
              <dd>{show(data, key)}</dd>
            </div>
          ))}
        </dl>
      </article>
      <article className="ops-panel">
        <h2 className="ops-h2">增强加工</h2>
        <div className="value" style={{ fontSize: 25, margin: "12px 0" }}>
          {show(data, "contextReady")} / {show(data, "contextEligible")}
        </div>
        <p className="ops-muted">完成 / 可加工</p>
        <dl className="ops-kb-grid">
          {[
            ["contextQueued", "排队"],
            ["contextRunning", "运行"],
            ["contextFailed", "失败"],
            ["contextModel", "最近成功模型"],
          ].map(([key, label]) => (
            <div key={key} className={key === "contextModel" ? "ops-kb-span" : undefined}>
              <dt className="ops-muted">{label}</dt>
              <dd title={key === "contextModel" ? String(data[key] ?? "") : undefined}>{show(data, key)}</dd>
            </div>
          ))}
        </dl>
      </article>
    </div>
  );
}

export default function KbPage({ params }: { params: Promise<{ orgId: string; kbId: string }> }) {
  const { orgId, kbId } = use(params);
  return (
    <Suspense fallback={<LoadState />}>
      <KbInner orgId={orgId} kbId={kbId} />
    </Suspense>
  );
}

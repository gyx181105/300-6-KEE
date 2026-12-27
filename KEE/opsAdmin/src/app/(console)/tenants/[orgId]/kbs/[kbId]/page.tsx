"use client";

import Link from "next/link";
import { Suspense, use } from "react";
import { useSearchParams } from "next/navigation";
import { CopyId } from "@/components/CopyId";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { useOps } from "@/components/useOps";
import { dash, formatCount } from "@/lib/format";

const GROUPS = [
  {
    title: "文档与文本",
    keys: [
      ["readyDocs", "就绪"],
      ["unreadyDocs", "未就绪"],
      ["unmeasuredDocs", "未计量"],
      ["measuredTokens", "已计量原文 Tokens"],
    ],
  },
  {
    title: "切片与向量",
    keys: [
      ["libraryChunks", "文库切片"],
      ["activeChunks", "活跃切片"],
      ["originalVectors", "原始向量"],
      ["contextVectors", "增强向量"],
      ["coveredChunks", "向量覆盖切片"],
    ],
  },
  {
    title: "增强加工",
    keys: [
      ["contextEligible", "可加工文档"],
      ["contextReady", "完成"],
      ["contextQueued", "排队"],
      ["contextRunning", "运行"],
      ["contextFailed", "失败"],
      ["contextModel", "最近成功模型"],
    ],
  },
] as const;

function show(data: Record<string, unknown>, key: string) {
  if (data[key] == null || data[key] === "") return "—";
  if (key === "measuredTokens" && Number(data.unmeasuredDocs ?? 0) > 0) return `≥${data.measuredTokens}`;
  if (key === "contextModel") return String(data[key]);
  return formatCount(String(data[key]));
}

function KbInner({ orgId, kbId }: { orgId: string; kbId: string }) {
  const params = useSearchParams();
  const { data, error, loading, reload } = useOps<Record<string, unknown>>(`/api/ops/v1/tenants/${orgId}/kbs/${kbId}`);
  if (loading) return <LoadState />;
  if (error || !data) return <LoadState error={error?.includes("不存在") || error?.includes("不可用") ? "知识库不可用" : error} onRetry={reload} />;
  if (String(data.orgId) !== orgId || String(data.kbId) !== kbId) {
    return <LoadState error="知识库不可用" />;
  }
  return (
    <div>
      <PageHeader title="知识库汇总" subtitle="仅展示汇总元数据" />
      <div className="ops-muted" style={{ marginBottom: 12 }}>
        <Link href={`/tenants/${orgId}?${params.toString()}`}>返回租户</Link>
      </div>
      <article className="ops-panel" style={{ marginBottom: 17 }}>
        <div className="ops-row" style={{ flexWrap: "wrap" }}>
          <span>租户</span>
          <CopyId id={dash(data.orgId as string)} short={false} />
          <span>工作区</span>
          <CopyId id={dash(data.workspaceId as string)} />
          <span>知识库</span>
          <CopyId id={dash(data.kbId as string)} />
          <span>类型 {dash(data.kind as string)}</span>
          <span>增强级别 L{dash(data.contextLevel as string)}</span>
        </div>
      </article>
      {GROUPS.map((group) => (
        <article key={group.title} className="ops-panel" style={{ marginBottom: 17 }}>
          <h2 className="ops-h2">{group.title}</h2>
          <dl className="ops-cards" style={{ marginTop: 12, gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
            {group.keys.map(([key, label]) => (
              <div key={key}>
                <dt className="ops-muted">{label}</dt>
                <dd style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{show(data, key)}</dd>
              </div>
            ))}
          </dl>
        </article>
      ))}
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

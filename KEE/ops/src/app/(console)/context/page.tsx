"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { CopyId } from "@/components/CopyId";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { useOps } from "@/components/useOps";
import { formatCount, formatRatio } from "@/lib/format";

function ContextInner() {
  const params = useSearchParams();
  const { data, error, loading, reload } = useOps<{
    coverage: number | null;
    note: string;
    levels: Array<{ level: string; kbs: string }>;
    items: Array<Record<string, string | number | null>>;
  }>("/api/ops/v1/context");
  if (loading) return <LoadState />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  return (
    <div>
      <PageHeader title="增强检索" subtitle="统计加工状态，覆盖率不是检索准确率" />
      <div className="ops-cards" style={{ gridTemplateColumns: "repeat(2, minmax(0,1fr))" }}>
        <div className="ops-card">
          <div className="label">平台覆盖率</div>
          <div className="value">{formatRatio(data.coverage)}</div>
        </div>
        <div className="ops-card">
          <div className="label">增强级别库数</div>
          <div className="ops-row" style={{ flexWrap: "wrap", marginTop: 10 }}>
            {data.levels.map((row) => (
              <span key={row.level}>
                L{row.level} {formatCount(row.kbs)}
              </span>
            ))}
          </div>
        </div>
      </div>
      <p className="ops-muted" style={{ margin: "12px 0" }}>
        {data.note}
      </p>
      <article className="ops-panel">
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                {["租户", "库", "级别", "覆盖", "排队", "运行", "失败", "待补算", "最近模型"].map((head) => (
                  <th key={head}>{head}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.items.map((row) => (
                <tr key={String(row.kbId)}>
                  <td>
                    <CopyId id={String(row.orgId)} />
                  </td>
                  <td>
                    <Link href={`/tenants/${row.orgId}/kbs/${row.kbId}?${params.toString()}`}>{String(row.kbId).slice(0, 8)}</Link>
                    <CopyId id={String(row.kbId)} />
                  </td>
                  <td>{String(row.coverageLabel ?? `L${row.contextLevel}`)}</td>
                  <td>{row.coverage == null ? "—" : formatRatio(row.coverage as number)}</td>
                  <td className="num">{formatCount(String(row.queued))}</td>
                  <td className="num">{formatCount(String(row.running))}</td>
                  <td className="num" style={{ color: Number(row.failed) > 0 ? "var(--red)" : undefined }}>
                    {Number(row.failed) > 0 ? <AlertTriangle size={14} /> : null} {formatCount(String(row.failed))}
                  </td>
                  <td className="num">{formatCount(String(row.backfill))}</td>
                  <td title={row.contextModel ? String(row.contextModel) : undefined}>{row.contextModel ? String(row.contextModel) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}

export default function ContextPage() {
  return (
    <Suspense fallback={<LoadState />}>
      <ContextInner />
    </Suspense>
  );
}

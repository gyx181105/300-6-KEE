"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle } from "lucide-react";
import { CopyId } from "@/components/CopyId";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { useOps } from "@/components/useOps";
import { formatCount, formatRatio } from "@/lib/format";
import { contextCoverage } from "@/lib/metrics";

function ContextInner() {
  const params = useSearchParams();
  const [quick, setQuick] = useState<"all" | "failed" | "backfill">("all");
  const [sortFailed, setSortFailed] = useState(false);
  const { data, error, loading, reload } = useOps<{
    coverage: number | null;
    note: string;
    levels: Array<{ level: string; kbs: string }>;
    items: Array<Record<string, string | number | null>>;
  }>("/api/ops/v1/context");
  const scoped = Boolean(params.get("orgId") || params.get("kbId"));
  const items = useMemo(() => {
    const rows = [...(data?.items ?? [])];
    const filtered =
      quick === "failed" ? rows.filter((row) => Number(row.failed) > 0) : quick === "backfill" ? rows.filter((row) => Number(row.backfill) > 0) : rows;
    if (sortFailed) filtered.sort((left, right) => Number(right.failed) - Number(left.failed));
    return filtered;
  }, [data, quick, sortFailed]);
  if (loading) return <LoadState variant="cards" />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  return (
    <div>
      <PageHeader title="增强检索" subtitle="覆盖率表示加工完成比例，不是检索准确率。" time="none" />
      <div className="ops-cards" style={{ gridTemplateColumns: "repeat(2, minmax(0,1fr))" }}>
        <div className="ops-card">
          <div className="label">{scoped ? "当前范围覆盖率" : "平台覆盖率"}</div>
          <div className="value">{data.coverage == null ? "—" : formatRatio(data.coverage)}</div>
        </div>
        <div className="ops-card">
          <div className="label">全平台各级库数</div>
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
        覆盖率按已启用库的完成数与可加工数计算，不是检索准确率。快捷筛选只影响下方清单。
      </p>
      <div className="ops-row" style={{ marginBottom: 12, flexWrap: "wrap" }}>
        {[
          ["all", "全部"],
          ["failed", "有失败"],
          ["backfill", "待补算"],
        ].map(([id, label]) => (
          <button key={id} type="button" className="ops-outline" aria-pressed={quick === id} onClick={() => setQuick(id as typeof quick)}>
            {label}
          </button>
        ))}
        <button type="button" className="ops-outline" aria-pressed={sortFailed} onClick={() => setSortFailed((value) => !value)}>
          按失败数排序
        </button>
        <span className="ops-muted">快捷筛选只影响下方清单</span>
      </div>
      <article className="ops-panel">
        {items.length === 0 ? <LoadState empty emptyHint="当前清单没有匹配的知识库。" /> : null}
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                {["用户", "库", "级别", "完成 / 可加工", "覆盖", "排队", "运行", "失败", "待补算", "最近模型"].map((head) => (
                  <th key={head}>{head}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((row) => {
                const coverage = contextCoverage({
                  ready: Number(row.ready ?? row.contextReady ?? 0),
                  eligible: Number(row.eligible ?? row.contextEligible ?? 0),
                  level: Number(row.contextLevel ?? 0),
                });
                const href = `/tenants/${row.orgId}/kbs/${row.kbId}?${new URLSearchParams({ ...Object.fromEntries(params.entries()), fromPage: "context" }).toString()}`;
                return (
                  <tr key={String(row.kbId)}>
                    <td>
                      <CopyId id={String(row.orgId)} />
                    </td>
                    <td>
                      <Link href={href}>{String(row.kbId).slice(0, 8)}</Link>
                      <CopyId id={String(row.kbId)} />
                    </td>
                    <td>{String(row.coverageLabel ?? coverage.label ?? `L${row.contextLevel}`)}</td>
                    <td>
                      {formatCount(String(row.ready ?? row.contextReady ?? "0"))} / {formatCount(String(row.eligible ?? row.contextEligible ?? "0"))}
                    </td>
                    <td>
                      {coverage.coverage == null ? (
                        "—"
                      ) : (
                        <div>
                          <div className="ops-rank">
                            <span style={{ width: `${Math.min(coverage.coverage, 1) * 100}%` }} />
                          </div>
                          {formatRatio(coverage.coverage)}
                        </div>
                      )}
                    </td>
                    <td className="num">{formatCount(String(row.queued))}</td>
                    <td className="num">{formatCount(String(row.running))}</td>
                    <td className="num" style={{ color: Number(row.failed) > 0 ? "var(--red)" : undefined }}>
                      {Number(row.failed) > 0 ? <AlertTriangle size={14} /> : null} {formatCount(String(row.failed))}
                    </td>
                    <td className="num">{formatCount(String(row.backfill))}</td>
                    <td title={row.contextModel ? String(row.contextModel) : undefined}>{row.contextModel ? String(row.contextModel) : "—"}</td>
                  </tr>
                );
              })}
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

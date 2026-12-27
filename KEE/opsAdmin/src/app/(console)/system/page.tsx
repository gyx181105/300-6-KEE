"use client";

import { Suspense } from "react";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { useOps } from "@/components/useOps";
import { formatCount } from "@/lib/format";

function SystemInner() {
  const { data, error, loading, reload } = useOps<{
    database: string;
    migrationVersion: string | null;
    refresh: Array<Record<string, unknown>>;
    unmeasuredDocuments: string;
    unknownModelCalls: string;
  }>("/api/ops/v1/system");
  if (loading) return <LoadState />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  return (
    <div>
      <PageHeader title="系统状态" subtitle="当前快照。刷新只重新读取状态。" />
      <div className="ops-cards">
        <div className="ops-card">
          <div className="label">数据库</div>
          <div className="value" style={{ fontSize: 22 }}>
            {data.database || "未取得"}
          </div>
        </div>
        <div className="ops-card">
          <div className="label">迁移版本</div>
          <div className="value" style={{ fontSize: 22 }}>
            {data.migrationVersion ?? "—"}
          </div>
        </div>
        <div className="ops-card">
          <div className="label">未计量文档</div>
          <div className="value">{formatCount(data.unmeasuredDocuments)}</div>
        </div>
        <div className="ops-card">
          <div className="label">未知模型用量</div>
          <div className="value">{formatCount(data.unknownModelCalls)}</div>
        </div>
      </div>
      <article className="ops-panel" style={{ marginTop: 17 }}>
        <h2 className="ops-h2">刷新记录</h2>
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>对象</th>
                <th>最近状态</th>
                <th>上次成功</th>
                <th className="num">耗时 ms</th>
                <th>过期</th>
              </tr>
            </thead>
            <tbody>
              {data.refresh.map((row) => (
                <tr key={String(row.object_name)}>
                  <td>{String(row.object_name)}</td>
                  <td>{String(row.last_status)}</td>
                  <td>{row.last_success_at ? String(row.last_success_at) : "暂无成功记录"}</td>
                  <td className="num">{row.last_duration_ms == null ? "—" : String(row.last_duration_ms)}</td>
                  <td>{row.stale ? "已过期" : "有效"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
}

export default function SystemPage() {
  return (
    <Suspense fallback={<LoadState />}>
      <SystemInner />
    </Suspense>
  );
}

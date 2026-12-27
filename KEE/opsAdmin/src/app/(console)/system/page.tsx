"use client";

import { Suspense } from "react";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { useOps } from "@/components/useOps";
import { formatCount, formatStamp } from "@/lib/format";

const OBJECT_LABELS: Record<string, string> = {
  overview: "运营概览",
  tenants: "租户快照",
  assets: "知识资产",
  usage: "使用分析",
  resources: "套餐配额",
  context: "增强检索",
};

function statusText(value: unknown) {
  const raw = String(value ?? "");
  if (!raw) return "未知";
  if (raw === "ok" || raw === "success") return "成功";
  if (raw === "error" || raw === "failed") return "失败";
  return raw;
}

function SystemInner() {
  const { data, error, loading, reload } = useOps<{
    database: string;
    migrationVersion: string | null;
    refresh: Array<Record<string, unknown>>;
    unmeasuredDocuments: string;
    unknownModelCalls: string;
  }>("/api/ops/v1/system");
  if (loading) return <LoadState variant="cards" />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  const rows = [...data.refresh].sort((left, right) => {
    const score = (row: Record<string, unknown>) => (statusText(row.last_status) === "失败" ? 0 : row.stale ? 1 : 2);
    return score(left) - score(right);
  });
  const latest = new Map<string, Record<string, unknown>>();
  for (const row of data.refresh) {
    const key = String(row.object_name);
    const prev = latest.get(key);
    if (!prev || String(row.last_success_at ?? "") > String(prev.last_success_at ?? "")) latest.set(key, row);
  }
  const dbOk = data.database === "ok" || data.database === "readable";
  return (
    <div>
      <PageHeader
        title="系统状态"
        subtitle="当前快照。重新读取不会执行后台任务。"
        time="none"
        hideRefresh
        actions={
          <button type="button" className="ops-outline" onClick={reload}>
            重新读取
          </button>
        }
      />
      <div className="ops-cards">
        <div className="ops-card">
          <div className="label">数据库</div>
          <div className="value" style={{ fontSize: 22 }}>
            {dbOk ? "数据库可读取" : "状态未知"}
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
        {rows.length === 0 ? <LoadState empty emptyHint="暂无刷新记录。" /> : null}
        <div className="ops-table-wrap">
          <table className="ops-table">
            <thead>
              <tr>
                <th>对象</th>
                <th>最近状态</th>
                <th>上次成功</th>
                <th className="num">耗时</th>
                <th>新鲜度</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={String(row.object_name)}>
                  <td>
                    {OBJECT_LABELS[String(row.object_name)] ?? String(row.object_name)}
                    <div className="ops-muted">{String(row.object_name)}</div>
                  </td>
                  <td>{statusText(row.last_status)}</td>
                  <td>{row.last_success_at ? formatStamp(String(row.last_success_at)) : "暂无成功记录"}</td>
                  <td className="num">{row.last_duration_ms == null ? "—" : `${String(row.last_duration_ms)} ms`}</td>
                  <td>{row.stale ? "已过期" : "未过期"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </article>
      <article className="ops-panel" style={{ marginTop: 17 }}>
        <h2 className="ops-h2">各任务最近成功</h2>
        <ul>
          {[...latest.values()]
            .sort((left, right) => String(right.last_success_at ?? "").localeCompare(String(left.last_success_at ?? "")))
            .map((row) => (
              <li key={String(row.object_name)}>
                {OBJECT_LABELS[String(row.object_name)] ?? String(row.object_name)} ·{" "}
                {row.last_success_at ? formatStamp(String(row.last_success_at)) : "暂无成功记录"}
              </li>
            ))}
        </ul>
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

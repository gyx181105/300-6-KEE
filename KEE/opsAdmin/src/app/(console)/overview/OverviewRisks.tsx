"use client";

import Link from "next/link";
import type { ReadonlyURLSearchParams } from "next/navigation";
import { useState } from "react";
import { QuotaBar } from "@/components/QuotaBar";
import { StatusBadge } from "@/components/StatusBadge";
import { formatBytes, formatCount, resourceLabel, shortId } from "@/lib/format";
import { hrefFor } from "@/lib/nav";
import type { OverviewRisk } from "./types";

export function OverviewRisks({ risks, params }: { risks: OverviewRisk[]; params: ReadonlyURLSearchParams }) {
  const [expand, setExpand] = useState(false);
  const shown = expand ? risks : risks.slice(0, 4);

  return (
    <article className="ops-panel">
      <div className="ops-pair">
        <h2 className="ops-h2">配额预警</h2>
        <Link className="ops-muted" href={hrefFor("/resources", params)}>
          查看风险清单
        </Link>
      </div>
      {risks.length === 0 ? (
        <div className="ops-muted" style={{ marginTop: 12 }}>
          当前没有额度风险
        </div>
      ) : null}
      <div className="ops-table-wrap" style={{ marginTop: 12 }}>
        <table className="ops-table">
          <thead>
            <tr>
              <th>用户</th>
              <th>资源</th>
              <th className="num">已用</th>
              <th>使用率</th>
              <th>状态</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={`${row.orgId}-${row.resource}`}>
                <td>
                  <Link href={`/tenants/${row.orgId}?${params.toString()}`}>{shortId(row.orgId)}</Link>
                </td>
                <td>{resourceLabel(row.resource)}</td>
                <td className="num">{row.resource === "storage" ? formatBytes(row.used) : formatCount(row.used)}</td>
                <td>
                  <QuotaBar
                    limit={row.limit}
                    used={row.used}
                    color={row.risk === "warn" ? "var(--warning)" : row.risk === "high" ? "#c56a12" : "var(--red)"}
                  />
                </td>
                <td>
                  <StatusBadge status={row.risk} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {risks.length > 4 ? (
        <button type="button" className="ops-outline" style={{ marginTop: 12 }} onClick={() => setExpand((value) => !value)}>
          {expand ? "收起" : `展开其余 ${Math.min(risks.length, 10) - 4} 条`}
        </button>
      ) : null}
    </article>
  );
}

"use client";

import Link from "next/link";
import type { ReadonlyURLSearchParams } from "next/navigation";
import { FileText, HardDrive } from "lucide-react";
import { dash, formatBytes, formatCount, formatStamp } from "@/lib/format";
import { hrefFor } from "@/lib/nav";
import type { OverviewSnapshots } from "./types";

export function OverviewAssets({
  snapshots,
  params,
  asOf,
}: {
  snapshots: OverviewSnapshots;
  params: ReadonlyURLSearchParams;
  asOf: string;
}) {
  return (
    <article className="ops-panel">
      <div className="ops-pair">
        <h2 className="ops-h2">知识资产</h2>
        <span className="ops-muted">当前快照</span>
      </div>
      <Link href={hrefFor("/assets", params)} className="ops-pair" style={{ padding: "18px 0", borderBottom: "1px solid var(--line)" }}>
        <div className="ops-row">
          <FileText size={18} strokeWidth={1.75} />
          <div>
            <div className="ops-muted">原文 Tokens</div>
            <strong style={{ fontSize: 25 }}>{dash(snapshots.sourceTokens ? formatCount(snapshots.sourceTokens) : snapshots.sourceTokens)}</strong>
            {snapshots.sourceTokenWarning ? <div className="ops-muted">部分文档未计量，数值为下界</div> : null}
            <div className="ops-muted">截至 {asOf ? formatStamp(asOf) : "时间未知"}</div>
          </div>
        </div>
        <span className="ops-muted">知识资产</span>
      </Link>
      <Link href={hrefFor("/resources", params)} className="ops-pair" style={{ padding: "18px 0" }}>
        <div className="ops-row">
          <HardDrive size={18} strokeWidth={1.75} />
          <div>
            <div className="ops-muted">计费存储</div>
            <strong style={{ fontSize: 25 }}>{formatBytes(snapshots.billedStorage)}</strong>
            <div className="ops-muted">
              截至 {formatStamp(snapshots.spaceAsOf)}
              {snapshots.spaceStale ? " · 数据已过期" : ""}
            </div>
          </div>
        </div>
        <span className="ops-muted">套餐与配额</span>
      </Link>
    </article>
  );
}

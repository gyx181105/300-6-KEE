"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { useOps } from "@/components/useOps";
import { isTodayRange } from "@/lib/dates";
import { formatStamp } from "@/lib/format";
import { OverviewAssets } from "./OverviewAssets";
import { OverviewCards } from "./OverviewCards";
import { OverviewDistribution } from "./OverviewDistribution";
import { OverviewRegistration } from "./OverviewRegistration";
import { OverviewRisks } from "./OverviewRisks";
import { OverviewTrends } from "./OverviewTrends";
import type { Overview } from "./types";

function OverviewInner() {
  const params = useSearchParams();
  const { data, meta, error, loading, reload } = useOps<Overview>("/api/ops/v1/overview");

  if (loading) return <LoadState variant="cards" />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;

  const from = String(meta?.from ?? params.get("from") ?? "");
  const to = String(meta?.to ?? params.get("to") ?? "");
  const asOf = String(meta?.asOf ?? data.snapshots.spaceAsOf ?? "");
  const range = { from, to, asOf };

  return (
    <div>
      <PageHeader
        title="运营概览"
        subtitle={`${isTodayRange(from, to) ? `今日 ${from} · 按小时` : `${from} 至 ${to}`} · 用户总量为当前快照，新增与活跃取区间${data.snapshots.todayIncomplete ? " · 今日数据尚未完整" : ""}${data.snapshots.spaceStale ? ` · 空间快照截至 ${formatStamp(data.snapshots.spaceAsOf)}，数据已过期` : ""}`}
      />
      <OverviewCards data={data} params={params} range={range} />
      <OverviewTrends series={data.series} from={from} to={to} />
      <OverviewRegistration userSeries={data.userSeries ?? []} from={from} to={to} />
      <OverviewDistribution applications={data.applications} params={params} />
      <div className="ops-grid">
        <OverviewRisks risks={data.risks} params={params} />
        <OverviewAssets snapshots={data.snapshots} params={params} asOf={asOf} />
      </div>
    </div>
  );
}

export default function OverviewPage() {
  return (
    <Suspense fallback={<LoadState variant="cards" />}>
      <OverviewInner />
    </Suspense>
  );
}

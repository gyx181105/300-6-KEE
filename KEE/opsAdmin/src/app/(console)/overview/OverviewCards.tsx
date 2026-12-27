"use client";

import { Binary, Building2, Cpu, Search, Users } from "lucide-react";
import { useMemo } from "react";
import type { ReadonlyURLSearchParams } from "next/navigation";
import { MetricHelp } from "@/components/MetricHelp";
import { StatCard } from "@/components/StatCard";
import { plotSeries, seriesHasGap, sparkValues } from "@/lib/chart";
import { addDecimalStrings, sumSeriesField } from "@/lib/counts";
import { elapsedSeries } from "@/lib/dates";
import { formatCount, formatRatio } from "@/lib/format";
import { hrefFor } from "@/lib/nav";
import type { Overview } from "./types";

export function OverviewCards({
  data,
  params,
  range,
}: {
  data: Overview;
  params: ReadonlyURLSearchParams;
  range: { from: string; to: string; asOf: string };
}) {
  const counted = useMemo(() => elapsedSeries(data.series), [data.series]);
  const searches = useMemo(() => sumSeriesField(counted, "searches"), [counted]);
  const models = useMemo(() => sumSeriesField(counted, "model_calls", "modelCalls"), [counted]);
  const inputTokens = useMemo(() => sumSeriesField(counted, "input_tokens", "inputTokens"), [counted]);
  const outputTokens = useMemo(() => sumSeriesField(counted, "output_tokens", "outputTokens"), [counted]);
  const plotted = useMemo(() => plotSeries(data.series, ["searches", "modelCalls"]), [data.series]);
  const tokenPlotted = useMemo(() => plotSeries(data.series, ["inputTokens", "outputTokens"]), [data.series]);
  const searchSpark = seriesHasGap(plotted, ["searches"]) ? undefined : sparkValues(plotted, "searchesPlot");
  const modelSpark = seriesHasGap(plotted, ["modelCalls"]) ? undefined : sparkValues(plotted, "modelPlot");
  const tokensIncomplete = Boolean(inputTokens.incomplete || outputTokens.incomplete);
  const tokenTotal =
    inputTokens.total != null && outputTokens.total != null
      ? addDecimalStrings(inputTokens.total, outputTokens.total)
      : null;
  const tokenSpark = seriesHasGap(tokenPlotted, ["inputTokens", "outputTokens"])
    ? undefined
    : tokenPlotted.map((row) => {
        const input = typeof row.inputTokensPlot === "number" ? row.inputTokensPlot : Number.NaN;
        const output = typeof row.outputTokensPlot === "number" ? row.outputTokensPlot : Number.NaN;
        return Number.isFinite(input) && Number.isFinite(output) ? input + output : Number.NaN;
      });

  return (
    <div className="ops-cards ops-overview-cards">
      <StatCard
        label="用户总数"
        value={formatCount(data.snapshots.tenants)}
        hint={`区间新增 ${formatCount(data.snapshots.newTenants)} · 当前快照`}
        icon={<Building2 size={16} strokeWidth={1.75} />}
        href={hrefFor("/tenants", params)}
      />
      <div className="ops-card">
        <div className="label">
          <Users size={16} strokeWidth={1.75} />
          <span>活跃用户</span>
          <MetricHelp id="activeTenants" range={range} />
        </div>
        <div className="value">{formatCount(data.snapshots.activeTenants)}</div>
        <div className="ops-muted">活跃率 {formatRatio(data.snapshots.activeRate)} · 资源活跃</div>
      </div>
      <StatCard
        label={searches.incomplete ? "本月检索" : "区间检索"}
        value={formatCount(searches.incomplete ? data.snapshots.monthSearches : searches.total)}
        hint={
          searches.incomplete
            ? `区间暂无完整计量，仅展示本月已使用 ${formatCount(data.snapshots.monthSearches)}`
            : `本月已使用 ${formatCount(data.snapshots.monthSearches)}`
        }
        icon={<Search size={16} strokeWidth={1.75} />}
        href={hrefFor("/usage", params, { channel: "search" })}
        spark={searchSpark}
      />
      <StatCard
        label="模型调用"
        value={models.total == null ? "—" : formatCount(models.total)}
        hint={
          models.total == null
            ? "部分时段暂无计量数据"
            : models.incomplete
              ? "已合计有计量的时段，不与检索加总"
              : "区间次数，不与检索加总"
        }
        icon={<Cpu size={16} strokeWidth={1.75} />}
        href={hrefFor("/usage", params, { channel: "model" })}
        spark={modelSpark}
      />
      <StatCard
        label="Token 调用"
        value={tokenTotal == null ? "—" : formatCount(tokenTotal)}
        hint={
          tokenTotal == null
            ? "部分时段暂无计量数据"
            : tokensIncomplete
              ? `已合计有计量的时段 · 输入 ${formatCount(inputTokens.total)} · 输出 ${formatCount(outputTokens.total)}`
              : `输入 ${formatCount(inputTokens.total)} · 输出 ${formatCount(outputTokens.total)}`
        }
        icon={<Binary size={16} strokeWidth={1.75} />}
        href={hrefFor("/usage", params, { channel: "model" })}
        spark={tokenSpark}
      />
    </div>
  );
}

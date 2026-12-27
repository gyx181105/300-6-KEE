"use client";

import { TrendChart } from "@/components/TrendChart";
import { isTodayRange } from "@/lib/dates";

export function OverviewTrends({
  series,
  from,
  to,
}: {
  series: Array<Record<string, string | null>>;
  from: string;
  to: string;
}) {
  const today = isTodayRange(from, to);
  return (
    <div className="ops-grid ops-trend-pair">
      <article className="ops-panel">
        <div className="ops-pair">
          <h2 className="ops-h2">调用次数</h2>
          <span className="ops-muted">{today ? "今日 24 小时 · 单位：次" : "单位：次 · 同一坐标"}</span>
        </div>
        <TrendChart data={series} />
      </article>
      <article className="ops-panel">
        <div className="ops-pair">
          <h2 className="ops-h2">Token</h2>
          <span className="ops-muted">{today ? "今日 24 小时 · 单位：已知 Tokens" : "单位：已知 Tokens · 同一坐标"}</span>
        </div>
        <TrendChart
          data={series}
          unit="Tokens"
          series={[
            { key: "inputTokens", name: "输入 Tokens" },
            { key: "outputTokens", name: "输出 Tokens" },
          ]}
        />
      </article>
    </div>
  );
}

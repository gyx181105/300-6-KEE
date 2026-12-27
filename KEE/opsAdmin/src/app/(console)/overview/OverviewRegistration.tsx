"use client";

import { TrendChart } from "@/components/TrendChart";
import { isTodayRange } from "@/lib/dates";

export function OverviewRegistration({
  userSeries,
  from,
  to,
}: {
  userSeries: Array<Record<string, string | null>>;
  from: string;
  to: string;
}) {
  return (
    <div className="ops-grid ops-grid-single">
      <article className="ops-panel">
        <div className="ops-pair">
          <h2 className="ops-h2">用户注册</h2>
          <span className="ops-muted">{isTodayRange(from, to) ? "今日 24 小时 · 单位：个" : "按注册时间 · 单位：个"}</span>
        </div>
        <TrendChart data={userSeries} unit="个" gapLabel="" series={[{ key: "newUsers", name: "新增用户" }]} />
      </article>
    </div>
  );
}

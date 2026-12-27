"use client";

import { useEffect, useId, useMemo, useState } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { plotSeries, seriesHasGap } from "@/lib/chart";
import { formatCount } from "@/lib/format";

type SeriesKey = { key: string; name: string };

function shortBucket(bucket: string, withYear: boolean) {
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(bucket)) return bucket.slice(11);
  if (!/^\d{4}-\d{2}-\d{2}/.test(bucket)) return bucket;
  return withYear ? bucket.slice(0, 10) : bucket.slice(5, 10);
}

export function TrendChart({
  data,
  series,
  unit = "次",
  gapLabel = "部分时段暂无计量数据",
}: {
  data: Array<Record<string, string | null>>;
  series?: SeriesKey[];
  unit?: string;
  gapLabel?: string;
}) {
  const keys = useMemo(
    () =>
      series ?? [
        { key: "searches", name: "检索次数" },
        { key: "modelCalls", name: "模型调用" },
      ],
    [series],
  );
  const gradientId = useId().replace(/:/g, "");
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [table, setTable] = useState(false);
  const [narrow, setNarrow] = useState(false);
  const rows = useMemo(() => plotSeries(data, keys.map((item) => item.key)), [data, keys]);
  const hasGap = seriesHasGap(rows, keys.filter((item) => !hidden[item.key]).map((item) => item.key));
  const visibleCount = keys.filter((item) => !hidden[item.key]).length;
  const years = new Set(rows.map((row) => String(row.bucket).slice(0, 4)));
  const withYear = years.size > 1;
  const tickTarget = narrow ? 4 : 7;
  const tickStep = rows.length > tickTarget ? Math.ceil(rows.length / tickTarget) : 1;

  useEffect(() => {
    const media = window.matchMedia("(max-width: 520px)");
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  if (rows.length === 0) {
    return <div className="ops-muted">当前范围无趋势数据</div>;
  }

  return (
    <div>
      {hasGap && gapLabel ? <div className="ops-muted" style={{ marginBottom: 8 }}>{gapLabel}</div> : null}
      <div className="ops-chart">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows}>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--red)" stopOpacity={0.17} />
                <stop offset="100%" stopColor="var(--red)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="bucket"
              interval={tickStep - 1}
              tickFormatter={(value) => shortBucket(String(value), withYear)}
              tick={{ fill: "var(--mut)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              domain={[0, "auto"]}
              allowDecimals={false}
              width={unit.length > 1 ? 52 : 36}
              tick={{ fill: "var(--mut)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{ background: "var(--bg)", border: "1px solid var(--line)", borderRadius: 8 }}
              formatter={(_value, name, item) => {
                const dataKey = String(item?.dataKey ?? "");
                const key = dataKey === "modelPlot" ? "modelCalls" : dataKey.replace(/Plot$/, "");
                return [formatCount(item?.payload?.[key] == null ? null : String(item.payload[key])), name];
              }}
              labelFormatter={(label) => String(label)}
            />
            {keys.map((item, index) => {
              if (hidden[item.key]) return null;
              const plotKey = item.key === "searches" ? "searchesPlot" : item.key === "modelCalls" ? "modelPlot" : `${item.key}Plot`;
              const lastIndex = [...rows].reverse().findIndex((row) => row[plotKey] != null);
              const showDot = rows.length === 1 || lastIndex === 0;
              if (index === 0) {
                return (
                  <Area
                    key={item.key}
                    type="monotone"
                    dataKey={plotKey}
                    name={item.name}
                    stroke="var(--red)"
                    strokeWidth={2.3}
                    fill={`url(#${gradientId})`}
                    connectNulls={false}
                    dot={showDot}
                    isAnimationActive={false}
                  />
                );
              }
              return (
                <Line
                  key={item.key}
                  type="monotone"
                  dataKey={plotKey}
                  name={item.name}
                  stroke="var(--gray)"
                  strokeWidth={1.8}
                  strokeDasharray="4 4"
                  connectNulls={false}
                  dot={showDot}
                  isAnimationActive={false}
                />
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="ops-row ops-legend">
        {keys.map((item, index) => (
          <button
            key={item.key}
            type="button"
            className="ops-legend-btn"
            aria-pressed={!hidden[item.key]}
            onClick={() =>
              setHidden((prev) => {
                const next = { ...prev, [item.key]: !prev[item.key] };
                return keys.filter((entry) => !next[entry.key]).length === 0 ? prev : next;
              })
            }
          >
            <i className={index === 0 ? "solid" : "dash"} />
            {item.name}
          </button>
        ))}
        <button type="button" className="ops-muted ops-text-btn" onClick={() => setTable((value) => !value)}>
          {table ? "隐藏数据表" : "查看数据表"}
        </button>
        <span className="sr-only">当前显示 {visibleCount} 条序列</span>
      </div>
      {table ? (
        <div className="ops-table-wrap" style={{ marginTop: 8 }}>
          <table className="ops-table">
            <thead>
              <tr>
                <th>统计时段</th>
                {keys.map((item) => (
                  <th key={item.key} className="num">
                    {item.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={String(row.bucket)}>
                  <td>{row.bucket}</td>
                  {keys.map((item) => (
                    <td key={item.key} className="num">
                      {formatCount(row[item.key] == null ? null : String(row[item.key]))}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}

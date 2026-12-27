"use client";

import { useMemo, useState } from "react";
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
import { formatCount } from "@/lib/format";

type SeriesKey = { key: string; name: string };

function numeric(value: string | null | undefined) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function TrendChart({
  data,
  series,
}: {
  data: Array<Record<string, string | null>>;
  series?: SeriesKey[];
}) {
  const keys = series ?? [
    { key: "searches", name: "检索次数" },
    { key: "modelCalls", name: "模型调用" },
  ];
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [table, setTable] = useState(false);
  const rows = useMemo(() => {
    return data.map((point) => {
      const modelCalls = point.modelCalls ?? point.model_calls ?? (point.coverage === "zero" ? "0" : null);
      return {
        bucket: point.bucket,
        coverage: point.coverage,
        searches: point.searches,
        modelCalls,
        searchesPlot: numeric(point.searches),
        modelPlot: numeric(modelCalls),
      };
    });
  }, [data]);
  const hasGap = rows.some((row) => row.coverage === "none" || row.searches == null || row.modelCalls == null);
  const visibleCount = keys.filter((item) => !hidden[item.key]).length;
  const tickStep = rows.length > 14 ? Math.ceil(rows.length / 7) : 1;

  if (rows.length === 0) {
    return <div className="ops-muted">当前范围无趋势数据</div>;
  }

  return (
    <div>
      {hasGap ? <div className="ops-muted" style={{ marginBottom: 8 }}>序列含计量缺失区间，缺失点未补零。</div> : null}
      <div style={{ height: 236 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows}>
            <CartesianGrid stroke="var(--line)" vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="bucket"
              interval={tickStep - 1}
              tick={{ fill: "var(--mut)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              yAxisId="left"
              tick={{ fill: "var(--mut)", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              label={{ value: "次", position: "insideTopLeft", fill: "var(--mut)", fontSize: 11 }}
            />
            {keys.some((item) => item.key === "modelCalls" || item.key === "model_calls") ? (
              <YAxis yAxisId="right" orientation="right" tick={{ fill: "var(--mut)", fontSize: 11 }} axisLine={false} tickLine={false} />
            ) : null}
            <Tooltip
              contentStyle={{ background: "var(--bg)", border: "1px solid var(--line)", borderRadius: 8 }}
              formatter={(value, name, item) => {
                const exact = item?.payload?.[String(name) === "模型调用" ? "modelCalls" : "searches"];
                return [formatCount(String(exact ?? value ?? "—")), name];
              }}
            />
            {keys.map((item) => {
              if (hidden[item.key]) return null;
              const searches = item.key === "searches";
              if (searches) {
                return (
                  <Area
                    key={item.key}
                    yAxisId="left"
                    type="monotone"
                    dataKey="searchesPlot"
                    name={item.name}
                    stroke="var(--red)"
                    strokeWidth={2.3}
                    fill="color-mix(in srgb, var(--red) 17%, transparent)"
                    connectNulls={false}
                    dot={rows.length === 1}
                    isAnimationActive={false}
                  />
                );
              }
              return (
                <Line
                  key={item.key}
                  yAxisId={keys.some((entry) => entry.key === "searches") ? "right" : "left"}
                  type="monotone"
                  dataKey={item.key === "searches" ? "searchesPlot" : "modelPlot"}
                  name={item.name}
                  stroke="var(--gray)"
                  strokeWidth={1.8}
                  strokeDasharray="4 4"
                  connectNulls={false}
                  dot={rows.length === 1}
                  isAnimationActive={false}
                />
              );
            })}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div className="ops-row" style={{ marginTop: 8, flexWrap: "wrap" }}>
        {keys.map((item) => (
          <button
            key={item.key}
            type="button"
            className="ops-muted"
            aria-pressed={!hidden[item.key]}
            style={{ background: "none", border: 0, textDecoration: hidden[item.key] ? "line-through" : "none", opacity: hidden[item.key] ? 0.42 : 1 }}
            onClick={() =>
              setHidden((prev) => {
                const next = { ...prev, [item.key]: !prev[item.key] };
                return keys.filter((entry) => !next[entry.key]).length === 0 ? prev : next;
              })
            }
          >
            {item.name}
          </button>
        ))}
        <button type="button" className="ops-muted" style={{ background: "none", border: 0 }} onClick={() => setTable((value) => !value)}>
          {table ? "隐藏数据表" : "查看数据表"}
        </button>
        <span className="sr-only">当前显示 {visibleCount} 条序列</span>
      </div>
      {table ? (
        <div className="ops-table-wrap" style={{ marginTop: 8 }}>
          <table className="ops-table">
            <thead>
              <tr>
                <th>桶</th>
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
                      {formatCount(item.key === "searches" ? row.searches : row.modelCalls)}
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

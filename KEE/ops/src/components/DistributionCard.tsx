"use client";

import { useMemo, useState } from "react";
import { formatCount } from "@/lib/format";

const COLORS = ["var(--red)", "var(--deep)", "var(--gray)", "var(--pale)"];

export function DistributionCard({
  title,
  note,
  items,
  onPick,
  extra,
}: {
  title: string;
  note?: string;
  items: Array<{ key: string; label: string; value: string }>;
  onPick?: (key: string) => void;
  extra?: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const total = useMemo(() => items.reduce((sum, item) => sum + Number(item.value || 0), 0), [items]);
  const shown = expanded || items.length <= 4 ? items : [...items.slice(0, 4), { key: "__other", label: "其他", value: String(items.slice(4).reduce((sum, item) => sum + Number(item.value || 0), 0)) }];
  const stops = shown.reduce<string[]>((acc, item, index) => {
    const share = total <= 0 ? 0 : (Number(item.value) / total) * 100;
    const from = acc.length === 0 ? 0 : Number(acc[acc.length - 1]?.split(" ")[2]?.replace("%", "") ?? 0);
    acc.push(`${COLORS[index % COLORS.length]} ${from}% ${from + share}%`);
    return acc;
  }, []);

  return (
    <article className="ops-panel">
      <div className="ops-pair">
        <h2 className="ops-h2">{title}</h2>
        {extra}
      </div>
      {note ? <p className="ops-muted" style={{ marginTop: 6 }}>{note}</p> : null}
      {total <= 0 ? (
        <div className="ops-muted" style={{ padding: "36px 0", textAlign: "center" }}>暂无分布数据</div>
      ) : (
        <>
          <div
            className="ops-ring"
            style={{
              width: 155,
              aspectRatio: "1",
              margin: "17px auto",
              display: "grid",
              placeItems: "center",
              borderRadius: "100%",
              background: `conic-gradient(${stops.join(",")})`,
            }}
          >
            <div style={{ background: "var(--bg)", borderRadius: "100%", width: "76%", aspectRatio: "1", display: "grid", placeContent: "center", textAlign: "center" }}>
              <strong style={{ fontSize: 27, letterSpacing: -1 }}>{formatCount(String(total))}</strong>
              <div className="ops-muted">租户</div>
            </div>
          </div>
          <div className="ops-key">
            {shown.map((item, index) => (
              <div key={item.key} className="ops-pair" style={{ fontSize: 12, lineHeight: 2.05 }}>
                <button type="button" className="ops-row" onClick={() => (item.key === "__other" ? setExpanded(true) : onPick?.(item.key))} style={{ background: "none", border: 0, padding: 0, textAlign: "left" }}>
                  <i style={{ width: 9, height: 9, borderRadius: 2, background: COLORS[index % COLORS.length] }} />
                  {item.label}
                </button>
                <span>{formatCount(item.value)}</span>
                <span className="ops-muted">{((Number(item.value) / total) * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </>
      )}
    </article>
  );
}

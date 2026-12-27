"use client";

import { useMemo, useState } from "react";
import { formatCount } from "@/lib/format";

const COLORS = ["var(--red)", "var(--deep)", "var(--gray)", "var(--pale)", "var(--sub)"];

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
  const sorted = useMemo(
    () => [...items].sort((left, right) => Number(right.value || 0) - Number(left.value || 0) || left.key.localeCompare(right.key)),
    [items],
  );
  const total = useMemo(() => sorted.reduce((sum, item) => sum + Number(item.value || 0), 0), [sorted]);
  const shown =
    expanded || sorted.length <= 4
      ? sorted
      : [
          ...sorted.slice(0, 4),
          { key: "__other", label: "其他", value: String(sorted.slice(4).reduce((sum, item) => sum + Number(item.value || 0), 0)) },
        ];
  const stops = shown.reduce<string[]>((acc, item, index) => {
    const share = total <= 0 ? 0 : (Number(item.value) / total) * 100;
    const from = acc.length === 0 ? 0 : Number(acc[acc.length - 1]?.split(" ")[2]?.replace("%", "") ?? 0);
    const gap = shown.length > 1 ? 0.6 : 0;
    acc.push(`${COLORS[index % COLORS.length]} ${from}% ${Math.max(from, from + share - gap)}%`);
    if (gap) acc.push(`var(--bg) ${from + share - gap}% ${from + share}%`);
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
        <div className="ops-empty-ring">
          <div className="ops-ring is-empty">
            <div>
              <strong>0</strong>
              <div className="ops-muted">暂无分布</div>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="ops-ring" style={{ background: `conic-gradient(${stops.join(",")})` }}>
            <div>
              <strong>{formatCount(String(total))}</strong>
              <div className="ops-muted">租户</div>
            </div>
          </div>
          <div className="ops-key">
            {shown.map((item, index) => {
              const clickable = item.key === "__other" || Boolean(onPick);
              const body = (
                <>
                  <i style={{ width: 9, height: 9, borderRadius: 2, background: COLORS[index % COLORS.length] }} />
                  {item.label}
                </>
              );
              return (
                <div key={item.key} className="ops-dist-row">
                  {clickable ? (
                    <button
                      type="button"
                      className="ops-row"
                      onClick={() => (item.key === "__other" ? setExpanded(true) : onPick?.(item.key))}
                    >
                      {body}
                    </button>
                  ) : (
                    <span className="ops-row">{body}</span>
                  )}
                  <span className="num">{formatCount(item.value)}</span>
                  <span className="ops-muted num">{((Number(item.value) / total) * 100).toFixed(1)}%</span>
                </div>
              );
            })}
            {expanded && sorted.length > 4 ? (
              <button type="button" className="ops-text-btn" onClick={() => setExpanded(false)}>
                收起
              </button>
            ) : null}
          </div>
        </>
      )}
    </article>
  );
}

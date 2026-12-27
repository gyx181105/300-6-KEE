"use client";

import { RefreshCw } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { defaultRange, todayIncomplete } from "@/lib/dates";
import { pageControls } from "@/lib/nav";
import { FilterBar } from "./FilterBar";

export function PageHeader({
  title,
  subtitle,
  actions,
  time,
  granularity,
  fixedHint,
  hideRefresh,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  time?: "range" | "day" | "none";
  granularity?: boolean;
  fixedHint?: string;
  hideRefresh?: boolean;
}) {
  const pathname = usePathname();
  const params = useSearchParams();
  const controls = pageControls(pathname);
  const mode = time ?? controls.time;
  const fallback = defaultRange();
  const from = params.get("from") ?? fallback.from;
  const to = params.get("to") ?? fallback.to;
  const hint =
    subtitle ??
    (mode === "none"
      ? (fixedHint ?? "当前快照 · Asia/Shanghai")
      : `${from} 至 ${to} · Asia/Shanghai${todayIncomplete(to) ? " · 今日数据尚未完整" : ""}`);
  return (
    <div className="ops-page-head">
      <div>
        <h1>{title}</h1>
        <p>{hint}</p>
      </div>
      <div className="ops-row ops-page-actions">
        <FilterBar time={mode} granularity={granularity ?? controls.granularity} />
        {hideRefresh ? null : (
          <button
            type="button"
            className="ops-icon-btn"
            aria-label="刷新"
            onClick={() => window.dispatchEvent(new Event("kee-ops-reload"))}
          >
            <RefreshCw size={16} strokeWidth={1.75} />
          </button>
        )}
        {actions}
      </div>
    </div>
  );
}

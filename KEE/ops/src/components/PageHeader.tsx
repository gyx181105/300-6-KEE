"use client";

import { RefreshCw } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { defaultRange } from "@/lib/dates";
import { FilterBar } from "./FilterBar";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  const params = useSearchParams();
  const fallback = defaultRange();
  const from = params.get("from") ?? fallback.from;
  const to = params.get("to") ?? fallback.to;
  return (
    <div className="ops-page-head">
      <div>
        <h1>{title}</h1>
        <p>{subtitle ?? `${from} 至 ${to} · Asia/Shanghai`}</p>
      </div>
      <div className="ops-row" style={{ flexWrap: "wrap", justifyContent: "flex-end" }}>
        <FilterBar />
        <button
          type="button"
          className="ops-icon-btn"
          aria-label="刷新"
          onClick={() => window.dispatchEvent(new Event("kee-ops-reload"))}
        >
          <RefreshCw size={16} strokeWidth={1.75} />
        </button>
        {actions}
      </div>
    </div>
  );
}

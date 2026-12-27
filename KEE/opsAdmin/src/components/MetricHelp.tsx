"use client";

import { HelpCircle } from "lucide-react";
import { useId, useState } from "react";
import { METRIC_HELP, metricTitle } from "@/lib/metric-help";

export function MetricHelp({
  id,
  range,
}: {
  id: string;
  range?: { from?: string; to?: string; asOf?: string };
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const help = METRIC_HELP[id];
  if (!help) return null;
  return (
    <span style={{ position: "relative" }}>
      <button
        type="button"
        className="ops-help"
        aria-label="口径说明"
        aria-expanded={open}
        aria-controls={panelId}
        title={metricTitle(id, range)}
        onClick={() => setOpen((value) => !value)}
      >
        <HelpCircle size={14} strokeWidth={1.75} />
      </button>
      {open ? (
        <span
          id={panelId}
          role="note"
          className="ops-panel"
          style={{ position: "absolute", zIndex: 8, top: 22, left: 0, width: 240, padding: 12, fontSize: 12 }}
        >
          {help.definition}
          <div className="ops-muted">来源 {help.source}</div>
        </span>
      ) : null}
    </span>
  );
}

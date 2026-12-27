"use client";

import { useState } from "react";
import { downloadExport } from "./useOps";

export function ExportButton({
  report,
  params,
  label,
}: {
  report: string;
  params: URLSearchParams;
  label: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await downloadExport(report, params);
    } catch (err) {
      setError(err instanceof Error ? err.message : "导出失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span>
      <button type="button" className="ops-outline" disabled={busy} onClick={() => void run()}>
        {busy ? "导出中" : label}
      </button>
      {error ? (
        <button type="button" className="ops-muted" style={{ color: "var(--red)", marginLeft: 8 }} onClick={() => void run()}>
          {error}，重试
        </button>
      ) : null}
    </span>
  );
}

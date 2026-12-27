"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { shortId } from "@/lib/format";

export function CopyId({ id, short = true, hideValue = false }: { id: string; short?: boolean; hideValue?: boolean }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      setState("ok");
      window.setTimeout(() => setState("idle"), 1200);
    } catch {
      setState("fail");
    }
  }

  return (
    <span className="ops-copy">
      {hideValue ? null : <span title={id}>{short ? shortId(id) : id}</span>}
      <button type="button" className="ops-icon-btn" aria-label={`复制 ${id}`} onClick={() => void copy()}>
        {state === "ok" ? <Check size={14} strokeWidth={1.75} /> : <Copy size={14} strokeWidth={1.75} />}
      </button>
      <span className="sr-only" aria-live="polite">
        {state === "ok" ? "已复制完整 ID" : state === "fail" ? "复制失败，请选中文本" : ""}
      </span>
      {state === "fail" ? (
        <input readOnly value={id} aria-label="完整 ID" className="ops-input" style={{ width: 220 }} onFocus={(event) => event.currentTarget.select()} />
      ) : null}
    </span>
  );
}

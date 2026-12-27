"use client";

import { useState } from "react";
import { shortId } from "@/lib/format";

export function CopyId({ id, short = true }: { id: string; short?: boolean }) {
  const [state, setState] = useState<"idle" | "ok" | "fail">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(id);
      setState("ok");
    } catch {
      setState("fail");
    }
  }

  return (
    <span>
      <button type="button" className="ops-muted" onClick={() => void copy()} title={id}>
        {short ? shortId(id) : id}
      </button>
      <span className="sr-only" aria-live="polite">
        {state === "ok" ? "已复制完整 ID" : state === "fail" ? "复制失败，请选中文本" : ""}
      </span>
      {state === "fail" ? (
        <input readOnly value={id} aria-label="完整 ID" className="ops-input" style={{ width: 220, marginLeft: 6 }} onFocus={(event) => event.currentTarget.select()} />
      ) : null}
    </span>
  );
}

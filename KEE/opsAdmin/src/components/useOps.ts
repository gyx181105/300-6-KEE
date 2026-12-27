"use client";

import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";

type OpsResult<T> = {
  key: string;
  data: T | null;
  meta: Record<string, unknown> | null;
  error?: string;
};

export function useOps<T>(path: string, enabled = true) {
  const params = useSearchParams();
  const search = params.toString();
  const [tick, setTick] = useState(0);
  const key = `${path}|${search}|${tick}`;
  const [result, setResult] = useState<OpsResult<T> | null>(null);

  const reload = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    const onReload = () => reload();
    window.addEventListener("kee-ops-reload", onReload);
    return () => window.removeEventListener("kee-ops-reload", onReload);
  }, [reload]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`${path}${search ? `?${search}` : ""}`, { credentials: "include" });
        const body = await response.json().catch(() => ({}));
        if (cancelled) return;
        if (response.status === 401) {
          window.location.href = "/login?reason=expired";
          return;
        }
        if (!response.ok) {
          setResult({
            key,
            data: null,
            meta: null,
            error: `${body.error?.message ?? "加载失败"}（${body.requestId ?? ""}）`,
          });
        } else {
          setResult({ key, data: body.data as T, meta: body.meta ?? null });
        }
      } catch {
        if (!cancelled) setResult({ key, data: null, meta: null, error: "网络错误，请重试" });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled, key, path, search]);

  const matched = result?.key === key ? result : null;
  return {
    data: matched?.data ?? null,
    meta: matched?.meta ?? null,
    error: matched?.error,
    loading: enabled && !matched,
    reload,
  };
}

export async function downloadExport(report: string, params: URLSearchParams) {
  const filters = Object.fromEntries(params.entries());
  const response = await fetch("/api/ops/v1/exports", {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ report, filters }),
  });
  if (response.status === 401) {
    window.location.href = "/login?reason=expired";
    throw new Error("会话已过期");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error?.message ?? "导出失败");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const disposition = response.headers.get("content-disposition") ?? "";
  const match = disposition.match(/filename="([^"]+)"/);
  link.href = url;
  link.download = match?.[1] ?? `${report}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

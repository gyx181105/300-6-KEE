"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { httpErrorMessage, withRequestId } from "@/lib/http-error";

type OpsResult<T> = {
  key: string;
  data: T | null;
  meta: Record<string, unknown> | null;
  error?: string;
  requestId?: string;
};

function isAbortError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "name" in error && (error as { name: string }).name === "AbortError";
}

export function useOps<T>(path: string, enabled = true) {
  const params = useSearchParams();
  const search = params.toString();
  const [tick, setTick] = useState(0);
  const key = `${path}|${search}|${tick}`;
  const [result, setResult] = useState<OpsResult<T> | null>(null);
  const seq = useRef(0);

  const reload = useCallback(() => setTick((value) => value + 1), []);

  useEffect(() => {
    const onReload = () => reload();
    window.addEventListener("kee-ops-reload", onReload);
    return () => window.removeEventListener("kee-ops-reload", onReload);
  }, [reload]);

  useEffect(() => {
    if (!enabled) return;
    const current = ++seq.current;
    const controller = new AbortController();
    let timedOut = false;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 20000);
    void (async () => {
      try {
        const response = await fetch(`${path}${search ? `?${search}` : ""}`, {
          credentials: "include",
          signal: controller.signal,
        });
        const body = await response.json().catch((error: unknown) => {
          if (isAbortError(error)) throw error;
          return null;
        });
        if (cancelled || current !== seq.current) return;
        if (response.status === 401) {
          window.location.href = "/login?reason=expired";
          return;
        }
        if (!response.ok || body == null) {
          const requestId = body?.requestId as string | undefined;
          setResult({
            key,
            data: null,
            meta: null,
            requestId,
            error: withRequestId(httpErrorMessage(response.status, body?.error?.message), requestId),
          });
        } else {
          setResult({ key, data: body.data as T, meta: body.meta ?? null });
        }
      } catch (error) {
        if (cancelled || current !== seq.current) return;
        if (isAbortError(error) && !timedOut) return;
        setResult({
          key,
          data: null,
          meta: null,
          error: timedOut || isAbortError(error) ? "请求超时，请重试" : "网络中断，请重试",
        });
      } finally {
        window.clearTimeout(timer);
      }
    })().catch((error: unknown) => {
      if (!isAbortError(error)) throw error;
    });
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enabled, key, path, search]);

  const matched = result?.key === key ? result : null;
  const previous = result && result.key !== key && result.key.startsWith(`${path}|`) ? result : null;
  return {
    data: matched?.data ?? (matched ? null : previous?.data ?? null),
    meta: matched?.meta ?? previous?.meta ?? null,
    error: matched?.error,
    requestId: matched?.requestId,
    loading: enabled && !matched && !previous?.data,
    refreshing: enabled && !matched && Boolean(previous?.data),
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
    throw new Error(withRequestId(httpErrorMessage(response.status, body.error?.message), body.requestId));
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

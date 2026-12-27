"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { addDays, defaultRange, dayCount, isRangeTooLong, isTodayRange, todayIncomplete } from "@/lib/dates";
import { pageControls } from "@/lib/nav";

const PRESETS = [
  { id: "today", label: "今日" },
  { id: "7", label: "近 7 天" },
  { id: "30", label: "近 30 天" },
  { id: "90", label: "近 90 天" },
] as const;

function rangeFor(id: string) {
  const today = defaultRange().to;
  if (id === "today") return { from: today, to: today };
  const days = Number(id);
  return { from: addDays(today, 1 - days), to: today };
}

export function FilterBar({
  time,
  granularity,
}: {
  time?: "range" | "day" | "none";
  granularity?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const controls = pageControls(pathname);
  const mode = time ?? controls.time;
  const showGranularity = granularity ?? controls.granularity;
  const fallback = defaultRange();
  const from = params.get("from") ?? fallback.from;
  const to = params.get("to") ?? fallback.to;
  const currentGranularity = params.get("granularity") ?? "day";
  const urlKey = `${from}|${to}`;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ key: urlKey, from, to, error: "" });
  const panel = useRef<HTMLDivElement>(null);
  if (draft.key !== urlKey) setDraft({ key: urlKey, from, to, error: "" });

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    function onPointer(event: PointerEvent) {
      if (panel.current && !panel.current.contains(event.target as Node)) setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  if (mode === "none") return null;

  function validate(nextFrom: string, nextTo: string) {
    if (!nextFrom || !nextTo) return "请填写开始和结束日期";
    if (nextFrom > nextTo) return "开始日期不能晚于结束日期";
    if (isRangeTooLong(nextFrom, nextTo)) return `区间为 ${dayCount(nextFrom, nextTo)} 天，最多 366 天`;
    return "";
  }

  function apply(next: Record<string, string>) {
    const nextFrom = next.from ?? draft.from;
    const nextTo = next.to ?? draft.to;
    const message = validate(nextFrom, nextTo);
    if (message) {
      setDraft({ key: urlKey, from: nextFrom, to: nextTo, error: message });
      return;
    }
    const search = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries({ ...next, from: nextFrom, to: nextTo })) search.set(key, value);
    if (isTodayRange(nextFrom, nextTo)) search.set("granularity", "hour");
    else if (mode === "day" || search.get("granularity") === "hour") search.set("granularity", "day");
    search.set("page", "1");
    router.push(`${pathname}?${search.toString()}`);
    setOpen(false);
  }

  const today = defaultRange().to;
  const todayOnly = isTodayRange(from, to);
  const presetActive = PRESETS.find((preset) => {
    const range = rangeFor(preset.id);
    return from === range.from && to === range.to;
  });

  return (
    <div className="ops-filter">
      <div className="ops-seg ops-filter-presets">
        {PRESETS.map((preset) => {
          const range = rangeFor(preset.id);
          const active = from === range.from && to === range.to;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={active}
              onClick={() => apply(preset.id === "today" ? { ...range, granularity: "hour" } : range)}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
      <div className="ops-date-pop" ref={panel}>
        <button type="button" className="ops-outline ops-filter-custom" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
          {presetActive ? "自定义日期" : todayOnly ? "今日" : `${from} 至 ${to}`}
        </button>
        {open ? (
          <div className="ops-date-panel" role="dialog" aria-label="选择日期区间">
            <div className="ops-row" style={{ flexWrap: "wrap" }}>
              <button type="button" className="ops-outline" onClick={() => apply({ from: today, to: today, granularity: "hour" })}>
                今日
              </button>
              <button type="button" className="ops-outline" onClick={() => apply({ from: addDays(today, -1), to: addDays(today, -1) })}>
                昨日
              </button>
            </div>
            <label>
              开始
              <input
                type="date"
                value={draft.from}
                aria-label="开始日期"
                className="ops-input"
                onChange={(event) => setDraft({ ...draft, from: event.target.value, error: "" })}
              />
            </label>
            <label>
              结束
              <input
                type="date"
                value={draft.to}
                aria-label="结束日期"
                className="ops-input"
                onChange={(event) => setDraft({ ...draft, to: event.target.value, error: "" })}
              />
            </label>
            {draft.error ? <div className="ops-filter-error">{draft.error}</div> : null}
            <div className="ops-row">
              <button type="button" className="ops-btn" onClick={() => apply({ from: draft.from, to: draft.to })}>
                应用
              </button>
              <button
                type="button"
                className="ops-outline"
                onClick={() => {
                  setDraft({ key: urlKey, from, to, error: "" });
                  setOpen(false);
                }}
              >
                取消
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {showGranularity && todayOnly ? <span className="ops-muted">按小时</span> : null}
      {showGranularity && !todayOnly ? (
        <select
          value={currentGranularity === "hour" ? "day" : currentGranularity}
          aria-label="趋势粒度"
          className="ops-select"
          onChange={(event) => apply({ granularity: event.target.value, from, to })}
        >
          <option value="day">按日</option>
          <option value="week">按周</option>
          <option value="month">按月</option>
        </select>
      ) : null}
      {todayIncomplete(to) ? <span className="ops-muted">今日数据尚未完整</span> : null}
    </div>
  );
}

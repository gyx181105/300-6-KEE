"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { defaultRange, dayCount, isRangeTooLong } from "@/lib/dates";
import { showsTimeFilter } from "@/lib/nav";

const PRESETS = [
  { id: "today", label: "今日" },
  { id: "yesterday", label: "昨日" },
  { id: "7", label: "7 日" },
  { id: "30", label: "30 日" },
  { id: "90", label: "90 日" },
] as const;

function shift(days: number) {
  const today = defaultRange().to;
  const date = new Date(`${today}T00:00:00+08:00`);
  date.setTime(date.getTime() + days * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai" }).format(date);
}

export function FilterBar() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const fallback = defaultRange();
  const from = params.get("from") ?? fallback.from;
  const to = params.get("to") ?? fallback.to;
  const granularity = params.get("granularity") ?? "day";
  const urlKey = `${from}|${to}`;
  const [draft, setDraft] = useState({ key: urlKey, from, to, error: "" });
  if (draft.key !== urlKey) {
    setDraft({ key: urlKey, from, to, error: "" });
  }

  if (!showsTimeFilter(pathname)) return null;

  function validate(nextFrom: string, nextTo: string) {
    if (!nextFrom || !nextTo) return "请填写开始和结束日期";
    if (nextFrom > nextTo) return "开始日期不能晚于结束日期";
    if (isRangeTooLong(nextFrom, nextTo)) return `区间为 ${dayCount(nextFrom, nextTo)} 天，最多 366 天`;
    return "";
  }

  function apply(next: Record<string, string>, allowInvalidDraft = false) {
    const nextFrom = next.from ?? draft.from;
    const nextTo = next.to ?? draft.to;
    const message = validate(nextFrom, nextTo);
    if (message) {
      setDraft({ key: urlKey, from: nextFrom, to: nextTo, error: message });
      if (!allowInvalidDraft) return;
      return;
    }
    const search = new URLSearchParams(params.toString());
    for (const [key, value] of Object.entries({ ...next, from: nextFrom, to: nextTo })) search.set(key, value);
    search.set("page", "1");
    router.push(`${pathname}?${search.toString()}`);
  }

  return (
    <div className="ops-row" style={{ flexWrap: "wrap" }}>
      <div className="ops-seg">
        {PRESETS.map((preset) => {
          const today = defaultRange().to;
          const range =
            preset.id === "today"
              ? { from: today, to: today }
              : preset.id === "yesterday"
                ? { from: shift(-1), to: shift(-1) }
                : { from: shift(1 - Number(preset.id)), to: today };
          const active = from === range.from && to === range.to;
          return (
            <button key={preset.id} type="button" aria-pressed={active} onClick={() => apply(range)}>
              {preset.label}
            </button>
          );
        })}
      </div>
      <input
        type="date"
        value={draft.from}
        aria-label="开始日期"
        className="ops-input"
        onChange={(event) => apply({ from: event.target.value, to: draft.to })}
      />
      <input
        type="date"
        value={draft.to}
        aria-label="结束日期"
        className="ops-input"
        onChange={(event) => apply({ from: draft.from, to: event.target.value })}
      />
      <select
        value={granularity}
        aria-label="趋势粒度"
        className="ops-select"
        onChange={(event) => apply({ granularity: event.target.value })}
      >
        <option value="day">按日</option>
        <option value="week">按周</option>
        <option value="month">按月</option>
      </select>
      {draft.error ? <span style={{ color: "var(--red)", fontSize: 12 }}>{draft.error}</span> : null}
    </div>
  );
}

import { formatRatio } from "@/lib/format";
import { quotaRatio } from "@/lib/metrics";

export function quotaText(limit: unknown, used: unknown): { label: string; ratio: number | null; width: number } {
  if (limit == null) return { label: "不限", ratio: null, width: 0 };
  if (String(limit) === "0") {
    return { label: Number(used ?? 0) > 0 ? "未开放且有占用" : "未开放", ratio: null, width: 0 };
  }
  const ratio = quotaRatio(String(limit), String(used ?? "0"));
  const width = ratio == null || !Number.isFinite(ratio) ? 0 : Math.min(ratio, 1) * 100;
  return { label: formatRatio(ratio), ratio, width };
}

export function QuotaBar({ limit, used, color = "var(--ink)" }: { limit: unknown; used: unknown; color?: string }) {
  const text = quotaText(limit, used);
  return (
    <div className="ops-row">
      {text.ratio != null && Number.isFinite(text.ratio) ? (
        <span className="ops-bar" aria-hidden="true">
          <span style={{ width: `${text.width}%`, background: color }} />
        </span>
      ) : null}
      <span className="ops-muted">{text.label}</span>
    </div>
  );
}

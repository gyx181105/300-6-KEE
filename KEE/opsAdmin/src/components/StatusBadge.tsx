import { riskColor, riskLabel, statusLabel } from "@/lib/format";

export function StatusBadge({ status }: { status: string }) {
  const color =
    status === "normal" || status === "unlimited"
      ? "var(--sub)"
      : status === "disabled" || status === "suspended"
        ? "var(--red)"
        : riskColor(status);
  const label = ["warn", "high", "reached", "closed", "closed_with_usage", "unlimited"].includes(status)
    ? riskLabel(status)
    : statusLabel(status);
  return (
    <span className="ops-badge" style={{ color }}>
      {label}
    </span>
  );
}

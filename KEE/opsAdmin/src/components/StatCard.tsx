import type { ReactNode } from "react";
import { Sparkline } from "./Sparkline";

export function StatCard({
  label,
  value,
  hint,
  icon,
  extra,
  href,
  spark,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: ReactNode;
  extra?: ReactNode;
  href?: string;
  spark?: number[];
}) {
  const inner = (
    <>
      <div className="label">
        {icon}
        <span>{label}</span>
      </div>
      <div className="ops-stat-main">
        <div className="value">{value}</div>
        {spark ? <Sparkline values={spark} /> : null}
      </div>
      {hint ? <div className="ops-muted">{hint}</div> : null}
      {extra}
    </>
  );
  if (href) {
    return (
      <a className="ops-card" href={href}>
        {inner}
      </a>
    );
  }
  return <div className="ops-card">{inner}</div>;
}

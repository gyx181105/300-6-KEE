import type { ReactNode } from "react";

export function StatCard({
  label,
  value,
  hint,
  icon,
  extra,
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: ReactNode;
  extra?: ReactNode;
  href?: string;
}) {
  const inner = (
    <>
      <div className="label">
        {icon}
        <span>{label}</span>
      </div>
      <div className="value">{value}</div>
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

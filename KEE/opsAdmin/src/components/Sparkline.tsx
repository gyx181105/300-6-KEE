export function Sparkline({ values }: { values: number[] }) {
  const known = values.filter((value) => Number.isFinite(value));
  if (known.length === 0) return null;
  const max = Math.max(...known, 1);
  const width = 96;
  const height = 38;
  const step = values.length <= 1 ? width : width / (values.length - 1);
  const points = values
    .map((value, index) => {
      if (!Number.isFinite(value)) return null;
      const x = index * step;
      const y = height - (value / max) * (height - 4) - 2;
      return `${x},${y}`;
    })
    .filter(Boolean)
    .join(" ");
  return (
    <svg className="ops-spark" width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      <polyline fill="none" stroke="var(--red)" strokeWidth="1.8" points={points} />
    </svg>
  );
}

import { useState, type ReactNode } from "react";
import { type Forecast, type RiskRow, type RocPoint, kaplanMeier, rocArea, validForecast } from "./statistics";

const fmt = (n: number) => Number(n.toPrecision(5)).toString();
const pct = (n: number) => fmt(100 * n) + "%";
type Options = { zh?: boolean; axis: string };
type Point = { x: number; y: number; label: string; detail: ReactNode; censor?: boolean };

function Plot({ points, mode, axis, zh, bounds, bands, summary }: Options & {
  points: Point[];
  mode: "km" | "roc" | "fan";
  bounds: [number, number, number, number];
  bands?: number[][];
  summary: ReactNode;
}) {
  const [selected, select] = useState<number>();
  const active = selected !== undefined && selected < points.length ? selected : points.length - 1;
  const [xmin, xmax, ymin, ymax] = bounds;
  const x = (v: number) => 76 + 428 * (v - xmin) / (xmax - xmin);
  const y = (v: number) => 224 - 200 * (v - ymin) / (ymax - ymin || 1);
  const ticks = [0, .25, .5, .75, 1];
  const path = points.map((p, i) => mode === "km" ? "H" + x(p.x) + "V" + y(p.y) :
    (i ? "L" : "M") + x(p.x) + "," + y(p.y)).join(" ");
  return <div className={"mvk mvk-curve mvk-" + mode}>
    <div className="mvk-split"><strong>{summary}</strong><small>{axis}</small></div>
    <svg viewBox="0 0 536 262" role="img" aria-label={axis}>
      {ticks.map(t => {
        const v = ymin + (ymax - ymin) * t;
        return <g key={t}>
          <path d={"M76 " + y(v) + "H504"} stroke="var(--mvk-rule)" />
          <text x="68" y={y(v) + 4} textAnchor="end">{mode === "km" ? pct(v) : fmt(v)}</text>
          {mode !== "fan" && <text x={x(xmax * t)} y="248" textAnchor="middle">{fmt(xmax * t)}</text>}
        </g>;
      })}
      {mode === "fan" && <>
        <text x="76" y="248">{points[0].label}</text>
        <text x="504" y="248" textAnchor="end">{points[points.length - 1].label}</text>
      </>}
      {mode === "roc" && <path d="M76 224L504 24" stroke="currentColor" strokeDasharray="5 5" opacity=".35" />}
      {bands?.map((band, j) => <polygon key={j} fill="currentColor" opacity=".14"
        points={band.map((v, i) => x(points[i < points.length ? i : band.length - 1 - i].x) + "," + y(v)).join(" ")} />)}
      <path d={(mode === "km" ? "M76 24 " : "") + path} stroke="currentColor" fill="none" strokeWidth="2.5" />
      <path d={"M" + x(points[active].x) + " 24v200"} stroke="var(--mvk-focus)" opacity=".5" strokeDasharray="3 3" />
      {points.map((p, i) => <g key={i} transform={"translate(" + x(p.x) + " " + y(p.y) + ")"}
        onMouseEnter={() => select(i)} onClick={() => select(i)}>
        <circle r="8" fill="transparent" />
        <circle r={active === i ? 5 : 2.7} fill={active === i ? "var(--mvk-focus)" : "currentColor"} />
        {p.censor && <path d="M0 -8V8 M-6 0H6" stroke="currentColor" strokeWidth="2" />}
      </g>)}
    </svg>
    <div aria-live="polite" className="mvk-readout">{points[active].detail}</div>
    <input aria-label={zh ? "选择数据点" : "Select point"} type="range" min={0} max={points.length - 1}
      value={active} aria-valuetext={points[active].label} onChange={e => select(e.currentTarget.valueAsNumber)} />
  </div>;
}

export function SurvivalCurve({ rows, axis, zh = true }: Options & { rows: RiskRow[] }) {
  const data = kaplanMeier(rows);
  if (!data) return null;
  const points = data.map(p => ({
    x: p.time, y: p.survival, label: String(p.time), censor: p.censored > 0,
    detail: <>{axis} {p.time} · S(t) {pct(p.survival)} · {zh ? "在险" : "At risk"} {p.risk} · {zh ? "事件" : "Events"} {p.events} · {zh ? "删失" : "Censored"} {p.censored}</>,
  }));
  return <Plot mode="km" points={points} axis={axis} zh={zh} bounds={[0, points[points.length - 1].x, 0, 1]}
    summary={<>N = {rows[0].risk} · {zh ? "生存率 · ＋ 删失" : "Survival · + Censored"}</>} />;
}

export function RocCurve({ points, zh = true }: { points: RocPoint[]; zh?: boolean }) {
  const area = rocArea(points);
  if (area === undefined) return null;
  return <Plot mode="roc" axis={zh ? "横轴 FPR · 纵轴 TPR" : "X: FPR · Y: TPR"} zh={zh}
    summary={"AUC " + area.toFixed(4)} bounds={[0, 1, 0, 1]}
    points={points.map(p => {
      const label = "FPR " + pct(p.fpr) + " · TPR " + pct(p.tpr);
      return { x: p.fpr, y: p.tpr, label, detail: <>{label}
        {p.threshold !== undefined && (zh ? " · 阈值 ≥ " : " · Score ≥ ") + p.threshold}</> };
    })} />;
}

export function TrajectoryFan({ points, quantiles, axis, zh = true }: Options & { points: Forecast[]; quantiles: number[] }) {
  if (!validForecast(points, quantiles)) return null;
  const mid = (quantiles.length - 1) / 2;
  const min = Math.min(...points.map(p => p.values[0]));
  const max = Math.max(...points.map(p => p.values[2 * mid]));
  const pad = min === max ? Math.max(Math.abs(min) * .05, 1) : (max - min) * .06;
  const bands = quantiles.slice(0, mid).map((_, j) =>
    [...points.map(p => p.values[j]), ...points.map(p => p.values[2 * mid - j]).reverse()]);
  return <Plot mode="fan" axis={axis} zh={zh} bounds={[points[0].time, points[points.length - 1].time, min - pad, max + pad]}
    summary={"P50 · " + quantiles.slice(0, mid).map(q => "P" + q + "–P" + (100 - q)).join(" · ")}
    bands={bands} points={points.map(p => ({ x: p.time, y: p.values[mid], label: p.label,
      detail: <>{p.label} · {quantiles.map((q, j) => "P" + q + " " + p.values[j]).join(" · ")}</> }))} />;
}

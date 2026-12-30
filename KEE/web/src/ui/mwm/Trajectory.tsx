import { useState } from "react";
import { silhouette } from "../medical-visualization-kit/OrganMap";
import { organIds, organs } from "../medical-visualization-kit/organs";
import {
  metrics,
  type Metric,
  type Result,
  type parseQuestion,
} from "./question";

function fmt(n: number | null | undefined) {
  return typeof n === "number" && Number.isFinite(n)
    ? Number(n.toPrecision(4)).toString()
    : "—";
}
export function Trajectory({
  data,
  plan,
  question,
}: {
  data: Result;
  plan: ReturnType<typeof parseQuestion>;
  question: string;
}) {
  const [metric, setMetric] = useState<Metric>(plan.requested[0]);
  const [step, setStep] = useState(plan.horizon);
  const [key, name, unit, group] = metric;
  const rows = [data.history.at(-1)!, ...data.predictions];
  const values = rows.map((p) => p.features?.[key]);
  const coverage = ["90", "80"].find((level) =>
    data.predictions.every((p) => {
      const b = p.intervals?.[level]?.[key];
      const center = p.features[key];
      return (
        b &&
        Number.isFinite(b.lower) &&
        Number.isFinite(b.upper) &&
        typeof center === "number" &&
        b.lower <= center &&
        center <= b.upper
      );
    }),
  );
  const bands = coverage
    ? data.predictions.map((p) => p.intervals![coverage][key])
    : [];
  const nums = [...values, ...bands.flatMap((b) => [b.lower, b.upper])].filter(
    (x): x is number => typeof x === "number" && Number.isFinite(x),
  );
  const min = Math.min(...nums),
    max = Math.max(...nums);
  const x = (i: number) => 76 + (i * 332) / plan.horizon;
  const y = (v: number) =>
    max === min ? 100 : 174 - ((v - min) * 144) / (max - min);
  const band = bands[step - 1];
  const day = (i: number) =>
    i === 0 ? "末次访视" : "+" + i * plan.interval_days + " 天";
  function switchOrgan(label: string) {
    const m = metrics.find(
      (m) =>
        m[3] === label &&
        data.predictions.some((p) => Number.isFinite(p.features[m[0]])),
    );
    if (m) setMetric(m);
  }
  return (
    <article className="mwm-box">
      <h3>{question}</h3>
      <p>
        {data.patient_id} · {data.model_version && data.model_version + " · "}
        无干预 · {plan.horizon} 个周期 × {plan.interval_days} 天
      </p>
      {plan.requested.map(([k, label, u]) => (
        <div key={k}>
          {label}　{fmt(rows[0].features?.[k])} →{" "}
          {fmt(rows.at(-1)?.features[k])} {u}（{day(plan.horizon)}）
        </div>
      ))}
      <div className="mwm-row">
        {[...new Set([...plan.requested, ...metrics])].map((m) => (
          <button
            key={m[0]}
            aria-pressed={key === m[0]}
            onClick={() => setMetric(m)}
          >
            {m[1]}
          </button>
        ))}
      </div>
      {data.predictions.some((p) =>
        metrics.some(([k]) => (p.features[k] ?? 0) < 0),
      ) && (
        <p role="alert">
          部分指标预测为负值，已保留模型原始输出。请检查模型权重与归一化配置。
        </p>
      )}
      <div className="mwm-plot">
        <div>
          <h3>
            {name} {unit} · {day(step)}
          </h3>
          {values.slice(1).some((v) => Number.isFinite(v)) ? (
            <svg viewBox="0 0 444 222" aria-label={name + "预测曲线"}>
              {(max === min ? [max] : [min, (min + max) / 2, max]).map(
                (v, i) => (
                  <g key={i}>
                    <text x="68" y={y(v) + 5} textAnchor="end">
                      {fmt(v)}
                    </text>
                    <path
                      d={`M76 ${y(v)}H408`}
                      stroke="currentColor"
                      opacity=".14"
                    />
                  </g>
                ),
              )}
              {bands.length > 1 && (
                <polygon
                  fill="var(--signal)"
                  opacity=".15"
                  points={[
                    ...bands.map((b, i) => x(i + 1) + "," + y(b.upper)),
                    ...bands
                      .map((b, i) => x(i + 1) + "," + y(b.lower))
                      .reverse(),
                  ].join(" ")}
                />
              )}
              {bands.map((b, i) => (
                <path
                  key={i}
                  d={`M${x(i + 1)} ${y(b.lower)}V${y(b.upper)}`}
                  stroke="var(--signal)"
                  opacity=".42"
                />
              ))}
              <path
                d={`M${x(step)} 18V186`}
                stroke="currentColor"
                strokeDasharray="3 4"
                opacity=".4"
              />
              {values.map((v, i) => {
                const prev = values[i - 1];
                return (
                  <g
                    key={i}
                    onClick={() => setStep(i)}
                    style={{ cursor: "pointer" }}
                  >
                    {typeof v === "number" && Number.isFinite(v) && (
                      <>
                        {typeof prev === "number" && Number.isFinite(prev) && (
                          <line
                            x1={x(i - 1)}
                            y1={y(prev)}
                            x2={x(i)}
                            y2={y(v)}
                            stroke="var(--signal)"
                            strokeWidth="2.5"
                          />
                        )}
                        <circle
                          cx={x(i)}
                          cy={y(v)}
                          r={step === i ? 7 : 4}
                          fill={i ? "var(--signal)" : "currentColor"}
                        />
                      </>
                    )}
                    <text x={x(i)} y={206} textAnchor="middle">
                      {i ? "+" + i * plan.interval_days : "起点"}
                    </text>
                    <rect
                      x={x(i) - 24}
                      y="10"
                      width="48"
                      height="206"
                      fill="transparent"
                    >
                      <title>
                        {day(i)} · {fmt(v)} {unit}
                      </title>
                    </rect>
                  </g>
                );
              })}
            </svg>
          ) : (
            <p>模型没有返回该指标的预测值。</p>
          )}
          <p>
            {coverage
              ? `${coverage}% 预测区间 · ${data.calibrated === true ? "已校准" : "未确认校准"}`
              : "未提供完整预测区间"}{" "}
            {band && ` · ${fmt(band.lower)}–${fmt(band.upper)} ${unit}`}
          </p>
        </div>
        <div className="mwm-body">
          <svg viewBox="52 4 254 465" aria-label="指标关联器官">
            <path
              d={silhouette}
              fill="currentColor"
              fillOpacity=".035"
              stroke="currentColor"
              strokeOpacity=".3"
            />
            {organIds.map((id) => {
              const organ =
                id === "liver"
                  ? "肝脏"
                  : id === "leftKidney" || id === "rightKidney"
                    ? "双肾"
                    : "";
              return (
                <path
                  key={id}
                  d={organs[id][5]}
                  fill={organ === group ? "var(--signal)" : "currentColor"}
                  fillOpacity={organ === group ? 0.75 : 0.09}
                  stroke="currentColor"
                  strokeOpacity=".32"
                  style={{ cursor: organ ? "pointer" : "default" }}
                  onClick={() => organ && switchOrgan(organ)}
                >
                  <title>{organs[id][0]}</title>
                </path>
              );
            })}
          </svg>
          <strong aria-live="polite">
            {group} · {day(step)}
            <br />
            {name} {fmt(values[step])} {unit}
          </strong>
        </div>
      </div>
      <div className="mwm-row">
        {rows.map((_, i) => (
          <button key={i} aria-pressed={step === i} onClick={() => setStep(i)}>
            {day(i)}
          </button>
        ))}
      </div>
      <p>
        起点为末次观测，后续为模型推演。点击曲线或时间切换读数，点击肝脏、肾脏切换指标。器官高亮仅表示指标关联，不代表病灶位置或风险程度。缺失值以
        — 表示。
      </p>
      {[...new Set([data.warning, data.coverage_warning])].map(
        (w) => w && <p key={w}>{w}</p>,
      )}
    </article>
  );
}

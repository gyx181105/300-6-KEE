import { useState, type ReactNode } from "react";
import "./kit.css";

type Locale = { zh?: boolean };
export type Episode = { label: ReactNode; start: string; end: string; detail: ReactNode };
export type Observation = { date: string; label: ReactNode; values: (number | null)[]; display: ReactNode[] };
export type Branch = { from: string; condition: ReactNode; to: string; target: ReactNode };
export type Option = { label: ReactNode; cells: ReactNode[] };

// ISO calendar days, independent of the viewer's timezone and daylight saving.
export function day(s: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(s)) return NaN;
  const stamp = Date.parse(s + "T00:00:00Z");
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === s ? stamp / 86400000 : NaN;
}

export function CourseGantt({ events, zh = true }: Locale & { events: Episode[] }) {
  const list = [...events].sort((a, b) => day(a.start) - day(b.start));
  if (!list.length || list.some(e => !(day(e.start) <= day(e.end)))) return null;
  const first = day(list[0].start);
  const last = list.reduce((a, b) => a.end > b.end ? a : b).end;
  const span = day(last) - first + 1;
  return <div className="mvk mvk-course">
    <div className="mvk-split mvk-muted"><span>{list[0].start}</span><span>{last}</span></div>
    {list.map((event, i) => {
      const count = day(event.end) - day(event.start) + 1;
      return <div key={i} className="mvk-episode">
        <div className="mvk-split"><strong>{event.label}</strong>
          <span>{event.start}{count > 1 && " – " + event.end}</span></div>
        <div className="mvk-track" aria-hidden="true"><i style={{
          left: (day(event.start) - first) / span * 100 + "%", width: count / span * 100 + "%",
        }} /></div>
        <div className="mvk-muted">{event.detail}</div>
      </div>;
    })}
    <small>{zh ? "按自然日展示，包含起止当日。" : "Calendar days, including both endpoints."}</small>
  </div>;
}

export function LabTrends({ markers, samples, zh = true }: Locale & { markers: string[]; samples: Observation[] }) {
  const [selected, setSelected] = useState<number>();
  const dates = samples.map(s => day(s.date));
  if (samples.length < 2 || dates.some((d, i) => !Number.isFinite(d) || (i > 0 && d <= dates[i - 1]))) return null;
  const current = selected !== undefined && selected < samples.length ? selected : samples.length - 1;
  const x = (i: number) => 8 + (dates[i] - dates[0]) / (dates[dates.length - 1] - dates[0]) * 464;
  return <div className="mvk mvk-trends">
    <div className="mvk-split"><strong>{samples[current].label}</strong>
      <small>{zh ? "各指标独立刻度 · 缺测处断开" : "Separate scales · gaps are missing"}</small></div>
    {markers.map((name, j) => {
      const values = samples.map(s => s.values[j]);
      const measured = values.filter((v): v is number => v !== null);
      if (!measured.length) return null;
      const min = Math.min(...measured), max = Math.max(...measured);
      const y = (v: number) => min === max ? 40 : 72 - 64 * (v - min) / (max - min);
      return <div key={name} className="mvk-series">
        <div className="mvk-split"><strong>{name}</strong><span>{samples[current].display[j]}</span></div>
        <div className="mvk-plot">
          <div className="mvk-scale">{max}<span>{max !== min ? min : ""}</span></div>
          <svg viewBox="0 0 480 80" aria-hidden="true">
            <path d="M8 8H472 M8 72H472" stroke="var(--mvk-rule)" />
            <path d={"M" + x(current) + " 0v80"} stroke="currentColor" opacity=".3" strokeDasharray="3 3" />
            {values.map((v, i) => {
              if (v === null) return null;
              const prev = values[i - 1];
              return <g key={i}>
                {i > 0 && prev !== null && <line x1={x(i - 1)} x2={x(i)} y1={y(prev)} y2={y(v)} stroke="currentColor" strokeWidth="2" />}
                <circle cx={x(i)} cy={y(v)} r={i === current ? 6 : 4}
                  fill={i === current ? "var(--mvk-focus)" : "currentColor"} onMouseEnter={() => setSelected(i)} />
              </g>;
            })}
          </svg>
        </div>
      </div>;
    })}
    <div className="mvk-switch">{samples.map((s, i) =>
      <button key={s.date} type="button" aria-pressed={i === current} onClick={() => setSelected(i)}>{s.date}</button>)}</div>
  </div>;
}

// A disconnected graph, a cycle or a merge cannot be represented as one tree.
export function treeRoot(edges: Branch[]) {
  const targets = new Set(edges.map(e => e.to));
  const roots = [...new Set(edges.map(e => e.from))].filter(n => !targets.has(n));
  if (roots.length !== 1 || targets.size !== edges.length) return;
  const seen = new Set(roots);
  for (const node of seen) for (const e of edges) if (e.from === node) seen.add(e.to);
  if (seen.size === edges.length + 1) return roots[0];
}

export function ClinicalDecisionTree({ edges, zh = true }: Locale & { edges: Branch[] }) {
  const root = treeRoot(edges);
  if (!root) return null;
  function descendants(node: string): ReactNode {
    return <div className="mvk-children">{edges.filter(e => e.from === node).map(edge => {
      const children = edges.some(e => e.from === edge.to);
      return <div key={edge.to} className="mvk-branch">
        <div className="mvk-condition">{edge.condition}</div>
        {children ? <details open><summary>{edge.target}</summary>{descendants(edge.to)}</details>
          : <div className="mvk-leaf">{edge.target}</div>}
      </div>;
    })}</div>;
  }
  return <div className="mvk mvk-tree">
    <strong>{root}</strong>{descendants(root)}
    <small>{zh ? "按来源整理，未对个体选择分支。" : "Source pathway only. No individual branch selected."}</small>
  </div>;
}

export function TreatmentMatrix({ dimensions, options, zh = true }: Locale & { dimensions: string[]; options: Option[] }) {
  const [focus, setFocus] = useState(-1);
  return <div className="mvk mvk-matrix">
    <div className="mvk-switch">
      <button type="button" aria-pressed={focus < 0} onClick={() => setFocus(-1)}>{zh ? "全部维度" : "All"}</button>
      {dimensions.map((name, i) => <button key={i} type="button" aria-pressed={focus === i}
        onClick={() => setFocus(i)}>{name}</button>)}
    </div>
    <div className="mvk-scroll" tabIndex={0}>
      <table><thead><tr><th scope="col">{zh ? "比较维度" : "Dimension"}</th>
        {options.map((item, i) => <th scope="col" key={i}>{item.label}</th>)}</tr></thead>
        <tbody>{dimensions.map((d, j) => focus >= 0 && focus !== j ? null :
          <tr key={j}><th scope="row">{d}</th>{options.map((item, i) => <td key={i}>{item.cells[j]}</td>)}</tr>)}</tbody>
      </table>
    </div>
    <small>{zh ? "保留原文顺序，不代表推荐排名。" : "Source order, not a ranking."}</small>
  </div>;
}

export * from "./statistics";
export * from "./curves";

export type Medication = { drug: string; label: ReactNode; start: string; end: string; dose: ReactNode; frequency: ReactNode };

export function MedicationTimeline({ records, zh = true }: Locale & { records: Medication[] }) {
  const [drug, setDrug] = useState("");
  const drugs = [...new Set(records.map(r => r.drug))];
  const filter = drugs.includes(drug) ? drug : "";
  const visible = records.filter(r => !filter || r.drug === filter);
  return <div className="mvk mvk-medications">
    <div className="mvk-switch">{["", ...drugs].map(name =>
      <button type="button" key={name} aria-pressed={filter === name}
        onClick={() => setDrug(name)}>{name || (zh ? "全部药物" : "All medications")}</button>)}</div>
    <CourseGantt zh={zh} events={visible.map(r => ({
      label: r.label, start: r.start, end: r.end, detail: <>{r.dose} · {r.frequency}</>,
    }))} />
    <small>{zh ? "仅展示记录中的用药区间，不推断实际服药或调整方案。" : "Recorded periods only. Adherence is unknown."}</small>
  </div>;
}

export { OrganMap, type LesionRecord } from "./OrganMap";
export { resolveOrgan, organIds, type OrganId } from "./organs";

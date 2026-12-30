import { useRef, useState, type ReactNode } from "react";
import { identifier, type Intent } from "./select";

type Rows = ReactNode[][];
const number = /^(-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%|％|万元|亿元|元|人|例|次|件|台|个|分|万|亿|mmHg|mmol\/L|mg\/dL|U\/L|ng\/mL|g\/L|mg\/L|μmol\/L)?$/;
export const medical = /检验|检查结果|血压|体温|血糖|肌酐|蛋白|转氨酶|胆红素|血小板|白细胞|中性粒|血红|ALT|AST|AFP|HbA1c|mmol\/L|mg\/dL|ng\/mL|mmHg|U\/L/i;

// Parse supported calendar formats explicitly, never use locale-dependent Date.parse.
function timeKey(s: string) {
  const month = s.match(/^(\d{1,2})月$/);
  if (month && +month[1] >= 1 && +month[1] <= 12) return { mode: "month", x: +month[1] };
  const q = s.match(/^(?:(\d{4})\s*)?Q([1-4])$/i);
  if (q) return { mode: q[1] ? "yearQuarter" : "quarter", x: Number(q[1] ?? 0) * 4 + +q[2] };
  const match = s.match(/^(\d{4})(?:[-/.年](\d{1,2})(?:[-/.月](\d{1,2})日?|月)?|年)?$/);
  if (!match) return;
  const y = +match[1], m = Number(match[2] ?? 1), d = Number(match[3] ?? 1);
  const x = Date.UTC(y, m - 1, d);
  const date = new Date(x);
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return;
  return { mode: match[3] ? "day" : match[2] ? "yearMonth" : "year", x };
}

export function advanced(hint: Intent, head: string[], text: string[][], rows: Rows) {
  const [left, right, third, fourth] = head;
  const zh = /[\u4e00-\u9fff]/.test(head.join("") + text[0].join(""));
  const show = (title: string, view: ReactNode) => ({ title, view, zh });
  if (head.length === 4 && /指标|检验|项目|test|marker/i.test(left) && /结果|数值|测量值|result|value/i.test(right)
    && /单位|unit/i.test(third) && /参考|range|interval/i.test(fourth)) {
    const bounds = text.map(([, v, , range]) => {
      const m = range.match(/^(-?\d+(?:\.\d+)?)\s*[-–—~～至]\s*(-?\d+(?:\.\d+)?)$/);
      if (!m || !/^-?\d+(?:\.\d+)?$/.test(v) || +m[1] >= +m[2] ||
        ![+v, +m[1], +m[2]].every(n => Number.isFinite(n) && Math.abs(n) < Number.MAX_SAFE_INTEGER)) return;
      return { v: +v, low: +m[1], high: +m[2] };
    });
    if (bounds.some(b => !b)) return;
    return show(zh ? "检验结果与报告参考区间" : "Lab results and reported ranges",
      <div className="av-labs">{rows.map(([name, value, unit, range], i) => {
        const { v, low, high } = bounds[i]!;
        const status = v < low ? (zh ? "低于区间" : "Below") : v > high ? (zh ? "高于区间" : "Above") : (zh ? "区间内" : "Within");
        const min = Math.min(low, v), span = Math.max(high, v) - min;
        const pos = (n: number) => (5 + 90 * (n - min) / span) + "%";
        return <div className="av-lab" key={i}>
          <div className="av-between"><strong>{name}</strong><span>{value} {unit}</span></div>
          <div aria-hidden="true" className="av-gauge">
            <span style={{ left: pos(low), width: (90 * (high - low) / span) + "%" }} />
            <i style={{ left: pos(v) }} />
          </div>
          <div className="av-between"><span>{zh ? "参考区间 " : "Range "}{range} {unit}</span>
            <strong className={v < low || v > high ? "av-outside" : ""}>{status}</strong></div>
        </div>;
      })}<small>{zh ? "仅对照报告所列区间，不能据此诊断。" : "Reported intervals only. Not a diagnosis."}</small></div>);
  }
  if (head.length === 3) {
    if (/时间|日期|date|time/i.test(left) && /类别|类型|阶段|type|stage/i.test(right)
      && (hint === "clinical" || /诊疗|病程|医疗|clinical|encounter/i.test(third))) {
      return show(zh ? "诊疗时间轴" : "Clinical timeline", <div className="av-timeline av-clinical">
        {rows.map(([date, type, detail], i) => <div key={i} className="av-row">
          <div>{date}</div><div><strong>{type}</strong><div>{detail}</div></div>
        </div>)}
      </div>);
    }
    const branch = /条件|判断|分支|condition|decision/i.test(right);
    const architecture = /关系|调用|接口|数据流|relation|interface|protocol/i.test(right);
    if ((!branch && !architecture) || !/起点|来源|当前|源模块|源节点|调用方|source|from/i.test(left)
      || !/终点|目标|下一|去向|后续|被调用方|target|^to$/i.test(third)) return;
    if ((branch && hint === "architecture") || (architecture && hint === "branch")) return;
    const groups = new Map<string, number[]>();
    text.forEach(([from], i) => groups.set(from, [...(groups.get(from) ?? []), i]));
    return show(branch ? (zh ? "分支流程" : "Decision flow") : (zh ? "系统架构" : "Architecture"),
      <Connections {...{ branch, groups, text, rows, zh }} />);
  }
  if (head.length !== 2 || rows.length < 2 || identifier.test(right)) return;
  const labels = text.map(r => r[0]);
  const dates = labels.map(timeKey);
  const temporal = dates.every(d => d && d.mode === dates[0]?.mode);
  const pie = hint === "pie" || /占比|构成比|share of/i.test(right);
  if (!pie && !temporal) return;
  if (medical.test(right) && !temporal) return;
  if (medical.test(right) && /(?:mg|g|ng|mmol|μmol|U)\/L.*(?:mg|g|ng|mmol|μmol|U)\/L/i.test(right)) return;
  const declared = right.match(/[（(]([^()（）]+)[）)]$/)?.[1].replace("％", "%");
  const values: number[] = [];
  let unit: string | undefined;
  for (const [, cell] of text) {
    const m = number.exec(cell);
    if (!m) return;
    const suffix = (m[2] ?? "").replace("％", "%");
    if ((declared && suffix && declared !== suffix) || (unit !== undefined && unit !== suffix)) return;
    unit = suffix;
    const n = Number(m[1].replaceAll(",", ""));
    if (Math.abs(n) > Number.MAX_SAFE_INTEGER) return;
    values.push(n);
  }
  if (new Set(labels).size !== labels.length) return;
  if (temporal && (hint === "line" || medical.test(right) || /时间|年月|日期|月份|年份|季度|date|year|month|quarter/i.test(left))) {
    const xs = dates.map(d => d!.x);
    if (xs.some((x, i) => i > 0 && x <= xs[i - 1])) return;
    const title = medical.test(right) ? (zh ? "检验趋势 · " : "Clinical trend · ") + right : right;
    return show(title, <Trend xs={xs} values={values} rows={rows} labels={labels} />);
  }
  if (temporal || !pie || /增长率|成功率|合格率|患病率|发生率|阳性率|死亡率|转化率|rate/i.test(right) || rows.length > 8 || values.some(n => n < 0) || values.filter(n => n > 0).length < 2 ||
    labels.some(s => /合计|总计|小计|总数|全部|^total$/i.test(s))) return;
  const total = values.reduce((a, b) => a + b, 0);
  if ((unit === "%" || /[%％]|占比|百分比|percent/i.test(right)) && Math.abs(total - 100) > 0.00001) return;
  return show((zh ? "构成 · " : "Composition · ") + right,
    <Pie percent={unit === "%"} rows={rows} shares={values.map(n => n / total)} />);
}

function Connections({ branch, groups, text, rows, zh }: {
  branch: boolean; groups: Map<string, number[]>; text: string[][]; rows: Rows; zh: boolean;
}) {
  const nodes = useRef(new Map<string, HTMLDivElement>());
  return <div className={branch ? "av-branch" : "av-architecture"}>
    {Array.from(groups, ([name, ids]) => <div className="av-group" key={name} tabIndex={-1}
      ref={node => { if (node) nodes.current.set(name, node); else nodes.current.delete(name); }}>
      <div className="av-source">{rows[ids[0]][0]}</div>
      <div className="av-targets">{ids.map(i => {
        const destination = text[i][2];
        return <div key={i} className="av-edge">
          <span className="av-link">{rows[i][1]}</span><span aria-hidden="true">→</span>
          <span className="av-node">{rows[i][2]}
            {groups.has(destination) && <button type="button" aria-label={(zh ? "查看下游 " : "Go to ") + destination}
              onClick={() => nodes.current.get(destination)?.focus()}>
                <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 13L13 3M4 3H13V12" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </button>}
          </span>
        </div>;
      })}</div>
    </div>)}
  </div>;
}

const colors = Array.from({ length: 8 }, (_, i) => "var(--av-slice-" + i + ")");

function Pie({ rows, shares, percent }: { rows: Rows; shares: number[]; percent: boolean }) {
  return <div className="av-pie">
    <svg viewBox="0 0 120 120" aria-hidden="true">
      {shares.map((share, i) => <circle key={i} cx="60" cy="60" r="40" fill="none"
        stroke={colors[i]} strokeWidth="39" pathLength="1" transform="rotate(-90 60 60)"
        strokeDasharray={share + " " + (1 - share)}
        strokeDashoffset={-shares.slice(0, i).reduce((a, b) => a + b, 0)} />)}
    </svg>
    <div>{rows.map(([label, value], i) => <div className="av-key" key={i}>
      <i style={{ backgroundColor: colors[i] }} /><span>{label}</span>{!percent && <span>{value}</span>}
      <strong>{percent ? value : Number((shares[i] * 100).toFixed(2)) + "%"}</strong>
    </div>)}</div>
  </div>;
}

function Trend({ xs, values, rows, labels }: { xs: number[]; values: number[]; rows: Rows; labels: string[] }) {
  const [active, setActive] = useState<number>();
  const current = active !== undefined && active < rows.length ? active : rows.length - 1;
  const low = Math.min(...values), high = Math.max(...values);
  const points = values.map((v, i) => ({
    x: 16 + 448 * (xs[i] - xs[0]) / (xs[xs.length - 1] - xs[0]),
    y: low === high ? 90 : 158 - 136 * (v - low) / (high - low),
  }));
  return <div className="av-line">
    <div aria-live="polite" className="av-between"><span>{labels[current]}</span><strong>{rows[current][1]}</strong></div>
    <svg viewBox="0 0 480 180" aria-hidden="true">
      {[22, 90, 158].map(y => <path key={y} d={"M16 " + y + "h448"} stroke="var(--av-rule)" />)}
      <text x="16" y="15" fill="currentColor" fontSize="13">{high}</text>
      {high !== low && <text x="16" y="175" fill="currentColor" fontSize="13">{low}</text>}
      <polyline points={points.map(p => p.x + "," + p.y).join(" ")} fill="none" stroke="currentColor" strokeWidth="2" />
      {points.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={i === current ? 6 : 4}
        fill={i === current ? "var(--u-danger, currentColor)" : "currentColor"} onMouseEnter={() => setActive(i)} />)}
    </svg>
    <div className="av-between"><span>{labels[0]}</span><span>{labels[labels.length - 1]}</span></div>
    <div className="av-points">{rows.map(([label, value], i) =>
      <div className="av-point" key={i}><button type="button" aria-pressed={current === i}
        onClick={() => setActive(i)} aria-label={labels[i]}>●</button>
        <span>{label} · {value}</span>
      </div>)}</div>
  </div>;
}

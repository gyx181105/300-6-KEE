import { Children, isValidElement, useState, type ComponentProps, type ReactNode } from "react";
import "./visuals.css";

type Kind = "timeline" | "steps" | "bars";
type Pair = [ReactNode, ReactNode];

const formats = new Map<string, Kind>([
  ["时间|事件", "timeline"], ["日期|事件", "timeline"], ["time|event", "timeline"], ["date|event", "timeline"],
  ["步骤|操作", "steps"], ["step|action", "steps"],
  ["项目|数值", "bars"], ["item|value", "bars"],
]);

// Read only native table structure. Leave formatted cells (especially citation
// components that subscribe to the host's context) intact, never stringify them.
function parts(node: ReactNode, tag: string): ReactNode[] {
  return Children.toArray(node).flatMap(child =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === tag
      ? [child.props.children] : []);
}

function pair(row: ReactNode, tag: string): Pair | undefined {
  const cells = parts(row, tag);
  if (cells.length === 2 && cells.every(c => c != null && c !== "")) return [cells[0], cells[1]];
}

function readTable(children: ReactNode) {
  const header = pair(parts(parts(children, "thead")[0], "tr")[0], "th");
  if (!header || !header.every(c => typeof c === "string")) return;
  const key = header.map(c => String(c).trim().toLowerCase()).join("|");
  const kind = formats.get(key);
  if (!kind) return;
  const body = parts(parts(children, "tbody")[0], "tr");
  if (body.length < 2 || body.length > 30) return;
  const rows: Pair[] = [];
  const values: number[] = [];
  for (const tr of body) {
    const cells = pair(tr, "td");
    if (!cells) return;
    if (kind === "bars") {
      const raw = cells[1];
      if (typeof raw !== "string" || !/^\d+(?:\.\d+)?$/.test(raw) ||
          !Number.isFinite(Number(raw)) || Number(raw) > Number.MAX_SAFE_INTEGER) return;
      values.push(Number(raw));
    }
    rows.push(cells);
  }
  return { kind, rows, values, zh: /[\u4e00-\u9fff]/.test(key) };
}

/** Drop-in table renderer for react-markdown + remark-gfm. No KEE imports. */
export function AnswerTable(props: ComponentProps<"table">) {
  const [original, setOriginal] = useState(false);
  const data = readTable(props.children);
  if (!data) return <table {...props} />;
  const { kind, rows, values, zh } = data;
  const title = zh
    ? { timeline: "时间轴", steps: "操作步骤", bars: "数值对比" }[kind]
    : { timeline: "Timeline", steps: "Steps", bars: "Comparison" }[kind];
  const max = Math.max(0, ...values) || 1;
  return (
    <section className="av-panel" aria-label={title}>
      <div className="av-heading">
        <strong>{title}</strong>
        <button type="button" onClick={() => setOriginal(v => !v)}>
          {original ? (zh ? "查看图示" : "Show visual") : (zh ? "查看表格" : "Show table")}
        </button>
      </div>
      {original ? <div className="av-scroll"><table {...props} /></div> :
        <div role="list" className={"av-" + kind}>
          {rows.map(([label, content], i) => (
            <div role="listitem" className="av-row" key={i}>
              <div className="av-label">{label}</div>
              <div>{content}</div>
              {kind === "bars" && (
                <div aria-hidden="true" className="av-track">
                  <div style={{ width: (values[i] / max) * 100 + "%" }} />
                </div>
              )}
            </div>
          ))}
        </div>}
    </section>
  );
}

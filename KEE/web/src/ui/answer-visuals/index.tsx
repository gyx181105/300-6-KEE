import { Children, createContext, useContext, isValidElement, useState, type ComponentProps, type ReactNode } from "react";
import "./visuals.css";
import { organFindings, organTable } from "./organFindings";
import { clinicalSeries, seriesTable } from "./clinicalSeries";
import { clinicalView } from "./clinical";
import { advanced, medical } from "./advanced";

import { type Intent, intent, selectVisual } from "./select";

const Question = createContext<Intent>("auto");

const Complete = createContext(true);

export function VisualQuestion({ question, children, complete = true }: {
  question: string; children: ReactNode; complete?: boolean;
}) {
  return <Question.Provider value={intent(question)}>
    <Complete.Provider value={complete}>{children}</Complete.Provider>
  </Question.Provider>;
}
type Pair = [ReactNode, ReactNode];

// Inspect only text and inline emphasis. Opaque content must never become
// a number just because it has numeric children (links, code, etc.).
function plain(node: ReactNode, skipCitation = false): string {
  return Children.toArray(node).map(child => {
    if (typeof child === "string") return child;
    if (skipCitation && isValidElement<{ href?: string }>(child) &&
        child.props.href?.startsWith("#cite-")) return "";
    if (isValidElement<{ children?: ReactNode }>(child) &&
        (child.type === "strong" || child.type === "em")) return plain(child.props.children, skipCitation);
    return "�";
  }).join("").trim();
}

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

function readTable(children: ReactNode, hint: Intent) {
  const header = pair(parts(parts(children, "thead")[0], "tr")[0], "th");
  if (!header || hint === "plain") return;
  const [left, right] = header.map(cell => plain(cell));
  const body = parts(parts(children, "tbody")[0], "tr");
  if (body.length < 2 || body.length > 30) return;
  const rows: Pair[] = [];
  for (const tr of body) {
    const cells = pair(tr, "td");
    if (!cells) return;
    rows.push(cells);
  }
  // Invalid series and incomplete compositions must not become unrelated
  // timelines or bar charts through the generic two-column fallback.
  if (hint === "line" || hint === "pie" || medical.test(right) || /占比|构成比/.test(right)) return;
  const visual = selectVisual(hint, left, right, rows.map(r => plain(r[0])), rows.map(r => plain(r[1])));
  if (!visual) return;
  const zh = /[\u4e00-\u9fff]/.test(left + right);
  return { ...visual, rows, zh, right };
}

/** Drop-in table renderer for react-markdown + remark-gfm. No KEE imports. */
export function AnswerTable(props: ComponentProps<"table">) {
  const hint = useContext(Question);
  const complete = useContext(Complete);
  if (hint !== "plain") {
    const headers = parts(parts(parts(props.children, "thead")[0], "tr")[0], "th");
    const body = parts(parts(props.children, "tbody")[0], "tr");
    const head = headers.map(node => plain(node, true));
    const anatomy = organTable(hint, head);
    if (anatomy && (!complete || body.length > 30 || head.length > 7)) return <table {...props} />;
    const series = !anatomy && seriesTable(hint, head);
    if (series && (!complete || !body.length || body.length > 500 || head.length > 8)) return <table {...props} />;
    if (head.length >= 2 && body.length && (series || (head.length <= 7 && body.length <= 30))) {
      const rows = body.map(row => parts(row, "td"));
      const text = rows.map(row => row.map((node, i) => {
        const value = plain(node, true);
        // A source column may consist entirely of clickable citation marks.
        if (!value && /证据|来源|出处|evidence|source/i.test(head[i]) &&
            Children.toArray(node).some(c => isValidElement<{ href?: string }>(c) &&
              c.props.href?.startsWith("#cite-"))) return "[citation]";
        return value;
      }));
      const valid = (v: string) => !!v && !v.includes("�");
      if (head.every(valid) && text.every(row => row.length === head.length && row.every(valid))) {
        if (anatomy) {
          const chart = organFindings(head, text, rows);
          if (!chart) return <table {...props} />;
          return <Frame title={chart.title} zh={chart.zh} source={<table {...props} />}>
            {chart.view}
          </Frame>;
        }
        if (series) {
          const chart = clinicalSeries(hint, head, text, rows);
          if (!chart) return <table {...props} />;
          return <Frame title={chart.title} zh={chart.zh} source={<table {...props} />}>
            {chart.view}
            <SeriesSources rows={rows} zh={chart.zh} />
          </Frame>;
        }
        const extra = clinicalView(hint, head, text, rows) ?? advanced(hint, head, text, rows);
        if (extra) return <Frame title={extra.title} zh={extra.zh} source={<table {...props} />}>
          {extra.view}
        </Frame>;
      }
    }
    if (series || anatomy) return <table {...props} />;
  }
  const data = readTable(props.children, hint);
  if (!data) return <table {...props} />;
  return <Panel data={data}><table {...props} /></Panel>;
}

// Aggregating rows must not discard the clickable evidence behind them.
function SeriesSources({ rows, zh }: { rows: ReactNode[][]; zh: boolean }) {
  const citations = new Map<string, ReactNode>();
  function collect(node: ReactNode) {
    Children.forEach(node, child => {
      if (!isValidElement<{ href?: string; children?: ReactNode }>(child)) return;
      const { href, children } = child.props;
      if (href?.startsWith("#cite-")) citations.set(href, child);
      else collect(children);
    });
  }
  rows.forEach(row => row.forEach(collect));
  return citations.size ? <small>{zh ? "数据来源 " : "Sources "}
    {Array.from(citations, ([key, child]) => <span key={key}>{child}</span>)}
  </small> : null;
}

// An ordered answer to a procedure question is already structured. Preserve
// the original start number, nested markup and citations when switching back.
export function AnswerSequence(props: ComponentProps<"ol">) {
  const hint = useContext(Question);
  const items = parts(props.children, "li");
  const list = <ol {...props} />;
  if (hint !== "steps" || items.length < 2 || items.length > 30 ||
      props.reversed || props.type || props.className || items.some(item => !item)) return list;
  const rows: Pair[] = items.map((item, i) => [String((props.start ?? 1) + i), item]);
  const zh = items.some(item => /[\u4e00-\u9fff]/.test(plain(item)));
  return <Panel data={{ kind: "steps", rows, values: [], zh, right: "" }} sequence>{list}</Panel>;
}

function Panel({ data, children, sequence }: {
  data: NonNullable<ReturnType<typeof readTable>>;
  children: ReactNode;
  sequence?: boolean;
}) {

  const { kind, rows, values, zh } = data;
  const title = kind === "bars" && !/^(数值|value)$/i.test(data.right) ? data.right : zh
    ? { timeline: "时间轴", steps: "操作步骤", bars: "数值对比" }[kind]
    : { timeline: "Timeline", steps: "Steps", bars: "Comparison" }[kind];
  const max = Math.max(0, ...values) || 1;
  return (
    <Frame title={title} zh={zh} sequence={sequence} source={children}>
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
        </div>
    </Frame>
  );
}

function Frame({ title, zh, sequence, source, children }: {
  title: string;
  zh: boolean;
  sequence?: boolean;
  source: ReactNode;
  children: ReactNode;
}) {
  const [original, setOriginal] = useState(false);
  const sourceLabel = sequence ? (zh ? "查看列表" : "Show list") : (zh ? "查看表格" : "Show table");
  return (
    <section className="av-panel" aria-label={title}>
      <div className="av-heading">
        <strong>{title}</strong>
        <button type="button" onClick={() => setOriginal(v => !v)}>
          {original ? (zh ? "查看图示" : "Show visual") : sourceLabel}
        </button>
      </div>
      {original ? <div className="av-scroll">{source}</div> :
        children}
    </section>
  );
}

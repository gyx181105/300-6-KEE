import type { ReactNode } from "react";
import {
  MedicationTimeline, RocCurve, SurvivalCurve, TrajectoryFan, day, kaplanMeier,
  riskTable, rocArea, rocFromScores, validForecast,
} from "../medical-visualization-kit";
import type { Intent } from "./select";

const numeric = (s: string) => /^-?\d+(?:\.\d+)?$/.test(s) && Math.abs(+s) <= Number.MAX_SAFE_INTEGER ? +s : NaN;
const medication = /^(药物|药品|药名|药品名称|药物名称|medication|drug)$/i;
const followUp = /随访时间|生存时间|随访时长|follow.up time|survival time|duration/i;
const actual = /^(真实标签|实际标签|真实类别|实际类别|label|true label|y_true)$/i;
const fpr = /^(FPR|假阳性率|false positive rate)$/i;
const forecast = /预测日期|预测时间|预测步|预测周期|预测时点|forecast|horizon/i;

// An invalid clinical dataset must not be reinterpreted as a generic line,
// timeline or bar chart. Reserve these headers even on partially streamed rows.
export function seriesTable(hint: Intent, head: string[]) {
  return ["medication", "survival", "roc", "forecast"].includes(hint) ||
    (medication.test(head[0]) && head.length === 5) ||
    (followUp.test(head[0]) && /事件|在险|event|status|at risk/i.test(head[1] ?? "")) ||
    (actual.test(head[0]) && /预测|分数|score|probability/i.test(head[1] ?? "")) ||
    fpr.test(head[0]) || forecast.test(head[0]) ||
    head.some(s => /^P50\b/i.test(s));
}

export function clinicalSeries(hint: Intent, h: string[], text: string[][], rows: ReactNode[][]) {
  const [a, b, c, d, e] = h;
  const zh = /[\u4e00-\u9fff]/.test(h.join("") + text[0].join(""));
  const show = (title: string, view: ReactNode) => ({ title, view, zh });
  if (medication.test(a) && h.length === 5 && /开始|起始|start/i.test(b) && /结束|end/i.test(c)
      && /剂量|dose/i.test(d) && /频次|频率|用法|frequency/i.test(e)) {
    const records = text.map(([drug, start, end], i) => ({
      drug, start, end, label: rows[i][0], dose: rows[i][3], frequency: rows[i][4],
    }));
    if (records.some(r => !(day(r.start) <= day(r.end)))) return;
    return show(zh ? "用药时间轴" : "Medication timeline", <MedicationTimeline records={records} zh={zh} />);
  }

  if (followUp.test(a) && /[（(].+[）)]/.test(a)) {
    const risk = h.length === 2 && /^(事件|事件状态|event|status)$/i.test(b)
      ? riskTable(text.map(([t, v]) => ({ time: numeric(t), event: numeric(v) })))
      : h.length === 4 && /在险|at risk/i.test(b) && /事件|events/i.test(c) && /删失|censored/i.test(d)
        ? text.map(row => {
          const [time, risk, events, censored] = row.map(numeric);
          return { time, risk, events, censored };
        }) : undefined;
    if (!risk || !kaplanMeier(risk)) return;
    return show(zh ? "Kaplan–Meier 生存曲线" : "Kaplan–Meier survival",
      <SurvivalCurve rows={risk} axis={a} zh={zh} />);
  }

  if (h.length === 2 && (actual.test(a) || fpr.test(a))) {
    const points = actual.test(a) && /^(预测分数|预测得分|预测概率|模型分数|阳性分数|score|y_score|positive score|probability)$/i.test(b)
      ? rocFromScores(text.map(([label, score]) => ({ label: numeric(label), score: numeric(score) })))
      : fpr.test(a) && /^(TPR|真阳性率|true positive rate)$/i.test(b)
        ? text.map(([x, y]) => ({ fpr: numeric(x), tpr: numeric(y) })) : undefined;
    if (!points || rocArea(points) === undefined ||
        (/概率|probability/i.test(b) && text.some(row => numeric(row[1]) < 0 || numeric(row[1]) > 1))) return;
    return show(zh ? "ROC 曲线" : "ROC curve", <>
      <RocCurve points={points} zh={zh} />
      <small>{actual.test(a) ? (zh ? "当前表样本量 " : "Rows in table: ") + rows.length
        : (zh ? "面积按表中坐标做梯形积分。" : "Area from the supplied coordinates.")}</small>
    </>);
  }

  if (forecast.test(a) || hint === "forecast") {
    const quantiles = h.slice(1).map(label => {
      const match = label.match(/^P(\d{1,2})$/i);
      return match ? +match[1] : NaN;
    });
    const dates = Number.isFinite(day(text[0][0]));
    const points = text.map(([label, ...values]) => ({
      label, time: dates ? day(label) : numeric(label), values: values.map(numeric),
    }));
    if (!validForecast(points, quantiles) || (!dates && points[0].time < 0)) return;
    return show(zh ? "疾病轨迹预测扇形图" : "Forecast fan",
      <><TrajectoryFan points={points} quantiles={quantiles} axis={a} zh={zh} />
        <small>{zh ? "展示表中预测分位数，非实际观测值。" : "Supplied forecast quantiles, not observations."}</small></>);
  }
}

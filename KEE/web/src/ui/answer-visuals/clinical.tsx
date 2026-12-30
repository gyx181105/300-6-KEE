import type { ReactNode } from "react";
import {
  ClinicalDecisionTree, CourseGantt, LabTrends, TreatmentMatrix, day, treeRoot,
} from "../medical-visualization-kit";
import type { Intent } from "./select";

// This adapter is the only part that knows KEE's Markdown shape. Text is
// used for validation and layout, original nodes retain clickable sources.
export function clinicalView(hint: Intent, h: string[], text: string[][], rows: ReactNode[][]) {
  const zh = /[\u4e00-\u9fff]/.test(h.join("") + text[0].join(""));
  const show = (title: string, view: ReactNode) => ({ title, view, zh });
  const [first, second, third, fourth] = h;
  if (h.length === 4 && /治疗|诊疗|病程|干预|疗程|treatment|episode|intervention/i.test(first)
    && /开始|起始|start/i.test(second) && /结束|截止|end/i.test(third)
    && /事件|说明|备注|内容|详情|记录|event|detail|note/i.test(fourth)) {
    const events = text.map(([, start, end], i) => ({
      label: rows[i][0], start, end, detail: rows[i][3],
    }));
    if (events.some(e => !(day(e.start) <= day(e.end)))) return;
    return show(zh ? "患者全病程甘特图" : "Course of care", <CourseGantt events={events} zh={zh} />);
  }

  if (h.length >= 3 && /日期|时间|date|time/i.test(first) && text.length >= 2) {
    const markers = h.slice(1);
    const names = markers.map(m => m.match(/^([^()（）]+?)\s*[（(]([^()（）]+)[）)]$/));
    if (names.some(m => !m || !m[1].trim() || !m[2].trim()) ||
        new Set(names.map(m => m?.[1].trim().toLowerCase())).size !== markers.length) return;
    if (hint !== "labs" && !/检验|采样|检测|化验|采血|lab date|specimen/i.test(first) &&
        !markers.some(m => /血糖|肌酐|蛋白|胆红素|ALT\b|AST\b|AFP\b|HbA1c|mmHg|mmol\/L|mg\/dL|U\/L|ng\/mL/i.test(m))) return;
    const samples = text.map(([date, ...cells], i) => ({
      date, label: rows[i][0], display: rows[i].slice(1),
      values: cells.map(v => /^(?:—|–|-|未测|缺测|缺失|未提供|NA|N\/A)$/i.test(v) ? null :
        /^-?\d+(?:\.\d+)?$/.test(v) && Math.abs(+v) <= Number.MAX_SAFE_INTEGER ? +v : NaN),
    }));
    if (samples.some((s, i) => !Number.isFinite(day(s.date)) || (i > 0 && s.date <= samples[i - 1].date)
        || s.values.some(Number.isNaN)) || markers.some((_, j) => samples.every(s => s.values[j] === null))) return;
    return show(zh ? "多指标联合趋势" : "Lab trends", <LabTrends markers={markers} samples={samples} zh={zh} />);
  }

  if (h.length === 3 && (/临床节点|诊疗节点|clinical node/i.test(first) ||
      (hint === "pathway" && /起点|当前节点|from/i.test(first))) &&
      /条件|判断|condition|criterion/i.test(second) && /下一|目标|去向|next|^to$/i.test(third)) {
    const edges = text.map(([from, , to], i) => ({
      from, condition: rows[i][1], to, target: rows[i][2],
    }));
    if (!treeRoot(edges)) return;
    return show(zh ? "临床路径决策树" : "Clinical pathway", <ClinicalDecisionTree edges={edges} zh={zh} />);
  }

  if (h.length >= 3 && text.length >= 2 && text.length <= 6 &&
      (/治疗方案|治疗方式|疗法|treatment|therapy/i.test(first) || (hint === "options" && /方案|option/i.test(first))) &&
      h.slice(1).some(s => /适用|禁忌|风险|证据|局限|不良|注意|eligib|risk|indication|evidence|limitation/i.test(s)) &&
      new Set(text.map(r => r[0])).size === text.length && new Set(h).size === h.length) {
    const options = rows.map(([label, ...cells]) => ({ label, cells }));
    return show(zh ? "治疗方案对比" : "Treatment comparison",
      <TreatmentMatrix options={options} dimensions={h.slice(1)} zh={zh} />);
  }
}

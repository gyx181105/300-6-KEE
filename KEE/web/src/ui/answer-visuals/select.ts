// Classify the question once per turn. A hint is never enough to bypass
// shape/unit checks, and an explicit request for plain output wins.
export function intent(question: string) {
  if (/纯文本|纯文字|仅文字|只用文字|只要文字|仅用文字|只用一句话|不要画|不要生成图|表格形式|表格展示|不要.{0,3}(?:图|可视化)|不用画|无需.{0,2}图|(?:用|以|给|成|要|仅|只|输出|显示|生成|提供).{0,3}表格|plain text|no charts?|\btable\b/i.test(question)) return "plain";
  if (/病灶|病变位置|器官定位|器官分布|器官关联|结节分布|影像所见|organ map|lesion location|lesion distribution/i.test(question)) return "organ";
  if (/用药时间|用药记录|用药史|给药记录|剂量变化|用药过程|用药情况|medication history|medication timeline/i.test(question)) return "medication";
  if (/生存曲线|生存分析|生存率|kaplan.?meier|survival curve/i.test(question)) return "survival";
  if (/ROC曲线|\bROC\b|受试者工作特征|AUC/i.test(question)) return "roc";
  if (/扇形图|预测区间|轨迹预测|预测轨迹|分位数|forecast|fan chart/i.test(question)) return "forecast";
  if (/临床路径|诊疗路径|临床决策|指南.*分支|clinical pathway|clinical decision/i.test(question)) return "pathway";
  if (/治疗方案|疗法对比|治疗方式|treatment options|compare therapies/i.test(question)) return "options";
  if (/多指标|联合趋势|检验指标|化验指标|lab trends|multiple biomarkers/i.test(question)) return "labs";
  if (/架构|拓扑|模块关系|调用关系|数据流向|architecture|topology/i.test(question)) return "architecture";
  if (/分支|决策树|不同情况|如果.*否则|通过.*驳回|通过.*不通过|分流|branch|decision tree/i.test(question)) return "branch";
  if (/折线|走势|趋势|变化|按月|逐月|近.{0,5}次|trend|over time|line chart/i.test(question)) return "line";
  if (/饼图|构成|占比|份额|占多少比例|各占多少|比例分布|pie chart|breakdown|share of/i.test(question)) return "pie";
  if (/病程|就诊史|治疗史|诊疗经过|就医经历|诊疗时间|clinical history/i.test(question)) return "clinical";
  if (/流程|步骤|顺序|先后怎么做|怎么办理|如何办理|怎么申请|如何申请|如何操作|怎么操作|procedur|workflow|steps?\b|how (?:do|to)/i.test(question)) return "steps";
  if (/历程|时间|发展史|沿革|里程碑|进展|演变|大事记|发生了什么|timeline|history|milestones?/i.test(question)) return "timeline";
  if (/比较|对比|分别|多少|差距|差多少|排行|最高|最低|分布|占比|预算|分值|compare|breakdown|how many|how much|rank/i.test(question)) return "bars";
  return "auto";
}

export type Intent = ReturnType<typeof intent>;

const date = /^(?:\d{4}(?:年(?:\d{1,2}月(?:\d{1,2}日)?)?|[-/.]\d{1,2}(?:[-/.]\d{1,2})?|\s*Q[1-4])?|\d{1,2}月\d{1,2}日|\d{1,2}:\d{2})(?:\s+\d{1,2}:\d{2})?$/;
const step = /^(?:第?[一二三四五六七八九十\d]+步|(?:步骤|step)?\s*\d+[.、]?)$/i;
const measure = /预算|金额|数量|人数|费用|成本|收入|销量|得分|分值|评分|占比|比例|数值|增长率|销售额|总额|价格|支出|产量|人口|次数|规模|value|amount|count|budget|score|sales|revenue|percent/i;
export const identifier = /编号|编码|代码|年份|日期|时间|电话|手机|邮编|序号|排名|账号|证号|型号|版本|\b(id|year|date|code|phone|rank)\b/i;
const quantity = /^((?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%|％|万元|亿元|元|人|次|家|分|件|个|台|吨|万|亿|kg|km|USD|CNY)?$/i;

export function selectVisual(hint: Intent, left: string, right: string, labels: string[], cells: string[]) {
  if (hint === "plain") return;
  const dates = labels.every(v => date.test(v));
  const metric = measure.test(right);
  const calendar = /时间|日期|年份|年月|季度|月份|time|date|year/i.test(left);
  const events = /事件|里程碑|事项|进展|节点|活动|大事|event|milestone/i.test(right);
  const steps = /步骤|次序|环节|步序|step/i.test(left);
  const ordered = labels.every(v => step.test(v));
  if (!metric && !identifier.test(right)) {
    if (steps || (hint === "steps" && ordered && !dates)) return { kind: "steps" as const, values: [] };
    if ((calendar && events) || (dates && (calendar || events || hint === "timeline"))) {
      return { kind: "timeline" as const, values: [] };
    }
  }
  if (measure.test(left) && labels.every(v => quantity.test(v))) return;
  if (identifier.test(right) || (!metric && hint !== "bars") || events) return;
  // No currency conversions, missing value imputation or mixing percentages
  // with absolute quantities. Keep the original nodes for display.
  const values: number[] = [];
  const declared = right.match(/[（(](万元|亿元|元|人|次|家|分|件|个|台|吨|万|亿|%|％|kg|km|USD|CNY)[）)]/i)?.[1].replace("％", "%");
  let unit: string | undefined;
  for (const cell of cells) {
    const m = quantity.exec(cell);
    if (!m) return;
    const suffix = (m[2] ?? "").replace("％", "%");
    if (declared && suffix && declared !== suffix) return;
    if (unit !== undefined && unit !== suffix) return;
    unit = suffix;
    const n = Number(m[1].replaceAll(",", ""));
    if (!Number.isFinite(n) || n > Number.MAX_SAFE_INTEGER) return;
    values.push(n);
  }
  return { kind: "bars" as const, values };
}

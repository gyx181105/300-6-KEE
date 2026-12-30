import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { expect, it } from "vitest";
import { rehypeCitations } from "./citations";
import { kaplanMeier, riskTable, rocArea, rocFromScores } from "./ui/medical-visualization-kit";
import { AnswerSequence, AnswerTable, VisualQuestion } from "./ui/answer-visuals";

function render(header: string, rows: string) {
  return renderToStaticMarkup(
    <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeCitations]}
      components={{ table: ({ node: _node, ...props }) => <AnswerTable {...props} /> }}>
      {header + "\n---|---\n" + rows}
    </Markdown>,
  );
}

it("preserves source links and rich text in timelines", () => {
  const html = render("时间|事件", "2020|**启动** [1]\n2021|验收");
  expect(html).toContain("av-timeline");
  expect(html).toContain('href="#cite-1"');
  expect(html).toContain("<strong>启动</strong>");
});
it("renders ordered actions without evaluating markup", () => {
  const html = render("Step|Action", "1|<script>window.bad=1</script>\n2|Check");
  expect(html).toContain("av-steps");
  expect(html).not.toContain("<script>");
});
it("normalizes relative bars and handles all zero values", () => {
  const html = render("项目|数值", "甲 [2]|1.5\n乙|3");
  expect(html).toContain("width:50%");
  expect(html).toContain('href="#cite-2"');
  expect(render("Item|Value", "A|0\nB|0")).toContain("width:0%");
});
it.each(["", "-1", "5kg", "1%", "NaN", "3 [1]"])("keeps ambiguous values in a table (%s)", value => {
  expect(render("项目|数值", "甲|2\n乙|" + value)).toContain("<table");
});
it("keeps ordinary comparisons, single rows and oversized tables", () => {
  expect(render("方案|特点", "甲|小\n乙|大")).toContain("<table");
  expect(render("时间|事件", "2020|开始")).toContain("<table");
  expect(render("步骤|操作", "1|提交\n".repeat(31))).toContain("<table");
});

function answer(question: string, markdown: string, complete = true) {
  return renderToStaticMarkup(
    <VisualQuestion question={question} complete={complete}>
      <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeCitations]} components={{
        table: ({ node: _node, ...props }) => <AnswerTable {...props} />,
        ol: ({ node: _node, ...props }) => <AnswerSequence {...props} />,
      }}>{markdown}</Markdown>
    </VisualQuestion>,
  );
}

it("uses the question to disambiguate neutral headers", () => {
  const rows = "部门|本年度\n---|---\n研发 [1]|1,200万元\n市场|600万元";
  const visual = answer("各部门预算差多少？", rows);
  expect(visual).toContain("av-bars");
  expect(visual).toContain("width:50%");
  expect(visual).toContain('href="#cite-1"');
  expect(answer("列出原始记录", rows)).toContain("<table");
});

it("retains descriptive headers, dates, emphasis and citations", () => {
  const bars = answer("哪个部门花得最多？", "部门|**预算（万元）**\n---|---\n甲|**100**\n乙|75");
  expect(bars).toContain("预算（万元）");
  expect(bars).toContain("width:75%");
  const timeline = answer("项目经历了哪些里程碑？", "阶段|说明\n---|---\n2025年3月|启动 [2]\n2026年|验收");
  expect(timeline).toContain("av-timeline");
  expect(timeline).toContain('href="#cite-2"');
});

it("accepts numbered tables and ordinary ordered lists for procedures only", () => {
  const q = "采购审批流程怎么走？";
  expect(answer(q, "序号|办理内容\n---|---\n1|发起\n2|审批")).toContain("av-steps");
  const list = "3. 发起 [2]\n4. 审批";
  expect(answer(q, list)).toContain("av-steps");
  expect(answer(q, list)).toContain('href="#cite-2"');
  expect(answer("主要风险有哪些？", list)).toContain("<ol");
  expect(answer(q, "1. 提交")).toContain("<ol");
});

it.each(["只用文字说明", "请用表格展示", "不要画图", "show as a table"])("honors %s", q => {
  expect(answer(q, "部门|预算\n---|---\n研发|500\n市场|300")).toContain("<table");
});

it.each([
  "部门|预算\n---|---\n甲|300元\n乙|5万元",
  "部门|预算（万元）\n---|---\n甲|300元\n乙|5元",
  "员工|编号\n---|---\n甲|1001\n乙|1002",
  "部门|成本|收入\n---|---|---\n甲|2|4\n乙|3|5",
  "部门|预算\n---|---\n甲|2\n乙|",
  "部门|预算\n---|---\n甲|2\n乙|未提供",
  "成本|收入\n---|---\n100|200\n300|400",
])("keeps incompatible or incomplete comparisons intact: %s", markdown => {
  expect(answer("比较各项数据", markdown)).toContain("<table");
});

it("keeps prose unchanged", () => {
  expect(answer("什么是预算？", "预算是计划。")).toBe("<p>预算是计划。</p>");
});

it("computes shares without losing quantities or citations", () => {
  const html = answer("预算构成如何？", "科室|预算（万元）\n---|---\n甲 [1]|30\n乙|70");
  expect(html).toContain("av-pie");
  expect(html).toContain("30%");
  expect(html).toContain('href="#cite-1"');
});

it.each([
  "类别|占比\n---|---\n甲|20%\n乙|55%",
  "类别|数量\n---|---\n甲|1\n合计|1",
  "类别|数量\n---|---\n甲|0\n乙|0",
  "类别|金额\n---|---\n甲|3元\n乙|5万元",
  "类别|合格率\n---|---\n甲|40%\n乙|60%",
])("rejects misleading pies %s", source => {
  expect(answer("各类别占比如何？", source)).not.toContain("av-pie");
});

it("uses calendar spacing and can plot negative and constant series", () => {
  const html = answer("销售额走势", "日期|销售额\n---|---\n2025-01-01|-1\n2025-01-02|2\n2025-01-05|3");
  expect(html).toContain("av-line");
  expect(html).toContain('cx="128"');
  const flat = answer("趋势", "月份|数量\n---|---\n1月|0\n2月|0");
  expect(flat).toContain("av-line");
  expect(flat).not.toContain("NaN");
});

it.each(["2025-02-29|1\n2025-03-01|2", "2025|2\n2024|1", "2024|1\n2024|2", "2024|4\n2025|缺失",
  "2024|30mg/dL\n2025|4mmol/L"])("does not fabricate a time series %s", body => {
  expect(answer("检验趋势", "日期|指标\n---|---\n" + body)).toContain("<table");
});

it("preserves branches, edge labels, links and loops", () => {
  const html = answer("审核有哪些分支？", "起点|条件|下一步\n---|---|---\n审核|通过 [1]|归档\n审核|退回|补件\n补件|完成|审核");
  expect(html).toContain("av-branch");
  expect(html.match(/class="av-group"/g)).toHaveLength(2);
  expect(html).toContain("查看下游 补件");
  expect(html).toContain('href="#cite-1"');
  expect(answer("系统架构", "源模块|关系|目标模块\n---|---|---\n客户端|请求|网关\n网关|调用|检索")).toContain("av-architecture");
});

it("uses only supplied numerical intervals, including their boundaries", () => {
  const html = answer("对照报告区间", "检验项目|结果|单位|参考区间\n---|---|---|---\n模拟甲 [1]|3|U/L|3-5\n模拟乙|8|U/L|2～6\n模拟丙|1|U/L|2–6");
  for (const value of ["av-labs", "区间内", "高于区间", "低于区间", "#cite-1"]) expect(html).toContain(value);
  for (const row of ["甲|1|U/L|未提供", "甲|<1|U/L|1-5", "甲|2|U/L|5-1", "甲|3||2-4"]) {
    expect(answer("报告解读", "指标|结果|单位|参考区间\n---|---|---|---\n" + row)).toContain("<table");
  }
});

it("keeps clinical events separate from test series and respects opt-out", () => {
  const history = "日期|类别|诊疗事件\n---|---|---\n2025-01-01|门诊|初诊 [2]\n2025-01-05|随访|回访";
  expect(answer("梳理病程", history)).toContain("av-clinical");
  expect(answer("只给表格", history)).not.toContain("av-clinical");
  expect(answer("ALT 怎么变化？", "日期|ALT（U/L）\n---|---\n2025-01-01 [1]|18\n2025-02-01|15")).toContain("检验趋势");
});

const course = "治疗阶段|开始日期|结束日期|说明\n---|---|---|---\n";
const labs = "检验日期|ALT（U/L）|AFP（ng/mL）\n---|---|---\n";
const path = "临床节点|条件|下一步\n---|---|---\n";
const options = "治疗方案|适用条件|风险与局限|证据来源\n---|---|---|---\n";

it("draws overlapping inclusive intervals across leap day and keeps evidence", () => {
  const html = answer("梳理全病程", course + "阶段乙|2024-02-29|2024-03-01|模拟乙\n阶段甲|2024-02-27|2024-02-29|模拟甲 [2]");
  expect(html).toContain("mvk-course");
  expect(html.indexOf("阶段甲")).toBeLessThan(html.indexOf("阶段乙"));
  expect(html).toContain("width:75%");
  expect(html).toContain('href="#cite-2"');
});

it.each(["2026-02-29", "2024-01-01", "进行中"])("rejects invalid or unknown ends %s", end => {
  expect(answer("全病程", course + "阶段甲|2026-02-01|" + end + "|模拟")).toContain("<table");
});

it("aligns separate scales and breaks only the missing series", () => {
  const html = answer("联合趋势", labs + "2026-01-01|3|100\n2026-01-02|—|200\n2026-01-05 [1]|5|300");
  expect(html).toContain("mvk-trends");
  expect(html.match(/<line /g)).toHaveLength(2);
  expect(html).toContain('cx="124"');
  expect(html).toContain('href="#cite-1"');
  expect(html).toContain("ng/mL");
});

it.each(["2026-01-02|<3|8", "2026-01-01|3|8", "2025-12-01|4|4", "2026-01-02|3|2mg/L"])(
  "does not coerce mixed readings or reorder lab dates %s", row => {
    expect(answer("多指标", labs + "2026-01-01|1|9\n" + row)).toContain("<table");
  });

it("rejects duplicate markers with different units", () => {
  expect(answer("联合趋势", labs.replace("AFP", "ALT") + "2026-01-01|1|9\n2026-01-02|1|3")).toContain("<table");
});

it("renders a hierarchy with no branch selected", () => {
  const html = answer("临床路径", path + "评估|完整 [1]|复核\n评估|缺失|补充\n复核|完成|记录");
  expect(html).toContain("mvk-tree");
  expect(html).toContain("<details");
  expect(html).toContain('href="#cite-1"');
});

it.each(["甲|一|乙\n乙|二|甲", "甲|一|乙\n丙|二|丁", "甲|一|乙\n甲|二|丙\n丙|三|乙",
  "甲|一|乙\n丙|二|丁\n丁|三|丙"])("preserves non-tree pathways %s", rows => {
  expect(answer("临床路径", path + rows)).toContain("<table");
});

it("transposes options and preserves citation-only evidence", () => {
  const md = options + "模拟甲|条件甲|局限甲|[1]\n模拟乙|条件乙|未提供|[2]";
  const html = answer("比较治疗方案", md);
  expect(html).toContain("mvk-matrix");
  expect(html).toContain('href="#cite-2"');
  expect(html).not.toContain("[citation]");
  expect(html).toContain("未提供");
  expect(answer("只给表格", md)).not.toContain("mvk-matrix");
});

it("leaves an unrelated numeric table alone", () => {
  expect(answer("比较部门", "日期|预算（元）|支出（元）\n---|---|---\n2024-01-01|2|1\n2024-01-02|3|2")).toContain("<table");
});

const medication = "药物|开始日期|结束日期|剂量|频次\n---|---|---|---|---\n";
const survival = "随访时间（月）|事件\n---|---\n";
const roc = "真实标签|预测分数\n---|---\n";
const fan = "预测步（模拟指标）|P05|P10|P50|P90|P95\n---|---|---|---|---|---\n";

it("keeps distinct doses and source links on a medication timeline", () => {
  const html = answer("梳理用药史", medication + "模拟甲 [1]|2025-01-01|2025-01-03|剂量甲|每日\n模拟甲|2025-01-04|2025-01-08|剂量乙|每日");
  expect(html).toContain("mvk-medications");
  expect(html).toContain("剂量乙");
  expect(html).toContain('href="#cite-1"');
  expect(answer("用药史", medication + "模拟乙|2025-01-03|至今|未知|未知")).toContain("<table");
});

it("handles tied events before censoring and sorts complete follow-up records", () => {
  const rows = riskTable([{ time: 5, event: 1 }, { time: 2, event: 0 }, { time: 2, event: 1 }, { time: 7, event: 0 }])!;
  expect(kaplanMeier(rows)?.map(p => p.survival)).toEqual([0.75, 0.375, 0.375]);
  const html = answer("生存分析", survival + "5|1\n2|0\n2|1\n7 [2]|0");
  expect(html).toContain("mvk-km");
  expect(html).toContain("37.5%");
  expect(html).toContain('href="#cite-2"');
  expect(answer("生存分析", "随访时间(月)|在险人数|事件数|删失数\n---|---|---|---\n2|4|1|1\n5|2|1|0")).toContain("37.5%");
});

it("computes AUC from tied scores and explicit ROC coordinates", () => {
  expect(rocArea(rocFromScores([{ label: 1, score: .2 }, { label: 0, score: .2 }])!)).toBe(.5);
  expect(answer("ROC", roc + "1|0.9\n0|0.7\n1|0.4\n0|0.1")).toContain("AUC 0.7500");
  expect(answer("ROC", "FPR|TPR\n---|---\n0|0\n0.25|0.75\n1|1")).toContain("AUC 0.7500");
});

it("draws supplied nested intervals and the median, with no inferred bounds", () => {
  const html = answer("预测轨迹", fan + "1|1|2|3|4|5\n3|0|1|4|5|7");
  expect(html.match(/<polygon/g)).toHaveLength(2);
  expect(html).toContain("P50 4");
  expect(answer("预测轨迹", "预测日期|P10|P50|P90\n---|---|---|---\n2025-01-01|0|1|2\n2025-01-03|0|1|2")).toContain("mvk-fan");
});

it.each([
  survival + "1|2\n3|0", survival + "1|1\n-3|0",
  "随访时间(月)|在险人数|事件数|删失数\n---|---|---|---\n2|4|1|1\n5|4|1|0",
  roc + "1|0.9\n1|0.1", roc + "2|0.9\n0|0.1",
  "FPR|TPR\n---|---\n0|0\n0.25|0.75",
  "FPR|TPR\n---|---\n0|0\n0.3|0.9\n0.5|0.4\n1|1",
  "真实标签|预测概率\n---|---\n1|3\n0|0.2",
  fan + "1|1|3|2|4|5\n2|1|2|3|4|5",
  fan + "1|1|2|3|4|5\n1|1|2|3|4|5",
  fan.replace("P95", "P99") + "1|1|2|3|4|5\n2|1|2|3|4|5",
  "预测步|P50\n---|---\n1|3\n2|5",
])("leaves invalid statistical data as a table: %s", md => {
  expect(answer("分析资料", md)).toContain("<table");
});

it("waits for complete answers, respects opt-out and never silently cuts a cohort", () => {
  const md = roc + "1|1\n0|0";
  expect(answer("ROC", md, false)).toContain("<table");
  expect(answer("只要表格", md)).toContain("<table");
  expect(answer("ROC", roc + "1|1\n0|0\n".repeat(20))).toContain("mvk-roc");
  expect(answer("ROC", roc + "1|1\n0|0\n".repeat(251))).toContain("<table");
});

const anatomy = "器官|病灶|具体部位|大小|描述与来源\n---|---|---|---|---\n";
const lesion = "肝脏|低密度灶 A|S6 段|12 × 9 mm|性质待定 [1]";
it("links multiple findings to the same organ without losing details or evidence", () => {
  const html = answer("病灶在哪里？", anatomy + lesion + "\n肝|结节 B|S3 段|7 mm|[2]");
  expect(html).toContain("mvk-map");
  expect(html).toContain("肝脏 · 2");
  expect(html.match(/class="mvk-finding"/g)).toHaveLength(2);
  expect(html.match(/class="mvk-organ linked"/g)).toHaveLength(1);
  for (const s of ["S6 段", "12 × 9 mm", "性质待定", "#cite-1", "#cite-2"]) expect(html).toContain(s);
});

it("preserves patient laterality in English and Chinese", () => {
  const html = answer("器官定位", anatomy + "右肺|结节|上叶|6 mm|待查\n左肾|囊性灶|下极|12 mm|待查");
  expect(html).toContain('data-organ="rightLung" class="mvk-organ linked"');
  expect(html).toContain('data-organ="leftKidney" class="mvk-organ linked"');
  expect(html).toContain("患者右");
  expect(answer("Map lesions", "Organ|Lesion|Location\n---|---|---\nLeft lung|A|Upper lobe"))
    .toContain('data-organ="leftLung" class="mvk-organ linked"');
});

it.each([
  "肺|结节|上叶", "双肺|多发结节|双侧", "肝门淋巴结|结节|肝门区",
  "左肺|结节|右肺上叶", "右肾|囊肿|左侧", "肺|病灶|未提及", "肝脏|未见异常|未提及",
  "右肺|未见明显结节|右上叶", "左肾|囊性灶|双肾", "肝左叶|低密度灶|右叶",
])("keeps uncertain or negative rows off the map: %s", row => {
  const extra = row + "|未提及|[3]";
  expect(answer("病灶分布", anatomy + extra)).toContain("<table");
  const html = answer("病灶分布", anatomy + lesion + "\n" + extra);
  expect(html).toContain("未定位 · 1");
  expect(html).toContain("#cite-3");
  expect(html.match(/class="mvk-organ linked"/g)).toHaveLength(1);
});

it("does not map incomplete answers, malformed tables or an explicit table request", () => {
  expect(answer("器官定位", anatomy + lesion, false)).toContain("<table");
  expect(answer("用表格展示病灶", anatomy + lesion)).toContain("<table");
  expect(answer("器官定位", anatomy + "肝脏|结节")).toContain("<table");
  expect(answer("器官定位", "器官|数量\n---|---\n肝脏|5")).toContain("<table");
});

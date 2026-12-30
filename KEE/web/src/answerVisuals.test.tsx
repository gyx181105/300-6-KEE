import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { expect, it } from "vitest";
import { rehypeCitations } from "./citations";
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

function answer(question: string, markdown: string) {
  return renderToStaticMarkup(
    <VisualQuestion question={question}>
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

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

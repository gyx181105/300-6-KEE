import { renderToStaticMarkup } from "react-dom/server";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { expect, it } from "vitest";
import { rehypeCitations } from "./citations";
import { AnswerTable } from "./ui/answer-visuals";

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

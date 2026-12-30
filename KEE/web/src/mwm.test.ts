import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Trajectory } from "./ui/mwm/Trajectory";
import { describe, it, expect } from "vitest";
import { parseQuestion, checkResult } from "./ui/mwm/question";
describe("MWM 合成患者", () => {
  it("按问题中出现的顺序选择指标", () => {
    const q = parseQuestion("未来三个周期，肌酐和 AFP 会怎么变化？");
    expect(q.requested.map((m) => m[0])).toEqual(["creatinine", "afp"]);
    expect(q.horizon).toBe(3);
    expect(q.interval_days).toBe(30);
  });
  it("按完整步长换算天数与月份", () => {
    expect(parseQuestion("每60天一次，推演两步肌酐和肝功能")).toMatchObject({
      interval_days: 60,
      horizon: 2,
    });
    expect(parseQuestion("未来三个月的肿瘤直径")).toMatchObject({ horizon: 3 });
    expect(parseQuestion("ALT 未来120天")).toMatchObject({ horizon: 4 });
    expect(parseQuestion("白蛋白下个月怎么变")).toMatchObject({ horizon: 1 });
  });
  it.each([
    "未来6个周期 AFP",
    "AFP 每15天一次",
    "半年后肌酐",
    "AFP 未来45天",
    "化疗后 AFP",
    "复发概率",
    "推演血压",
    "AFP 每120天推演三个月",
    "ALT 3步或4步",
  ])("拒绝超范围或不支持的问题 %s", (s) =>
    expect(() => parseQuestion(s)).toThrow(),
  );
  it("拒绝串患者、缺步和错位日期", () => {
    const r = {
      patient_id: "SYN1",
      history: [{ day: 10, features: { afp: null } }],
      start_day: 10,
      predictions: [{ day: 40, features: { afp: 0 } }],
    };
    expect(checkResult(r, "SYN1", 1, 30)).toBe(r);
    expect(() => checkResult(r, "SYN2", 1, 30)).toThrow();
    expect(() => checkResult(r, "SYN1", 2, 30)).toThrow();
    expect(() => checkResult(r, "SYN1", 1, 60)).toThrow();
  });
});

it("仅绘制完整且包含预测值的区间，不填补缺失基线", () => {
  const question = "预测 AFP 未来两步";
  const plan = parseQuestion(question);
  const data = {
    patient_id: "SYN",
    start_day: 0,
    history: [{ day: 0, features: { afp: null } }],
    predictions: [30, 60].map((day) => ({
      day,
      features: { afp: 1 },
      intervals: { "90": { afp: { lower: 0, upper: 2 } } },
    })),
  };
  const render = () =>
    renderToStaticMarkup(createElement(Trajectory, { question, plan, data }));
  expect(render()).toContain("90% 预测区间");
  expect(render()).toContain("— → 1");
  data.predictions[0].intervals["90"].afp.lower = 1.2;
  expect(render()).not.toContain("<polygon");
});

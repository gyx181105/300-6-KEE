export const metrics = [
  ["afp", "甲胎蛋白", "ng/mL", "肝脏", /afp|甲胎蛋白|肝脏|肝癌/i],
  [
    "tumor_size_cm",
    "肿瘤直径",
    "cm",
    "肝脏",
    /直径|大小|尺寸|肿瘤(?!数|个)|病灶(?!数|个)|tumor.size/i,
  ],
  ["tumor_number", "肿瘤数量", "个", "肝脏", /数量|个数|tumor.number/i],
  ["alt", "谷丙转氨酶", "U/L", "肝脏", /\balt\b|谷丙|丙氨酸|肝功能/i],
  ["ast", "谷草转氨酶", "U/L", "肝脏", /\bast\b|谷草|天冬氨酸|肝功能/i],
  ["tbil", "总胆红素", "μmol/L", "肝脏", /tbil|胆红素|肝功能/i],
  ["albumin", "白蛋白", "g/L", "肝脏", /albumin|\balb\b|白蛋白|肝功能/i],
  ["creatinine", "肌酐", "mg/dL", "双肾", /肌酐|肾|creatinine/i],
  ["platelet", "血小板", "×10⁹/L", "全身", /platelet|plt|血小板/i],
  ["inr", "INR", "", "全身", /inr|凝血|国际标准化比值/i],
] as const;
export type Metric = (typeof metrics)[number];
export function parseQuestion(raw: string) {
  const text = raw
    .trim()
    .normalize("NFKC")
    .replace(/随访周期|预测周期/g, "周期")
    .replace(/下个(?:月|周期)/g, (s) => "1" + s.slice(2))
    .replace(/每月/g, "每30天")
    .replace(/无干预|不干预|不治疗|无治疗/g, "")
    .replace(/[一二三四五六七八九两](?=\s*个?\s*(周期|月|步))/g, (s) =>
      s === "两" ? "2" : String("零一二三四五六七八九".indexOf(s)),
    );
  if (
    !text ||
    /方案|干预|剂量|给药|用药|治疗|手术|介入|TACE|化疗|免疫|靶向|生存|概率|确诊|诊断|复发|风险|比较|对比|建议|药物|treatment|dose/i.test(
      text,
    )
  )
    throw Error("仅支持合成患者的无干预指标推演，请询问指标趋势。");
  const matches = metrics
    .map((metric) => ({ metric, i: text.search(metric[4]) }))
    .filter((x) => x.i >= 0)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.metric);
  if (
    /血糖|血压|心率|血脂|尿酸|白细胞|红细胞|血红蛋白|心脏|肺部|glucose/i.test(
      text,
    )
  )
    throw Error(
      "此版本没有该指标，支持 AFP、肿瘤大小、肝功能、肌酐、血小板和 INR 等。",
    );
  if (!matches.length && !/推演|指标|病情|轨迹|forecast/i.test(text))
    throw Error("请指定要推演的指标，例如 AFP、肌酐或肿瘤直径。");
  const gap = text.match(/每(?:隔|周期)?\s*(\d+)\s*天/);
  const rest = text.replace(gap?.[0] ?? "", "");
  const count = rest.match(
    /(\d+)\s*(?:个\s*)?(周期|步|月|天|months?|steps?|days?)/i,
  );
  const interval_days = Number(gap?.[1] ?? 30);
  const unit = count?.[2] ?? "";
  const horizon =
    (Number(count?.[1] ?? 5) *
      (/月|month/i.test(unit)
        ? 30
        : /天|day/i.test(unit)
          ? 1
          : interval_days)) /
    interval_days;
  if (
    /年|星期|周(?!期)|[十百千半]|\d\.\d|[-−]\d|每隔(?!\s*\d+\s*天)/.test(
      text,
    ) ||
    /\d+\s*(?:个\s*)?(周期|步|月|天|months?|steps?|days?)/i.test(
      rest.replace(count?.[0] ?? "", ""),
    ) ||
    !Number.isInteger(horizon) ||
    horizon < 1 ||
    horizon > 5 ||
    interval_days < 30 ||
    interval_days > 120
  )
    throw Error("请使用 1–5 个完整周期，每周期 30–120 天。月份按 30 天计算。");
  return {
    horizon,
    interval_days,
    requested: matches.length ? matches : [metrics[0]],
  };
}
export type Point = {
  day: number;
  features: Record<string, number | null>;
  intervals?: Record<string, Record<string, { lower: number; upper: number }>>;
};
export type Result = {
  patient_id: string;
  history: Point[];
  predictions: Point[];
  start_day: number;
  model_version?: string;
  calibrated?: boolean;
  interval_method?: string;
  coverage_warning?: string;
  warning?: string;
};
export function checkResult(
  r: Result,
  pid: string,
  horizon: number,
  days: number,
) {
  if (
    r.patient_id !== pid ||
    !Number.isFinite(r.start_day) ||
    r.history?.at(-1)?.day !== r.start_day ||
    r.predictions?.length !== horizon ||
    r.predictions.some(
      (p, i) =>
        !Number.isFinite(p.day) ||
        Math.abs(p.day - r.start_day - (i + 1) * days) > 0.01 ||
        !p.features ||
        !metrics.some(([k]) => Number.isFinite(p.features[k])),
    )
  )
    throw Error("模型返回的时间轴或指标不完整，请检查服务版本。");
  return r;
}

import { isFutureHourBucket } from "@/lib/dates";

export type PlotPoint = Record<string, string | number | null> & {
  bucket: string;
  coverage?: string | null;
};

function numeric(value: string | null | undefined) {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function plotSeries(
  data: Array<Record<string, string | null>>,
  keys: string[],
): PlotPoint[] {
  return data.map((point) => {
    const next: PlotPoint = { bucket: String(point.bucket ?? ""), coverage: point.coverage };
    for (const key of keys) {
      const alias =
        key === "modelCalls"
          ? point.modelCalls ?? point.model_calls
          : key === "inputTokens"
            ? point.inputTokens ?? point.input_tokens
            : key === "outputTokens"
              ? point.outputTokens ?? point.output_tokens
              : point[key];
      const raw = alias ?? (point.coverage === "zero" ? "0" : null);
      next[key] = raw;
      next[key === "searches" ? "searchesPlot" : key === "modelCalls" || key === "model_calls" ? "modelPlot" : `${key}Plot`] =
        point.coverage === "none" ? null : numeric(raw);
    }
    return next;
  });
}

export function seriesHasGap(rows: PlotPoint[], keys: string[]): boolean {
  return rows.some((row) => {
    if (isFutureHourBucket(String(row.bucket))) return false;
    if (row.coverage === "none") return true;
    return keys.some((key) => {
      const plotKey = key === "searches" ? "searchesPlot" : key === "modelCalls" || key === "model_calls" ? "modelPlot" : `${key}Plot`;
      return row[plotKey] == null;
    });
  });
}

export function latencyText(samples: string | null | undefined, p50: string | null | undefined, p95: string | null | undefined) {
  if (!samples || samples === "0") return "—";
  return `${p50 ?? "—"} / ${p95 ?? "—"} ms`;
}

export function sparkValues(rows: PlotPoint[], plotKey: string): number[] {
  return rows.map((row) => (typeof row[plotKey] === "number" ? (row[plotKey] as number) : Number.NaN));
}

import { describe, expect, it } from "vitest";
import { formatBytes, formatBytePair, formatQuotaPair, formatStamp, knownFlag, relativeTime } from "@/lib/format";
import { pageControls } from "@/lib/nav";
import { pageRisks, sortRisks } from "@/lib/risks";
import { latencyText, plotSeries, seriesHasGap } from "@/lib/chart";
import { httpErrorMessage } from "@/lib/http-error";
import { chunkCheck } from "@/lib/metrics";

describe("display helpers", () => {
  it("formats Shanghai timestamps as YYYY-MM-DD HH:mm", () => {
    expect(formatStamp("2026-12-26T16:05:00.000Z")).toBe("2026-12-27 00:05");
  });

  it("keeps used and limit on the same storage unit", () => {
    expect(formatBytePair(String(2 * 1024 ** 3), String(10 * 1024 ** 3))).toBe("2.00 / 10.00 GiB");
    expect(formatBytes(String(2 * 1024 ** 3))).toBe("2.00 GiB");
    expect(formatQuotaPair("storage", String(2 * 1024 ** 3), String(10 * 1024 ** 3))).toBe("2.00 / 10.00 GiB");
  });

  it("does not treat unknown flags as 否", () => {
    expect(knownFlag(null)).toBe("未知");
    expect(knownFlag(true)).toBe("是");
    expect(knownFlag(false)).toBe("否");
  });

  it("shows relative activity with an exact stamp available separately", () => {
    expect(relativeTime("2026-12-27T02:00:00+08:00", new Date("2026-12-27T02:03:00+08:00"))).toBe("3 分钟前");
  });
});

describe("page controls", () => {
  it("shows date and granularity only where the spec allows", () => {
    expect(pageControls("/overview")).toEqual({ time: "range", granularity: true, snapshot: false });
    expect(pageControls("/usage")).toEqual({ time: "range", granularity: false, snapshot: false });
    expect(pageControls("/tenants/abc")).toEqual({ time: "none", granularity: false, snapshot: false });
    expect(pageControls("/tenants")).toEqual({ time: "none", granularity: false, snapshot: true });
    expect(pageControls("/system")).toEqual({ time: "none", granularity: false, snapshot: true });
  });
});

describe("risk list", () => {
  const rows = [
    { orgId: "b", resource: "storage", risk: "warn", used: "80", limit: "100", ratio: 0.8 },
    { orgId: "a", resource: "documents", risk: "closed_with_usage", used: "3", limit: "0", ratio: null },
    { orgId: "a", resource: "searches", risk: "reached", used: "120", limit: "100", ratio: 1.2 },
  ];

  it("sorts closed usage first, then reached, then ratio", () => {
    expect(sortRisks(rows).map((row) => `${row.orgId}:${row.resource}`)).toEqual([
      "a:documents",
      "a:searches",
      "b:storage",
    ]);
  });

  it("paginates the sorted full list once", () => {
    const many = Array.from({ length: 26 }, (_, index) => ({
      orgId: `org-${String(index).padStart(2, "0")}`,
      resource: "storage",
      risk: "warn",
      used: "80",
      limit: "100",
      ratio: 0.8,
    }));
    const first = pageRisks(many, 1, 25);
    const second = pageRisks(many, 2, 25);
    expect(first.items).toHaveLength(25);
    expect(second.items).toHaveLength(1);
    expect(new Set(many.map((row) => row.orgId)).size).toBe(26);
  });

  it("keeps two risks from the same tenant on separate pages after sorting", () => {
    const rows = Array.from({ length: 25 }, (_, index) => ({
      orgId: `org-${String(index).padStart(2, "0")}`,
      resource: "storage",
      risk: "warn",
      used: "80",
      limit: "100",
      ratio: 0.8,
    }));
    rows.push({ orgId: "org-00", resource: "documents", risk: "reached", used: "10", limit: "10", ratio: 1 });
    const first = pageRisks(rows, 1, 25);
    const second = pageRisks(rows, 2, 25);
    expect(first.items).toHaveLength(25);
    expect(second.items).toHaveLength(1);
    expect(new Set(rows.map((row) => row.orgId)).size).toBe(25);
    expect(first.items[0]?.risk).toBe("reached");
  });
});

describe("chart series", () => {
  it("plots search and model calls on one zero-based scale", () => {
    const plotted = plotSeries(
      [
        { bucket: "2026-12-01", coverage: "value", searches: "6000", modelCalls: "2000" },
        { bucket: "2026-12-02", coverage: "none", searches: null, modelCalls: null },
      ],
      ["searches", "modelCalls"],
    );
    expect(plotted[0]?.searchesPlot).toBe(6000);
    expect(plotted[0]?.modelPlot).toBe(2000);
    expect(plotted[1]?.searchesPlot).toBeNull();
    expect(seriesHasGap(plotted, ["searches"])).toBe(true);
  });

  it("plots user registrations without treating missing meter coverage as a gap", () => {
    const plotted = plotSeries(
      [
        { bucket: "2026-12-25", coverage: "value", newUsers: "2" },
        { bucket: "2026-12-26", coverage: "zero", searches: "0" },
      ],
      ["newUsers"],
    );
    expect(plotted[0]?.newUsersPlot).toBe(2);
    expect(plotted[1]?.newUsers).toBe("0");
    expect(plotted[1]?.newUsersPlot).toBe(0);
    expect(seriesHasGap(plotted, ["newUsers"])).toBe(false);
  });

  it("plots known input and output tokens from daily fields", () => {
    const plotted = plotSeries(
      [{ bucket: "2026-12-27", coverage: "value", input_tokens: "19507", output_tokens: "375" }],
      ["inputTokens", "outputTokens"],
    );
    expect(plotted[0]?.inputTokens).toBe("19507");
    expect(plotted[0]?.outputTokens).toBe("375");
    expect(plotted[0]?.inputTokensPlot).toBe(19507);
    expect(plotted[0]?.outputTokensPlot).toBe(375);
  });

  it("does not warn about an unused series", () => {
    expect(
      seriesHasGap(
        plotSeries([{ bucket: "2026-12-01", coverage: "value", searches: "3", modelCalls: null }], ["searches"]),
        ["searches"],
      ),
    ).toBe(false);
  });

  it("renders empty latency as an em dash", () => {
    expect(latencyText("0", "12", "20")).toBe("—");
    expect(latencyText("4", "12", "20")).toBe("12 / 20 ms");
  });
});

describe("http errors", () => {
  it("maps status codes to operator messages", () => {
    expect(httpErrorMessage(400, "日期无效")).toContain("筛选");
    expect(httpErrorMessage(403)).toContain("无权");
    expect(httpErrorMessage(413)).toContain("缩小");
    expect(httpErrorMessage(429)).toContain("稍后");
    expect(httpErrorMessage(503)).toContain("重试");
  });
});

describe("chunk check", () => {
  it("does not claim consistency when active chunks are unknown", () => {
    expect(chunkCheck("10", null, false)).toBe("未知");
    expect(chunkCheck("10", "10", false)).toBe("一致");
    expect(chunkCheck("10", "8", true)).toBe("切片差异");
  });
});

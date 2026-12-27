import { describe, expect, it } from "vitest";
import { addDecimalStrings, sumSeriesField } from "@/lib/counts";
import { formatCount } from "@/lib/format";
import { hrefFor, pageTitle } from "@/lib/nav";
import { quotaText } from "@/components/QuotaBar";

describe("ops ui helpers", () => {
  it("keeps large decimal counts exact", () => {
    expect(addDecimalStrings("9007199254740992", "1")).toBe("9007199254740993");
    expect(formatCount("9007199254740993")).toBe("9,007,199,254,740,993");
  });

  it("refuses to fill missing buckets with zero", () => {
    expect(
      sumSeriesField(
        [
          { coverage: "value", searches: "3", model_calls: "1" },
          { coverage: "none", searches: null, model_calls: null },
        ],
        "searches",
      ),
    ).toEqual({ total: "3", incomplete: true });
    expect(
      sumSeriesField(
        [
          { coverage: "none", searches: null, model_calls: null },
          { coverage: "none", searches: null, model_calls: null },
        ],
        "model_calls",
        "modelCalls",
      ),
    ).toEqual({ total: null, incomplete: true });
    expect(
      sumSeriesField(
        [
          { coverage: "value", searches: "3", model_calls: "2" },
          { coverage: "zero", searches: "0" },
        ],
        "model_calls",
        "modelCalls",
      ),
    ).toEqual({ total: "2", incomplete: false });
  });

  it("forwards only supported query keys across modules", () => {
    const current = new URLSearchParams("from=2026-01-01&to=2026-01-30&channel=search&page=2&risk=warn");
    expect(hrefFor("/overview", current)).toBe("/overview?from=2026-01-01&to=2026-01-30");
    expect(hrefFor("/usage", current, { channel: "model" })).toContain("channel=model");
    expect(hrefFor("/usage", current, { channel: "model" })).not.toContain("page=");
    expect(hrefFor("/tenants", current)).toBe("/tenants?risk=warn");
    expect(hrefFor("/assets", current)).toBe("/assets");
    expect(hrefFor("/resources", current)).toBe("/resources?risk=warn");
    expect(pageTitle("/tenants/abc")).toBe("用户详情");
  });

  it("keeps quota bar at 100% while showing overflow text", () => {
    const text = quotaText("100", "102");
    expect(text.width).toBe(100);
    expect(text.label).toBe("102.0%");
    expect(quotaText(null, "10").label).toBe("不限");
    expect(quotaText("0", "3").label).toBe("未开放且有占用");
  });
});

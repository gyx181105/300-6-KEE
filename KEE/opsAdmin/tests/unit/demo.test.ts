import { describe, expect, it, vi } from "vitest";
import { parseListFilters } from "@/lib/filters";
import { sumSeriesField } from "@/lib/counts";
import * as demo from "@/server/demo";
import { buildDataset, shiftDay, split } from "@/server/demo/dataset";

vi.mock("server-only", () => ({}));

const data = buildDataset(Date.parse("2026-12-30T15:20:00+08:00"));
const filters = (extra: Record<string, string> = {}, d = data) =>
  parseListFilters({ from: shiftDay(d.today, -29), to: d.today, ...extra });
const sum = (rows: Array<Record<string, unknown>>, key: string) => rows.reduce((acc, row) => acc + Number(row[key] ?? 0), 0);

describe("demo dataset", () => {
  it("splits integers exactly", () => {
    expect(split(10, [1, 1, 1]).reduce((a, b) => a + b)).toBe(10);
    expect(split(5, [10, 1], [2, 8])).toEqual([2, 3]);
  });

  it("is deterministic and keeps ids across days", () => {
    expect(buildDataset(data.now).tenants[0]).toEqual(data.tenants[0]);
    const later = buildDataset(Date.parse("2027-03-01T00:00:00+08:00"));
    expect(later.tenants.map((t) => t.orgId)).toEqual(data.tenants.map((t) => t.orgId));
    expect(demo.getOverview(filters({ from: later.today }, later), later).series).toHaveLength(24);
  });

  it("keeps quotas and context counts plausible", () => {
    expect(data.kbs.length).toBeGreaterThan(100);
    for (const t of data.tenants) {
      expect(() => filters({ orgId: t.orgId, kbId: t.kbs[0].kbId })).not.toThrow();
      if (t.plan.searches != null) expect(t.monthSearches).toBeLessThanOrEqual(t.plan.searches);
      for (const kb of t.kbs) {
        expect(kb.readyDocs).toBeGreaterThan(0);
        expect(kb.contextReady + kb.contextQueued + kb.contextRunning + kb.contextFailed).toBeLessThanOrEqual(kb.contextEligible);
      }
    }
    const resources = demo.getResources(filters(), data);
    expect(new Set(resources.risks.map((r) => r.risk))).toEqual(new Set(["warn", "high", "reached"]));
    expect(resources.expiring7.length).toBeGreaterThan(0);
    expect(resources.expired.length).toBeGreaterThan(0);
  });
});

describe("demo queries", () => {
  it("agrees across overview, usage and resources", () => {
    for (const f of [filters(), filters({ granularity: "week" }), filters({ granularity: "month" }), filters({ from: data.today })]) {
      const overview = demo.getOverview(f, data);
      const search = demo.getUsage({ ...f, channel: "search" }, data);
      const model = demo.getUsage({ ...f, channel: "model" }, data);
      expect(sumSeriesField(overview.series.filter((p) => p.coverage !== "none"), "searches").total).toBe(search.searches);
      expect(sumSeriesField(overview.series.filter((p) => p.coverage !== "none"), "input_tokens").total).toBe(model.inputTokens);
      expect(sum(overview.userSeries, "newUsers")).toBe(Number(overview.snapshots.newTenants));
      expect(sum(model.labels ?? [], "calls")).toBe(Number(model.modelCalls));
      expect(sum(model.labels ?? [], "outputTokens")).toBe(Number(model.outputTokens));
      const api = demo.getUsage(f, data);
      if (!("routes" in api) || !api.routes) throw new Error("expected api usage");
      expect(sum(api.routes, "failed")).toBe(Number(api.failed));
      expect(Number(api.p95)).toBeGreaterThan(Number(api.p50));
    }
    expect(demo.getOverview(filters(), data).snapshots.billedStorage).toBe(demo.getResources(filters(), data).billedStorage);
  });

  it("filters, sorts and pages tenants", () => {
    const all = demo.listTenants(filters({ pageSize: "100", sort: "searches" }), data);
    expect(Number(all.items[0].searches)).toBeGreaterThanOrEqual(Number(all.items[1].searches));
    expect(demo.listTenants(filters({ page: "2" }), data).items).toHaveLength(data.tenants.length - 25);
    expect(demo.listTenants(filters({ q: "医疗" }), data).items).toHaveLength(1);
    expect(demo.listTenants(filters({ status: "disabled" }), data).total).toBe("2");
    expect(demo.listTenants(filters({ application: "未绑定应用" }), data).items.every((t) => t.application == null)).toBe(true);
    expect(demo.listTenants(filters({ risk: "reached" }), data).items.length).toBeGreaterThan(0);
  });

  it("serves details and rejects unknown ids", () => {
    const [a, b] = data.tenants;
    const detail = demo.getTenant(a.orgId, filters(), data);
    expect(detail.events).toHaveLength(50);
    expect(demo.getKb(a.orgId, a.kbs[0].kbId, data).kbId).toBe(a.kbs[0].kbId);
    expect(() => demo.getKb(b.orgId, a.kbs[0].kbId, data)).toThrow();
    expect(() => demo.getTenant("missing", filters(), data)).toThrow();
  });

  it("pages events without overlap", () => {
    const first = demo.listEvents(filters(), undefined, data);
    const second = demo.listEvents(filters(), first.nextCursor!, data);
    const ids = new Set([...first.items, ...second.items].map((e) => e.id));
    expect(ids.size).toBe(50);
  });

  it("routes services to demo data only when enabled", async () => {
    const services = await import("@/server/services");
    vi.stubEnv("KEE_OPS_DATABASE_URL", "");
    vi.stubEnv("KEE_OPS_DEMO", "");
    await expect(services.getSystem()).rejects.toThrow();
    vi.stubEnv("KEE_OPS_DEMO", "true");
    await expect(services.getSystem()).resolves.toMatchObject({ database: "ok" });
    vi.unstubAllEnvs();
  });
});

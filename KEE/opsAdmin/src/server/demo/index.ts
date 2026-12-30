// 演示模式下替代 services.ts 的查询。返回结构与真实查询保持一致。
import type { ListFilters } from "@/lib/filters";
import { eventWindow, fillCalendar, hourBucket, isTodayRange, todayIncomplete, type Granularity } from "@/lib/dates";
import { activeRate, contextCoverage, errorRate, formatSourceTokens, modelCoverage, quotaRatio, quotaRisk } from "@/lib/metrics";
import { sortRisks } from "@/lib/risks";
import { OpsError } from "../errors";
import {
  DAY_MS,
  HOUR_MS,
  MODELS,
  ROUTES,
  addTraffic,
  dayOf,
  dayStart,
  demoDataset,
  emptyTraffic,
  hash,
  hourOf,
  hourWeights,
  rng,
  shiftDay,
  split,
  splitModels,
  type Daily,
  type Dataset,
  type Kb,
  type Tenant,
  type Traffic,
} from "./dataset";

const S = String;
const iso = (ms: number) => new Date(ms).toISOString();
const nullable = (value: number | null) => (value == null ? null : S(value));
const sum = <T>(rows: T[], pick: (row: T) => number) => rows.reduce((acc, row) => acc + pick(row), 0);

function range(filters: ListFilters) {
  const window = eventWindow(filters.from, filters.to);
  return { start: Date.parse(window.startIso), end: Date.parse(window.endIso) };
}

function inRange(tenant: Tenant, filters: ListFilters): Daily[] {
  return tenant.daily.filter((row) => row.day >= filters.from && row.day <= filters.to);
}

function total(rows: Traffic[]): Traffic {
  return rows.reduce<Traffic>((acc, row) => addTraffic(acc, row), emptyTraffic());
}

function scoped(data: Dataset, filters: ListFilters): Tenant[] {
  return filters.orgId ? data.tenants.filter((t) => t.orgId === filters.orgId) : data.tenants;
}

function page<T>(rows: T[], filters: ListFilters): T[] {
  const start = (filters.page - 1) * filters.pageSize;
  return rows.slice(start, start + filters.pageSize);
}

function bucketOf(day: string, granularity: Granularity): string {
  if (granularity === "month") return `${day.slice(0, 7)}-01`;
  if (granularity === "week") return shiftDay(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  return day;
}

function groupTraffic(rows: Daily[], granularity: Granularity, hourly: boolean): Array<[string, Traffic]> {
  const groups = new Map<string, Traffic>();
  const add = (bucket: string, row: Traffic) => {
    const group = groups.get(bucket) ?? emptyTraffic();
    groups.set(bucket, addTraffic(group, row));
  };
  for (const row of rows) {
    if (hourly) row.hours?.forEach((hour, h) => add(hourBucket(row.day, h), hour));
    else add(bucketOf(row.day, granularity), row);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

function countBy<T>(rows: T[], key: (row: T) => string): Array<[string, number]> {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1);
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b));
}

/* ---------- 事件样本：每个用户每天最多抽 60 条，只用于事件列表 ---------- */

type DemoEvent = {
  id: string;
  at: number;
  tenant: Tenant;
  kind: "api" | "search" | "model";
  label: string;
  status: number;
  elapsed: number | null;
  input: number;
  output: number;
  known: boolean;
};

const EVENTS_PER_DAY = 60;

function pick<T>(items: T[], weights: number[], roll: number): T {
  let left = roll * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i += 1) {
    left -= weights[i];
    if (left <= 0 && weights[i] > 0) return items[i];
  }
  return items[items.length - 1];
}

function eventId(at: number, tenant: number, seq: number): string {
  const hex = (value: number, size: number) => value.toString(16).padStart(size, "0");
  return `de300000-${hex(tenant, 4)}-4${hex(seq, 3)}-a000-${hex(at, 12)}`;
}

function parseEventId(id: string): { at: number; id: string } | null {
  const match = /^de300000-[0-9a-f]{4}-4[0-9a-f]{3}-a000-([0-9a-f]{12})$/.exec(id);
  return match ? { at: parseInt(match[1], 16), id } : null;
}

const newestFirst = (a: { at: number; id: string }, b: { at: number; id: string }) => b.at - a.at || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

function dayEvents(data: Dataset, tenant: Tenant, row: Daily): DemoEvent[] {
  const next = rng(hash(`events:${tenant.index}:${row.day}`));
  const count = Math.min(EVENTS_PER_DAY, row.calls + row.searches + row.modelCalls);
  const start = dayStart(row.day);
  const weights = row.hours ? row.hours.map((h) => h.calls + h.searches + h.modelCalls) : hourWeights();
  const hours = weights.map((_, h) => h);
  const floor = Math.max(start, tenant.createdAt);
  const ceiling = Math.min(start + DAY_MS - 1, data.now);
  const events: DemoEvent[] = [];
  for (let seq = 0; seq < count; seq += 1) {
    const hourStart = start + pick(hours, weights, next()) * HOUR_MS;
    const span = Math.max(1, Math.min(HOUR_MS, ceiling - hourStart));
    const at = Math.min(ceiling, Math.max(floor, hourStart + Math.floor(next() * span)));
    const kind = pick<DemoEvent["kind"]>(["api", "search", "model"], [row.calls, row.searches, row.modelCalls], next());
    const base = { id: eventId(at, tenant.index, seq), at, tenant, kind, status: 200, elapsed: null, input: 0, output: 0, known: false };
    if (kind === "api") {
      const route = pick(ROUTES, tenant.routeWeights, next());
      const failed = next() < row.failed / Math.max(row.calls, 1);
      const elapsed = Math.round(route.p50 * tenant.latencyFactor * Math.exp((next() + next() + next() - 1.5) * 2 * route.spread));
      events.push({ ...base, label: route.label, status: failed ? pick([400, 404, 429, 500], [4, 3, 2, 1], next()) : 200, elapsed });
    } else if (kind === "search") {
      events.push({ ...base, label: pick(tenant.kbs, tenant.kbs.map((kb) => kb.weight), next()).kbId });
    } else {
      const model = pick(MODELS, tenant.modelWeights, next());
      const known = next() >= model.unknown;
      const jitter = 0.5 + next();
      events.push({
        ...base,
        label: model.label,
        known,
        input: known ? Math.round(model.input * jitter) : 0,
        output: known ? Math.round(model.output * jitter) : 0,
      });
    }
  }
  return events.sort(newestFirst);
}

function lastActive(data: Dataset, tenant: Tenant): number | null {
  for (let i = tenant.daily.length - 1; i >= 0; i -= 1) {
    const hit = dayEvents(data, tenant, tenant.daily[i]).find((e) => e.kind !== "api");
    if (hit) return hit.at;
  }
  return null;
}

function eventRow(e: DemoEvent): Record<string, unknown> {
  return {
    id: e.id,
    occurredAt: iso(e.at),
    kind: e.kind,
    label: e.label,
    status: e.status,
    elapsedMs: e.elapsed,
    inputTokens: S(e.input),
    outputTokens: S(e.output),
    usageKnown: e.known,
  };
}

/* ---------- 配额 ---------- */

function limitRow(data: Dataset, t: Tenant): Record<string, string | null> {
  return {
    orgId: t.orgId,
    effectivePlan: t.plan.code,
    storageLimit: nullable(t.plan.storage),
    documentLimit: nullable(t.plan.documents),
    baseLimit: nullable(t.plan.bases),
    searchLimit: nullable(t.plan.searches),
    storageBytes: S(t.storageBytes),
    documents: S(t.documents),
    bases: S(t.kbs.length),
    trashBytes: S(t.trashBytes),
    monthSearches: S(t.monthSearches),
    activeLeases: S(t.leases),
    expiresAt: t.expiresAt == null ? null : iso(t.expiresAt),
    spaceSnappedAt: iso(data.snappedAt),
    spaceHistoryMismatch: "false",
  };
}

export function listRisks(filters: ListFilters, data = demoDataset()) {
  const items = scoped(data, filters).flatMap((t) => {
    const checks = [
      ["storage", t.plan.storage, t.storageBytes],
      ["documents", t.plan.documents, t.documents],
      ["bases", t.plan.bases, t.kbs.length],
      ["searches", t.plan.searches, t.monthSearches],
    ] as const;
    return checks.flatMap(([resource, cap, value]) => {
      const limit = nullable(cap);
      const used = S(value);
      const risk = quotaRisk(limit, used);
      if (risk !== "warn" && risk !== "high" && risk !== "reached" && risk !== "closed_with_usage") return [];
      if (filters.risk && risk !== filters.risk) return [];
      const orgId: string | null = t.orgId;
      return [{ orgId, resource, limit, used, ratio: quotaRatio(limit, used), risk }];
    });
  });
  return { items, total: S(items.length) };
}

/* ---------- 概览 ---------- */

export function getOverview(filters: ListFilters, data = demoDataset()) {
  const { start, end } = range(filters);
  const now = new Date(data.now);
  const hourly = isTodayRange(filters.from, filters.to, now);
  const granularity = hourly ? "hour" : filters.granularity;
  const created = data.tenants.filter((t) => t.createdAt >= start && t.createdAt < end);
  const existing = data.tenants.filter((t) => t.createdAt < end);
  const active = existing.filter((t) => inRange(t, filters).some((row) => row.searches + row.modelCalls > 0)).length;
  const tokens = formatSourceTokens({
    measured: S(sum(data.kbs, (kb) => kb.measuredTokens)),
    unmeasured: "0",
    readyDocs: S(sum(data.kbs, (kb) => kb.readyDocs)),
  });
  const series = groupTraffic(data.tenants.flatMap((t) => inRange(t, filters)), filters.granularity, hourly).map(([bucket, row]) => ({
    bucket,
    searches: S(row.searches),
    model_calls: S(row.modelCalls),
    calls: S(row.calls),
    input_tokens: S(row.inputTokens),
    output_tokens: S(row.outputTokens),
  }));
  const users = countBy(created, (t) => (hourly ? hourBucket(dayOf(t.createdAt), hourOf(t.createdAt)) : bucketOf(dayOf(t.createdAt), filters.granularity)));
  const risks = listRisks({ ...filters, page: 1, pageSize: 25 }, data).items;
  return {
    snapshots: {
      tenants: S(data.tenants.length),
      newTenants: S(created.length),
      activeTenants: S(active),
      activeRate: activeRate(active, existing.length),
      monthSearches: S(sum(data.tenants, (t) => t.monthSearches)),
      sourceTokens: tokens.display,
      sourceTokenWarning: tokens.warning,
      billedStorage: S(sum(data.tenants, (t) => t.storageBytes)) as string | null,
      spaceAsOf: iso(data.snappedAt) as string | null,
      spaceStale: false,
      todayIncomplete: todayIncomplete(filters.to, now),
      comparablePeriod: filters.to < data.today,
    },
    series: fillCalendar(filters.from, filters.to, granularity, series, data.coverageStart, now),
    userSeries: fillCalendar(filters.from, filters.to, granularity, users.map(([bucket, n]) => ({ bucket, newUsers: S(n) })), null, now),
    applications: countBy(data.tenants, (t) => t.application ?? "未绑定应用")
      .sort((a, b) => b[1] - a[1])
      .map(([application, n]) => ({ application, tenants: S(n) })),
    risks: sortRisks(risks.map((r) => ({ ...r, orgId: r.orgId ?? "" }))).slice(0, 10),
  };
}

/* ---------- 用户 ---------- */

export function listTenants(filters: ListFilters, data = demoDataset()) {
  const risky = filters.risk ? new Set(listRisks(filters, data).items.map((r) => r.orgId)) : null;
  const q = filters.q?.toLowerCase();
  const matched = scoped(data, filters).filter(
    (t) =>
      (!filters.application || (t.application ?? "未绑定应用") === filters.application) &&
      (!filters.status || t.status === filters.status) &&
      (!filters.plan || t.plan.code === filters.plan) &&
      (!q || t.name.toLowerCase().includes(q) || t.orgId.includes(q)) &&
      (!risky || risky.has(t.orgId)),
  );
  const rows = matched.map((t) => ({ t, active: lastActive(data, t) }));
  const key = ({ t, active }: (typeof rows)[number]): number | string | null => {
    if (filters.sort === "name") return t.name;
    if (filters.sort === "searches") return t.monthSearches;
    if (filters.sort === "storageBytes") return t.storageBytes;
    if (filters.sort === "lastActiveAt") return active;
    return t.createdAt;
  };
  const direction = filters.order === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    const left = key(a);
    const right = key(b);
    if (left !== right) {
      if (left == null) return 1;
      if (right == null) return -1;
      const diff = typeof left === "string" ? left.localeCompare(String(right), "zh-CN") : left - Number(right);
      if (diff) return diff * direction;
    }
    return a.t.orgId.localeCompare(b.t.orgId);
  });
  const items: Record<string, string | null>[] = page(rows, filters).map(({ t, active }) => ({
    orgId: t.orgId,
    name: t.name,
    application: t.application,
    status: t.status,
    effectivePlan: t.plan.code,
    memberCount: S(t.members),
    kbCount: S(t.kbs.length),
    storageBytes: S(t.storageBytes),
    searches: S(t.monthSearches),
    lastActiveAt: active == null ? null : iso(active),
    createdAt: iso(t.createdAt),
  }));
  return { items, total: S(rows.length) };
}

export function getTenant(orgId: string, filters: ListFilters, data = demoDataset()) {
  const t = data.tenants.find((item) => item.orgId === orgId);
  if (!t) throw new OpsError(404, "NOT_FOUND", "用户不存在");
  const tenant: Record<string, unknown> = {
    org_id: t.orgId,
    name: t.name,
    created_at: iso(t.createdAt),
    application: t.application,
    platform_disabled: t.disabled,
    app_suspended: t.suspended,
    status: t.status,
    member_count: S(t.members),
    service_account_count: t.application ? "1" : "0",
    workspace_count: S(t.workspaces),
    assigned_plan: t.assigned,
    override_plan: t.override,
    manual: t.manual,
    expires_at: t.expiresAt == null ? null : iso(t.expiresAt),
    effective_plan: t.plan.code,
    effective_plan_name: t.plan.name,
    plan_revision: "1",
  };
  const limits: Record<string, unknown> | null = {
    org_id: t.orgId,
    effective_plan: t.plan.code,
    storage_limit: nullable(t.plan.storage),
    document_limit: nullable(t.plan.documents),
    base_limit: nullable(t.plan.bases),
    search_limit: nullable(t.plan.searches),
    concurrency_limit: nullable(t.plan.concurrency),
    history: false,
    storage_bytes: S(t.storageBytes),
    documents: S(t.documents),
    bases: S(t.kbs.length),
    trash_bytes: S(t.trashBytes),
    space_snapped_at: iso(data.snappedAt),
    space_history_mismatch: false,
    month_searches: S(t.monthSearches),
    active_leases: S(t.leases),
    expires_at: tenant.expires_at,
  };
  const kbs: Record<string, unknown>[] = t.kbs.map((kb) => ({
    kbId: kb.kbId,
    name: kb.name,
    kind: kb.kind,
    contextLevel: kb.contextLevel,
    readyDocs: S(kb.readyDocs),
    measuredTokens: S(kb.measuredTokens),
    unmeasuredDocs: "0",
    libraryChunks: S(kb.libraryChunks),
  }));
  const events: DemoEvent[] = [];
  for (let i = t.daily.length - 1; i >= 0 && events.length < 50; i -= 1) events.push(...dayEvents(data, t, t.daily[i]));
  const now = new Date(data.now);
  const hourly = isTodayRange(filters.from, filters.to, now);
  const points = groupTraffic(inRange(t, filters), "day", hourly).map(([bucket, row]) => ({
    bucket,
    searches: S(row.searches),
    calls: S(row.calls),
    modelCalls: S(row.modelCalls),
  }));
  return {
    tenant,
    limits,
    kbs,
    events: events.slice(0, 50).map(eventRow),
    series: fillCalendar(filters.from, filters.to, hourly ? "hour" : "day", points, null, now),
  };
}

/* ---------- 资产 ---------- */

function assetRow(kb: Kb) {
  return {
    orgId: kb.orgId,
    kbId: kb.kbId,
    kind: kb.kind,
    contextLevel: kb.contextLevel,
    readyDocs: S(kb.readyDocs),
    unreadyDocs: S(kb.unreadyDocs),
    unmeasuredDocs: "0",
    measuredTokens: S(kb.measuredTokens),
    libraryChunks: S(kb.libraryChunks),
    activeChunks: S(kb.activeChunks),
    originalVectors: S(kb.originalVectors),
    contextVectors: S(kb.contextVectors),
    coveredChunks: S(Math.max(kb.originalVectors, kb.contextVectors)),
  };
}

export function getKb(orgId: string, kbId: string, data = demoDataset()): Record<string, unknown> {
  const kb = data.kbs.find((item) => item.orgId === orgId && item.kbId === kbId);
  if (!kb) throw new OpsError(404, "NOT_FOUND", "知识库不属于该用户或不存在");
  return {
    ...assetRow(kb),
    workspaceId: kb.workspaceId,
    contextEligible: S(kb.contextEligible),
    contextReady: S(kb.contextReady),
    contextQueued: S(kb.contextQueued),
    contextRunning: S(kb.contextRunning),
    contextFailed: S(kb.contextFailed),
    contextModel: kb.contextModel,
  };
}

export function listAssets(filters: ListFilters, data = demoDataset()) {
  const matched = data.kbs.filter(
    (kb) => (!filters.orgId || kb.orgId === filters.orgId) && (!filters.kbId || kb.kbId === filters.kbId) && (!filters.kind || kb.kind === filters.kind),
  );
  const vectors: Record<string, unknown>[] = [...data.kbs]
    .sort((a, b) => a.kbId.localeCompare(b.kbId))
    .flatMap((kb) =>
      ([["context", kb.contextVectors], ["original", kb.originalVectors]] as const)
        .filter(([, count]) => count > 0)
        .map(([vectorKind, count]) => ({ kbId: kb.kbId, vectorKind, dims: kb.dims, vectors: S(count), payloadBytes: S(count * kb.dims * 4) })),
    );
  return {
    items: page(matched, filters).map((kb) => ({ ...assetRow(kb), chunkMismatch: kb.libraryChunks !== kb.activeChunks })),
    vectors,
    total: S(matched.length),
    note: "文库卡使用 documents.chunk_count；实际条数使用未取代切片。两者不等只展示差异，不自动修复。",
  };
}

/* ---------- 用量 ---------- */

// 标准正态分位数，用来从各路由的对数正态分布估算整体延迟。
const NORMAL = Array.from({ length: 41 }, (_, i) => {
  const p = (i + 0.5) / 41;
  const t = Math.sqrt(-2 * Math.log(Math.min(p, 1 - p)));
  const z = t - (2.515517 + 0.802853 * t + 0.010328 * t * t) / (1 + 1.432788 * t + 0.189269 * t * t + 0.001308 * t * t);
  return p < 0.5 ? -z : z;
});

function latency(groups: Array<{ count: number; p50: number; spread: number }>) {
  const samples = sum(groups, (g) => g.count);
  if (samples === 0) return { samples: "0", p50: null, p95: null };
  const points = groups
    .filter((g) => g.count > 0)
    .flatMap((g) => NORMAL.map((z) => ({ ms: g.p50 * Math.exp(z * g.spread), weight: g.count / NORMAL.length })))
    .sort((a, b) => a.ms - b.ms);
  const at = (q: number) => {
    let seen = 0;
    for (const point of points) {
      seen += point.weight;
      if (seen >= samples * q) return S(Math.round(point.ms));
    }
    return S(Math.round(points[points.length - 1].ms));
  };
  return { samples: S(samples), p50: at(0.5) as string | null, p95: at(0.95) as string | null };
}

export function getUsage(filters: ListFilters, data = demoDataset()) {
  const channel = filters.channel ?? "api";
  const perTenant = scoped(data, filters).map((t) => ({ t, used: total(inRange(t, filters)) }));
  const all = total(perTenant.map((row) => row.used));

  if (channel === "api") {
    const routes = ROUTES.map((route) => ({ ...route, calls: 0, failed: 0 }));
    for (const { t, used } of perTenant) {
      const calls = split(used.calls, t.routeWeights);
      const failed = split(used.failed, calls.map((c, i) => c * ROUTES[i].fail), calls);
      routes.forEach((route, i) => {
        route.calls += calls[i];
        route.failed += failed[i];
      });
    }
    const factor = all.calls ? sum(perTenant, ({ t, used }) => t.latencyFactor * used.calls) / all.calls : 1;
    const groups = routes.map((r) => ({ label: r.label, count: r.calls, p50: r.p50 * factor, spread: r.spread }));
    return {
      channel,
      calls: S(all.calls),
      failed: S(all.failed),
      errorRate: errorRate(S(all.calls), S(all.failed)),
      ...latency(groups),
      searchRoute: latency(groups.filter((g) => /^POST .*\/search/.test(g.label))),
      routes: routes
        .filter((r) => r.calls > 0)
        .sort((a, b) => b.calls - a.calls)
        .slice(0, 20)
        .map((r): Record<string, string> => ({ label: r.label, calls: S(r.calls), failed: S(r.failed) })),
    };
  }

  if (channel === "search") {
    const ranks = perTenant.flatMap(({ t, used }) =>
      split(used.searches, t.kbs.map((kb) => kb.weight)).map((searches, i) => ({ orgId: t.orgId, kbId: t.kbs[i].kbId, searches })),
    );
    return {
      channel,
      searches: S(all.searches),
      ranks: ranks
        .filter((r) => r.searches > 0)
        .sort((a, b) => b.searches - a.searches)
        .slice(0, 20)
        .map((r): Record<string, string> => ({ orgId: r.orgId, kbId: r.kbId, searches: S(r.searches) })),
      note: "检索准入次数含空命中与翻页，不能据此计算命中率。",
    };
  }

  const models = MODELS.map((m) => ({ label: m.label, calls: 0, unknown: 0, input: 0, output: 0 }));
  for (const { used, t } of perTenant) {
    splitModels(used, t.modelWeights).forEach((part, i) => {
      models[i].calls += part.calls;
      models[i].unknown += part.unknown;
      models[i].input += part.input;
      models[i].output += part.output;
    });
  }
  const coverage = modelCoverage(S(all.modelCalls), S(all.unknownCalls));
  return {
    channel: "model",
    modelCalls: S(all.modelCalls),
    inputTokens: S(all.inputTokens),
    outputTokens: S(all.outputTokens),
    unknownCalls: S(all.unknownCalls),
    coverage: coverage.coverage,
    incomplete: coverage.incomplete,
    labels: models
      .filter((m) => m.calls > 0)
      .sort((a, b) => b.calls - a.calls)
      .map((m) => ({
        label: m.label,
        calls: S(m.calls),
        inputTokens: S(m.input),
        outputTokens: S(m.output),
        unknownCalls: S(m.unknown),
        classified: "未分类",
      })),
    note: "现有 label 不能可靠区分 Embedding、LLM、重排与供应商，未配置映射时标未分类。",
  };
}

export function listEvents(filters: ListFilters, cursor?: string, data = demoDataset()) {
  const after = cursor ? parseEventId(cursor) : null;
  if (cursor && !after) return { items: [] as Record<string, unknown>[], nextCursor: null as string | null };
  const byDay = new Map<string, Array<[Tenant, Daily]>>();
  for (const t of scoped(data, filters)) {
    for (const row of inRange(t, filters)) {
      if (after && row.day > dayOf(after.at)) continue;
      const list = byDay.get(row.day) ?? [];
      list.push([t, row]);
      byDay.set(row.day, list);
    }
  }
  const found: DemoEvent[] = [];
  for (const day of [...byDay.keys()].sort().reverse()) {
    const events = byDay
      .get(day)!
      .flatMap(([t, row]) => dayEvents(data, t, row))
      .filter((e) => (!filters.channel || e.kind === filters.channel) && (!after || newestFirst(after, e) < 0))
      .sort(newestFirst);
    found.push(...events.slice(0, filters.pageSize - found.length));
    if (found.length >= filters.pageSize) break;
  }
  return {
    items: found.map((e): Record<string, unknown> => ({ ...eventRow(e), orgId: e.tenant.orgId, plan: e.tenant.plan.code, revision: "1" })),
    nextCursor: found.length === filters.pageSize ? found[found.length - 1].id : null,
  };
}

/* ---------- 套餐、增强检索、系统 ---------- */

export function getResources(filters: ListFilters, data = demoDataset()) {
  const risks = listRisks(filters, data).items;
  const expiring = data.tenants
    .filter((t): t is Tenant & { expiresAt: number } => t.expiresAt != null)
    .sort((a, b) => a.expiresAt - b.expiresAt);
  const row = (t: Tenant & { expiresAt: number }) =>
    ({ orgId: t.orgId, name: t.name, expiresAt: iso(t.expiresAt), assignedPlan: t.assigned, overridePlan: t.override, effectivePlan: t.plan.code }) as Record<string, string>;
  const within = (days: number) => expiring.filter((t) => t.expiresAt >= data.now && t.expiresAt <= data.now + days * DAY_MS).map(row);
  return {
    plans: countBy(data.tenants, (t) => t.plan.code).map(([plan, n]) => ({
      plan,
      tenants: S(n),
      name: (data.tenants.find((t) => t.plan.code === plan)?.plan.name ?? null) as string | null,
    })),
    billedStorage: S(sum(data.tenants, (t) => t.storageBytes)),
    trashBytes: S(sum(data.tenants, (t) => t.trashBytes)),
    activeLeases: S(sum(data.tenants, (t) => t.leases)),
    limits: data.tenants.map((t) => limitRow(data, t)),
    risks,
    riskTenants: new Set(risks.map((r) => r.orgId)).size,
    expiring7: within(7),
    expiring30: within(30),
    expired: expiring.filter((t) => t.expiresAt < data.now).map(row),
    note: "只读。编辑套餐请回到 KEE 原后台。计费空间含回收站，不是物理磁盘占用。",
  };
}

export function getContext(filters: ListFilters, data = demoDataset()) {
  const matched = data.kbs
    .filter((kb) => (!filters.orgId || kb.orgId === filters.orgId) && (!filters.kbId || kb.kbId === filters.kbId))
    .sort((a, b) => b.contextFailed - a.contextFailed || b.contextLevel - a.contextLevel || a.kbId.localeCompare(b.kbId));
  const enabled = matched.filter((kb) => kb.contextLevel > 0);
  return {
    levels: countBy(data.kbs, (kb) => S(kb.contextLevel)).map(([level, n]) => ({ level, kbs: S(n) })),
    items: matched.map((kb) => {
      const coverage = contextCoverage({ ready: kb.contextReady, eligible: kb.contextEligible, level: kb.contextLevel });
      return {
        orgId: kb.orgId,
        kbId: kb.kbId,
        contextLevel: S(kb.contextLevel),
        eligible: S(kb.contextEligible),
        ready: S(kb.contextReady),
        queued: S(kb.contextQueued),
        running: S(kb.contextRunning),
        failed: S(kb.contextFailed),
        contextModel: kb.contextModel as string,
        coverage: coverage.coverage,
        coverageLabel: coverage.label,
        backfill: Math.max(kb.contextEligible - kb.contextReady - kb.contextQueued - kb.contextRunning - kb.contextFailed, 0),
      };
    }),
    coverage: contextCoverage({ ready: sum(enabled, (kb) => kb.contextReady), eligible: sum(enabled, (kb) => kb.contextEligible), level: 1 }).coverage,
    note: "评测记录保留在原后台浏览器页面，P0 不展示全平台 Recall@5。",
  };
}

export function getSystem(data = demoDataset()) {
  const at = iso(data.snappedAt);
  return {
    database: "ok",
    views: "kee_ops",
    migrationVersion: "138" as string | null,
    refresh: ([["mv_space", 412], ["mv_vector_kb", 2380], ["mv_vectors", 1865]] as const).map(
      ([object_name, ms]): Record<string, unknown> => ({ object_name, last_success_at: at, last_attempt_at: at, last_duration_ms: ms, last_status: "ok", stale: false }),
    ),
    unmeasuredDocuments: "0",
    unknownModelCalls: S(sum(data.tenants, (t) => sum(t.daily, (row) => row.unknownCalls))),
  };
}

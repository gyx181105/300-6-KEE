// 演示模式的数据集。全部在内存里生成，不读写数据库。
// 身份和规模固定，日期相对“今天”平移；各页面的数字都从这里汇总。

export const DAY_MS = 86_400_000;
export const HOUR_MS = 3_600_000;
const OFFSET_MS = 8 * HOUR_MS;
const HISTORY_DAYS = 180;
const GIB = 1024 ** 3;

export type PlanCode = "legacy" | "basic" | "pro" | "full";

export type Plan = {
  code: PlanCode;
  name: string;
  storage: number | null;
  documents: number | null;
  bases: number | null;
  searches: number | null;
  concurrency: number | null;
};

// 编码与用户页的套餐筛选项一致；额度按演示规模设定。
export const PLANS: Record<PlanCode, Plan> = {
  legacy: { code: "legacy", name: "原有权益", storage: null, documents: null, bases: null, searches: null, concurrency: null },
  basic: { code: "basic", name: "基础版", storage: GIB / 2, documents: 200, bases: 3, searches: 1000, concurrency: 2 },
  pro: { code: "pro", name: "专业版", storage: 5 * GIB, documents: 1500, bases: 6, searches: 5000, concurrency: 5 },
  full: { code: "full", name: "完整版", storage: 20 * GIB, documents: 6000, bases: 12, searches: 20000, concurrency: 10 },
};

export type Traffic = {
  calls: number;
  failed: number;
  searches: number;
  modelCalls: number;
  inputTokens: number;
  outputTokens: number;
  unknownCalls: number;
};

export const TRAFFIC_KEYS = ["calls", "failed", "searches", "modelCalls", "inputTokens", "outputTokens", "unknownCalls"] as const;

export type Daily = Traffic & { day: string; hours?: Traffic[] };

export type Kb = {
  orgId: string;
  workspaceId: string;
  kbId: string;
  name: string;
  kind: "knowledge" | "memory";
  contextLevel: number;
  readyDocs: number;
  unreadyDocs: number;
  measuredTokens: number;
  libraryChunks: number;
  activeChunks: number;
  originalVectors: number;
  contextVectors: number;
  dims: number;
  contextEligible: number;
  contextReady: number;
  contextQueued: number;
  contextRunning: number;
  contextFailed: number;
  contextModel: string | null;
  weight: number;
};

export type Tenant = {
  index: number;
  orgId: string;
  name: string;
  createdAt: number;
  application: string | null;
  disabled: boolean;
  suspended: boolean;
  status: "normal" | "disabled" | "suspended";
  members: number;
  workspaces: number;
  assigned: PlanCode;
  override: PlanCode | null;
  manual: boolean;
  expiresAt: number | null;
  plan: Plan;
  storageBytes: number;
  trashBytes: number;
  documents: number;
  monthSearches: number;
  leases: number;
  kbs: Kb[];
  daily: Daily[];
  routeWeights: number[];
  modelWeights: number[];
  latencyFactor: number;
};

export type Dataset = {
  now: number;
  today: string;
  coverageStart: string;
  snappedAt: number;
  tenants: Tenant[];
  kbs: Kb[];
};

export const ROUTES: Array<{ label: string; weight: number; fail: number; p50: number; spread: number }> = [
  { label: "POST /api/v1/kbs/{id}/search", weight: 24, fail: 1, p50: 180, spread: 0.6 },
  { label: "GET /api/v1/kbs/{id}/documents", weight: 14, fail: 0.4, p50: 42, spread: 0.7 },
  { label: "POST /api/v1/open/kbs/{id}/{action}", weight: 13, fail: 1.6, p50: 260, spread: 0.8 },
  { label: "GET /api/v1/auth/me", weight: 11, fail: 0.8, p50: 9, spread: 0.6 },
  { label: "POST /api/v1/kbs/{id}/chat", weight: 9, fail: 2.2, p50: 420, spread: 0.9 },
  { label: "GET /api/v1/documents/{id}", weight: 8, fail: 0.9, p50: 35, spread: 0.7 },
  { label: "GET /api/v1/kbs/{id}/conversations", weight: 6, fail: 0.3, p50: 22, spread: 0.6 },
  { label: "POST /api/v1/kbs/{id}/mcp", weight: 5, fail: 1.8, p50: 150, spread: 0.9 },
  { label: "GET /api/v1/kbs/{id}/graph/overview", weight: 3.5, fail: 1.2, p50: 310, spread: 0.8 },
  { label: "GET /api/v1/kbs/{id}/entities", weight: 3, fail: 0.6, p50: 60, spread: 0.7 },
  { label: "POST /api/v1/kbs/{id}/documents", weight: 2, fail: 4, p50: 380, spread: 1 },
  { label: "GET /api/v1/kbs/{id}/ontology", weight: 1.5, fail: 0.5, p50: 48, spread: 0.6 },
];

export const MODELS: Array<{ label: string; weight: number; input: number; output: number; unknown: number }> = [
  { label: "bge-m3", weight: 46, input: 180, output: 0, unknown: 0.03 },
  { label: "deepseek-chat", weight: 28, input: 2200, output: 420, unknown: 0.004 },
  { label: "qwen-plus", weight: 14, input: 1900, output: 380, unknown: 0.006 },
  { label: "text-embedding-v3", weight: 8, input: 160, output: 0, unknown: 0.01 },
  { label: "glm-4-flash", weight: 4, input: 1500, output: 300, unknown: 0.02 },
];

const HOUR_WEIGHTS = [0.4, 0.3, 0.2, 0.2, 0.2, 0.3, 0.6, 1.2, 2.8, 5.6, 7.2, 6.8, 3.6, 4.2, 6.6, 7.4, 7, 5.8, 3.4, 2.4, 2, 1.6, 1.1, 0.7];
const HOUR_TOTAL = HOUR_WEIGHTS.reduce((a, b) => a + b, 0);

const NAMES = [
  "云栖智造科技", "澄明医疗信息", "衡远律师事务所", "北辰能源工程", "青禾教育科技", "远澜供应链",
  "知微生物医药", "启辰汽车零部件", "岚山建筑设计院", "星槎软件", "和煦保险经纪", "拓野工程咨询",
  "沐川环保科技", "嘉木食品集团", "望舒数据服务", "恒岳电力设备", "初晴医药零售", "砺石精工",
  "听澜文旅集团", "合纵招标代理", "明澈眼科诊所", "瑞禾农业科技", "行舟物流", "观澜研究院",
  "素问中医馆", "锦程置业", "飞羽无人机", "安澜水务", "拾光传媒", "博闻出版",
  "朗润化工", "筑基建设集团", "微光半导体", "同舟人力资源", "沧海船舶服务", "春晖养老服务",
  "凌霄航空培训", "方圆会计事务所", "竹里酒店管理", "归帆跨境电商", "映雪检测认证", "新芽机器人",
];

const APPLICATIONS: Array<string | null> = [
  "智能招标助手", "智能招标助手", "智能招标助手", "企业知识门户", "企业知识门户", "临床辅助问答", "客服工单中心", null, null,
];

const KB_NAMES = ["产品手册", "规章制度", "项目案例", "合同范本", "技术规范", "客服问答", "培训资料", "行业标准", "会议纪要", "运维手册", "招标文件", "质量体系"];

export function rng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function uuidFrom(seed: string): string {
  const next = rng(hash(seed));
  const hex = Array.from({ length: 32 }, () => Math.floor(next() * 16).toString(16)).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20)}`;
}

export function dayOf(ms: number): string {
  return new Date(ms + OFFSET_MS).toISOString().slice(0, 10);
}

export function hourOf(ms: number): number {
  return new Date(ms + OFFSET_MS).getUTCHours();
}

export function dayStart(day: string): number {
  return Date.parse(`${day}T00:00:00+08:00`);
}

export function shiftDay(day: string, days: number): string {
  return dayOf(dayStart(day) + days * DAY_MS);
}

export function emptyTraffic(): Traffic {
  return { calls: 0, failed: 0, searches: 0, modelCalls: 0, inputTokens: 0, outputTokens: 0, unknownCalls: 0 };
}

export function addTraffic(into: Traffic, row: Traffic) {
  for (const key of TRAFFIC_KEYS) into[key] += row[key];
  return into;
}

/** 按权重把整数拆开，各份之和严格等于总数。 */
export function split(total: number, weights: number[], caps?: number[]): number[] {
  const out = weights.map(() => 0);
  let left = total;
  while (left > 0) {
    const room = weights.map((_, i) => (caps ? caps[i] - out[i] : Infinity));
    const active = weights.map((w, i) => (room[i] > 0 ? w : 0));
    let sum = active.reduce((a, b) => a + b, 0);
    if (sum <= 0) {
      active.forEach((_, i) => (active[i] = room[i] > 0 ? 1 : 0));
      sum = active.reduce((a, b) => a + b, 0);
      if (sum <= 0) break;
    }
    const shares = active.map((w) => (left * w) / sum);
    let given = 0;
    shares.forEach((share, i) => {
      const part = Math.min(Math.floor(share), room[i]);
      out[i] += part;
      given += part;
    });
    left -= given;
    const order = shares
      .map((share, i) => ({ i, rest: share - Math.floor(share) }))
      .filter(({ i }) => active[i] > 0)
      .sort((a, b) => b.rest - a.rest || a.i - b.i);
    for (const { i } of order) {
      if (left === 0) break;
      if (caps && out[i] >= caps[i]) continue;
      out[i] += 1;
      left -= 1;
    }
  }
  return out;
}

export function splitModels(total: Traffic, weights: number[]) {
  const calls = split(total.modelCalls, weights);
  const unknown = split(total.unknownCalls, calls.map((c, i) => c * MODELS[i].unknown), calls);
  const known = calls.map((c, i) => c - unknown[i]);
  const input = split(total.inputTokens, known.map((k, i) => k * MODELS[i].input));
  const output = split(total.outputTokens, known.map((k, i) => k * MODELS[i].output));
  return MODELS.map((model, i) => ({ label: model.label, calls: calls[i], unknown: unknown[i], input: input[i], output: output[i] }));
}

function trafficFor(searches: number, modelWeights: number[], next: () => number): Traffic {
  const calls = Math.round(searches * (2.1 + next() * 0.6)) + 3;
  const failed = Math.round(calls * (0.004 + next() * 0.012));
  const modelCalls = Math.round(searches * (1.25 + next() * 0.35));
  const perModel = split(modelCalls, modelWeights);
  let inputTokens = 0;
  let outputTokens = 0;
  let unknownCalls = 0;
  const jitter = 0.9 + next() * 0.2;
  perModel.forEach((count, i) => {
    const unknown = Math.floor(count * MODELS[i].unknown + next());
    const known = count - Math.min(unknown, count);
    unknownCalls += count - known;
    inputTokens += Math.round(known * MODELS[i].input * jitter);
    outputTokens += Math.round(known * MODELS[i].output * jitter);
  });
  return { calls, failed, searches, modelCalls, inputTokens, outputTokens, unknownCalls };
}

function elapsedWeights(now: number): number[] {
  const hour = hourOf(now);
  const fraction = Math.max(((now + OFFSET_MS) % HOUR_MS) / HOUR_MS, 0.02);
  return HOUR_WEIGHTS.slice(0, hour + 1).map((w, i) => (i === hour ? w * fraction : w));
}

function partialDay(full: Traffic, now: number): Daily {
  const weights = elapsedWeights(now);
  const share = weights.reduce((a, b) => a + b, 0) / HOUR_TOTAL;
  const total = emptyTraffic();
  for (const key of TRAFFIC_KEYS) total[key] = Math.round(full[key] * share);
  total.failed = Math.min(total.failed, total.calls);
  total.unknownCalls = Math.min(total.unknownCalls, total.modelCalls);
  const hours = weights.map(() => emptyTraffic());
  for (const key of TRAFFIC_KEYS) {
    const caps = key === "failed" ? hours.map((h) => h.calls) : key === "unknownCalls" ? hours.map((h) => h.modelCalls) : undefined;
    split(total[key], weights, caps).forEach((value, i) => (hours[i][key] = value));
  }
  return { ...total, day: dayOf(now), hours };
}

type Pressure = Partial<Record<"storage" | "documents" | "bases" | "searches", number>>;

// 指定几家用户接近或达到额度，让预警清单有内容。
const PRESSURE: Record<number, Pressure> = {
  1: { storage: 0.95 },
  3: { documents: 1 },
  5: { bases: 1 },
  7: { searches: 0.93 },
  9: { storage: 0.84, documents: 0.86 },
  12: { searches: 0.85 },
  14: { documents: 0.92 },
  17: { storage: 1 },
  20: { bases: 0.84 },
  23: { searches: 1 },
  26: { storage: 0.88 },
};

const EXPIRY: Record<number, number> = { 2: 3, 8: 5, 13: 6, 6: 12, 11: 18, 16: 24, 19: 28, 28: -6, 31: -15, 34: -24 };

export function buildDataset(now: number): Dataset {
  const today = dayOf(now);
  const midnight = dayStart(today);
  const month = today.slice(0, 7);
  const coverageStart = shiftDay(today, -(HISTORY_DAYS - 1));
  const snappedAt = Math.floor(now / (15 * 60_000)) * 15 * 60_000;
  const tenants: Tenant[] = [];

  NAMES.forEach((name, i) => {
    const next = rng(hash(`tenant:${i}`));
    const between = (low: number, high: number) => low + next() * (high - low);
    const int = (low: number, high: number) => Math.floor(between(low, high + 1));
    const orgId = uuidFrom(`org:${i}`);

    // 越近注册越密；最后一家注册在今天。
    const position = i / (NAMES.length - 1);
    const age = i === NAMES.length - 1 ? 0 : i === 0 ? HISTORY_DAYS : Math.max(1, Math.round(HISTORY_DAYS * (1 - position) ** 1.25 + between(-2.5, 2.5)));
    const createdAt =
      age === 0
        ? midnight + Math.floor((now - midnight) * 0.6)
        : midnight - age * DAY_MS + Math.floor(between(9, 19) * HOUR_MS);

    const application = i === 30 || i === 33 ? "智能招标助手" : APPLICATIONS[(i * 4) % APPLICATIONS.length];
    const disabled = i === 25 || i === 36;
    const suspended = i === 30 || i === 33;
    const dormant = i === 10 || i === 18 || i === 21;

    let assigned: PlanCode = i < 5 && i % 2 === 0 ? "legacy" : i % 5 === 1 ? "full" : i % 3 === 0 ? "basic" : "pro";
    if (PRESSURE[i] && assigned === "legacy") assigned = "pro";
    if (PRESSURE[i]?.bases && assigned === "basic") assigned = "pro";
    if (EXPIRY[i] != null && (assigned === "basic" || assigned === "legacy")) assigned = "pro";
    const paid = assigned === "pro" || assigned === "full";
    const expiresAt = paid ? midnight + (EXPIRY[i] ?? int(45, 330)) * DAY_MS + 23 * HOUR_MS : null;
    const override: PlanCode | null = i === 34 ? "pro" : i === 15 ? "full" : null;
    const expired = expiresAt != null && expiresAt <= now;
    const plan = PLANS[override ?? (expired ? "basic" : assigned)];

    const scale = { legacy: 1.6, basic: 0.35, pro: 1, full: 2.6 }[plan.code] * between(0.6, 1.4);
    const pressure = PRESSURE[i] ?? {};
    // 刚注册的用户还在导入资料，用量偏小。
    const maturity = Math.min(1, 0.25 + age / 20);
    const usage = (limit: number | null, fallback: number, target?: number) =>
      limit == null ? Math.round(fallback) : Math.round(limit * (target ?? between(0.15, 0.62) * maturity));

    const kbCount =
      plan.bases == null ? int(4, 7) : pressure.bases ? Math.ceil(plan.bases * pressure.bases) : int(1, Math.floor(plan.bases * 0.7));
    const documents = usage(plan.documents, 1000 * scale, pressure.documents);
    const storageBytes = usage(plan.storage, 3 * GIB * scale, pressure.storage);
    const trashDocs = Math.floor(documents * between(0.01, 0.05));
    const trashBytes = Math.round(storageBytes * (trashDocs / documents));
    const workspaces = kbCount > 4 ? 2 : 1;
    const workspaceIds = Array.from({ length: workspaces }, (_, w) => uuidFrom(`ws:${i}:${w}`));
    const dims = [1024, 1024, 1024, 1536, 768][int(0, 4)];
    const chatModel = ["deepseek-chat", "deepseek-chat", "qwen-plus"][int(0, 2)];

    const hasMemory = kbCount > 2 && i % 3 === 1;
    const weights = Array.from({ length: kbCount }, (_, k) => (hasMemory && k === kbCount - 1 ? 0 : between(0.5, 1.5) / (k + 1)));
    const docShares = split(documents - trashDocs - (hasMemory ? 1 : 0), weights);
    const nameOffset = int(0, KB_NAMES.length - 1);
    const kbs: Kb[] = weights.map((weight, k) => {
      const memory = hasMemory && k === kbCount - 1;
      const total = memory ? 1 : docShares[k];
      const unreadyDocs = memory || next() < 0.5 ? 0 : Math.max(0, Math.min(total - 1, Math.max(1, Math.round(total * between(0.002, 0.02)))));
      const readyDocs = total - unreadyDocs;
      const measuredTokens = Math.round(readyDocs * (memory ? between(20000, 90000) : between(3500, 11000)));
      const libraryChunks = Math.ceil(measuredTokens / 280);
      const activeChunks = !memory && next() < 0.06 ? Math.max(0, libraryChunks - int(3, 40)) : libraryChunks;
      const originalVectors = next() < 0.15 ? Math.floor(activeChunks * between(0.93, 0.99)) : activeChunks;
      const roll = next();
      const contextLevel = memory ? 0 : roll < 0.45 ? 0 : roll < 0.8 ? 1 : 2;
      const contextEligible = memory ? 0 : readyDocs;
      let contextReady = 0;
      let contextQueued = 0;
      let contextRunning = 0;
      let contextFailed = 0;
      if (contextLevel > 0) {
        const mode = next();
        let backfill = 0;
        if (mode >= 0.55) {
          const pending = Math.min(contextEligible, Math.max(1, Math.round(contextEligible * between(0.05, 0.4))));
          // 运行中和失败的文档保持在较小的数量。
          if (mode < 0.75) {
            contextRunning = Math.min(pending, int(1, 5));
            contextFailed = Math.min(pending - contextRunning, int(0, 4));
            contextQueued = pending - contextRunning - contextFailed;
          } else if (mode < 0.87) {
            contextFailed = Math.min(pending, int(2, 18));
          } else {
            contextFailed = Math.min(pending, int(0, 3));
            backfill = pending - contextFailed;
          }
        }
        contextReady = contextEligible - contextQueued - contextRunning - contextFailed - backfill;
      }
      return {
        orgId,
        workspaceId: workspaceIds[k % workspaces],
        kbId: uuidFrom(`kb:${i}:${k}`),
        name: memory ? "助手记忆" : KB_NAMES[(nameOffset + k) % KB_NAMES.length],
        kind: memory ? "memory" : "knowledge",
        contextLevel,
        readyDocs,
        unreadyDocs,
        measuredTokens,
        libraryChunks,
        activeChunks,
        originalVectors,
        contextVectors: contextEligible ? Math.round((activeChunks * contextReady) / contextEligible) : 0,
        dims,
        contextEligible,
        contextReady,
        contextQueued,
        contextRunning,
        contextFailed,
        contextModel: contextReady > 0 ? chatModel : null,
        weight: memory ? 0.05 : weight,
      };
    });
    kbs.sort((a, b) => a.kbId.localeCompare(b.kbId));

    const routeWeights = ROUTES.map((route) => route.weight * between(0.6, 1.4));
    const modelWeights = MODELS.map((model) => model.weight * between(0.5, 1.5));
    const latencyFactor = between(0.85, 1.2);
    const dailyBase = plan.searches == null ? 80 * scale : (plan.searches / 24) * between(0.2, 0.55);
    const idleDays = disabled || suspended ? int(8, 20) : dormant ? int(35, 50) : 0;
    const weekend = between(0.5, 0.8);

    const raw: Array<{ day: string; searches: number }> = [];
    for (let back = Math.min(age, HISTORY_DAYS - 1); back >= idleDays; back -= 1) {
      const day = shiftDay(today, -back);
      const dayNext = rng(hash(`day:${i}:${back}`));
      const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
      const weekly = weekday === 0 || weekday === 6 ? weekend : weekday === 5 ? 0.93 : 1.05;
      const platform = 0.88 + rng(hash(`platform:${back}`))() * 0.24;
      const growth = 0.65 + 0.45 * (1 - back / HISTORY_DAYS);
      const ramp = Math.min(1, 0.35 + (age - back) * 0.1);
      raw.push({ day, searches: Math.max(1, Math.round(dailyBase * weekly * platform * growth * ramp * (0.8 + dayNext() * 0.4))) });
    }

    if (plan.searches != null && pressure.searches) {
      const current = raw.filter((row) => row.day.startsWith(month));
      const share = elapsedWeights(now).reduce((a, b) => a + b, 0) / HOUR_TOTAL;
      const sofar = current.reduce((acc, row) => acc + row.searches * (row.day === today ? share : 1), 0);
      const factor = sofar > 0 ? (plan.searches * pressure.searches * 1.01) / sofar : 0;
      // 月初要把量放大太多才够到预警线，这时放弃这项预警。
      if (factor > 0 && factor <= 4) for (const row of current) row.searches = Math.ceil(row.searches * factor);
    }

    const daily: Daily[] = [];
    const used = new Map<string, number>();
    for (const row of raw) {
      const key = row.day.slice(0, 7);
      const before = used.get(key) ?? 0;
      const room = plan.searches == null ? Infinity : plan.searches - before;
      if (room <= 0) continue;
      const dayNext = rng(hash(`traffic:${i}:${row.day}`));
      let entry: Daily;
      if (row.day === today) {
        entry = partialDay(trafficFor(row.searches, modelWeights, dayNext), now);
        if (entry.searches > room) {
          const share = elapsedWeights(now).reduce((a, b) => a + b, 0) / HOUR_TOTAL;
          entry = partialDay(trafficFor(room / share, modelWeights, dayNext), now);
          if (entry.searches > room) entry = partialDay(trafficFor(Math.floor((room - 1) / share), modelWeights, dayNext), now);
        }
      } else {
        entry = { ...trafficFor(Math.min(row.searches, room), modelWeights, dayNext), day: row.day };
      }
      if (entry.calls + entry.searches + entry.modelCalls === 0) continue;
      used.set(key, before + entry.searches);
      daily.push(entry);
    }

    tenants.push({
      index: i,
      orgId,
      name,
      createdAt,
      application,
      disabled,
      suspended,
      status: disabled ? "disabled" : suspended ? "suspended" : "normal",
      members: Math.max(1, Math.round(scale * between(4, 14))),
      workspaces,
      assigned,
      override,
      manual: override != null,
      expiresAt,
      plan,
      storageBytes,
      trashBytes,
      documents,
      monthSearches: used.get(month) ?? 0,
      leases: idleDays > 0 ? 0 : Math.min(plan.concurrency ?? 6, Math.floor(next() * (scale * 1.6 + 0.5))),
      kbs,
      daily,
      routeWeights,
      modelWeights,
      latencyFactor,
    });
  });

  tenants.sort((a, b) => a.orgId.localeCompare(b.orgId));
  return { now, today, coverageStart, snappedAt, tenants, kbs: tenants.flatMap((t) => t.kbs) };
}

export function hourWeights(): number[] {
  return HOUR_WEIGHTS;
}

let cached: Dataset | null = null;

/** 每 5 分钟重建一次，今天的数据会随时间增长。 */
export function demoDataset(): Dataset {
  const now = Math.floor(Date.now() / 300_000) * 300_000;
  if (!cached || cached.now !== now) cached = buildDataset(now);
  return cached;
}

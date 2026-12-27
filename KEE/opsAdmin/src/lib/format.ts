export function dash(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  return String(value);
}

export function formatCount(value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === "") return "—";
  const raw = String(value);
  const sign = raw.startsWith("-") ? "-" : "";
  const digits = sign ? raw.slice(1) : raw;
  if (!/^\d+$/.test(digits)) return raw;
  return sign + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

function parseBytes(value: string | null | undefined): bigint | null {
  if (value === null || value === undefined || value === "") return null;
  if (!/^\d+$/.test(value)) return null;
  return BigInt(value);
}

function unitFor(values: Array<bigint | null>): { unit: bigint; label: string; digits: number } {
  const max = values.reduce<bigint>((acc, item) => (item != null && item > acc ? item : acc), BigInt(0));
  const kib = BigInt(1024);
  const mib = kib * kib;
  const gib = mib * kib;
  if (max >= gib) return { unit: gib, label: "GiB", digits: 2 };
  if (max >= mib) return { unit: mib, label: "MiB", digits: 2 };
  if (max >= kib) return { unit: kib, label: "KiB", digits: 1 };
  return { unit: BigInt(1), label: "B", digits: 0 };
}

function formatScaled(value: bigint, unit: bigint, digits: number): string {
  if (unit === BigInt(1)) return value.toString();
  const scale = BigInt(10) ** BigInt(digits);
  const scaled = (value * scale) / unit;
  const whole = scaled / scale;
  const frac = (scaled % scale).toString().padStart(digits, "0");
  return digits === 0 ? whole.toString() : `${whole}.${frac}`;
}

export function formatBytes(value: string | null | undefined): string {
  const n = parseBytes(value);
  if (n == null) return "—";
  const { unit, label, digits } = unitFor([n]);
  return `${formatScaled(n, unit, digits)} ${label}`;
}

export function formatBytePair(used: string | null | undefined, limit: string | null | undefined): string {
  const usedBytes = parseBytes(used);
  if (limit == null || limit === "") {
    return `${formatBytes(used)} / 不限`;
  }
  const limitBytes = parseBytes(limit);
  if (usedBytes == null || limitBytes == null) return `${formatBytes(used)} / ${formatBytes(limit)}`;
  const { unit, label, digits } = unitFor([usedBytes, limitBytes]);
  return `${formatScaled(usedBytes, unit, digits)} / ${formatScaled(limitBytes, unit, digits)} ${label}`;
}

export function formatQuotaPair(resource: string, used: string | null | undefined, limit: string | null | undefined): string {
  if (resource === "storage") return formatBytePair(used, limit);
  const unit = resource === "documents" ? " 篇" : resource === "bases" ? " 个" : resource === "searches" ? " 次" : "";
  const usedText = formatCount(used);
  if (limit == null) return `${usedText}${unit} / 不限`;
  if (limit === "0") return `${usedText}${unit} / 未开放`;
  return `${usedText} / ${formatCount(limit)}${unit}`;
}

export function formatRatio(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

export function shortId(id: string): string {
  return id.slice(0, 8);
}

export function formatStamp(value: string | null | undefined): string {
  if (!value) return "时间未知";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${pick("year")}-${pick("month")}-${pick("day")} ${pick("hour")}:${pick("minute")}`;
}

export function relativeTime(value: string | null | undefined, now = new Date()): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const delta = Math.max(0, now.getTime() - date.getTime());
  const minutes = Math.floor(delta / 60000);
  if (minutes < 1) return "刚刚";
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} 天前`;
  return formatStamp(value);
}

export function knownFlag(value: unknown): string {
  if (value === true || value === "t" || value === "true" || value === "1") return "是";
  if (value === false || value === "f" || value === "false" || value === "0") return "否";
  return "未知";
}

export function statusLabel(status: string): string {
  if (status === "disabled") return "平台停用";
  if (status === "suspended") return "应用暂停";
  return "正常";
}

export function riskLabel(risk: string): string {
  const map: Record<string, string> = {
    unlimited: "不限",
    closed: "未开放",
    closed_with_usage: "未开放（已有占用）",
    normal: "正常",
    warn: "提醒",
    high: "高风险",
    reached: "已达限",
  };
  return map[risk] ?? risk;
}

export function resourceLabel(resource: string): string {
  const map: Record<string, string> = {
    storage: "存储",
    documents: "文档",
    bases: "知识库",
    searches: "检索",
  };
  return map[resource] ?? resource;
}

export function riskColor(risk: string): string {
  if (risk === "reached" || risk === "closed_with_usage") return "var(--red)";
  if (risk === "high") return "#c56a12";
  if (risk === "warn") return "var(--warning)";
  if (risk === "closed") return "var(--gray)";
  return "var(--sub)";
}

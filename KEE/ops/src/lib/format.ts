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

export function formatBytes(value: string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(2)} GiB`;
  if (n >= 1024 ** 2) return `${(n / 1024 ** 2).toFixed(2)} MiB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${n} B`;
}

export function formatRatio(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${(value * 100).toFixed(1)}%`;
}

export function shortId(id: string): string {
  return id.slice(0, 8);
}

export function formatStamp(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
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
  if (risk === "high") return "var(--red)";
  if (risk === "warn") return "var(--warning)";
  return "var(--green)";
}

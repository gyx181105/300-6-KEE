export const PAGE_TITLES: Record<string, string> = {
  "/overview": "运营概览",
  "/tenants": "租户管理",
  "/assets": "知识资产",
  "/usage": "使用分析",
  "/resources": "套餐与配额",
  "/context": "增强检索",
  "/system": "系统状态",
};

export function pageTitle(pathname: string): string {
  if (pathname.startsWith("/tenants/") && pathname.includes("/kbs/")) return "知识库汇总";
  if (pathname.startsWith("/tenants/")) return "租户详情";
  return PAGE_TITLES[pathname] ?? "运营管理中心";
}

const MODULE_KEYS: Record<string, string[]> = {
  "/overview": ["from", "to", "granularity"],
  "/tenants": ["from", "to", "granularity", "q", "application", "status", "plan", "risk", "sort", "order", "page", "pageSize"],
  "/assets": ["from", "to", "granularity", "kind", "orgId", "kbId", "page", "pageSize"],
  "/usage": ["from", "to", "granularity", "channel", "orgId"],
  "/resources": ["from", "to", "granularity", "orgId", "risk", "page", "pageSize"],
  "/context": ["from", "to", "granularity", "orgId", "kbId"],
  "/system": [],
};

export function hrefFor(path: string, current: URLSearchParams, extra?: Record<string, string>) {
  const allowed = MODULE_KEYS[path] ?? ["from", "to", "granularity"];
  const next = new URLSearchParams();
  for (const key of allowed) {
    const value = extra?.[key] ?? current.get(key);
    if (value) next.set(key, value);
  }
  if (extra) {
    for (const [key, value] of Object.entries(extra)) {
      if (allowed.includes(key) && value) next.set(key, value);
    }
  }
  const query = next.toString();
  return query ? `${path}?${query}` : path;
}

export function showsTimeFilter(pathname: string): boolean {
  if (pathname === "/system") return false;
  if (pathname.includes("/kbs/")) return false;
  return true;
}

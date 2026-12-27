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
  "/tenants": ["q", "application", "status", "plan", "risk", "sort", "order", "page", "pageSize", "focus"],
  "/assets": ["kind", "orgId", "kbId", "page", "pageSize"],
  "/usage": ["from", "to", "channel", "orgId"],
  "/resources": ["orgId", "risk", "page", "pageSize"],
  "/context": ["orgId", "kbId"],
  "/system": [],
};

export function hrefFor(path: string, current: URLSearchParams, extra?: Record<string, string>) {
  const allowed = MODULE_KEYS[path] ?? ["from", "to", "granularity"];
  const next = new URLSearchParams();
  for (const key of allowed) {
    if ((key === "page" || key === "pageSize" || key === "focus") && extra?.[key] == null) continue;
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

export function pageControls(pathname: string): { time: "range" | "none"; granularity: boolean; snapshot: boolean } {
  if (pathname === "/overview") return { time: "range", granularity: true, snapshot: false };
  if (pathname === "/usage") return { time: "range", granularity: false, snapshot: false };
  if (pathname.startsWith("/tenants/") && !pathname.includes("/kbs/")) {
    return { time: "none", granularity: false, snapshot: false };
  }
  return { time: "none", granularity: false, snapshot: true };
}

export function showsTimeFilter(pathname: string): boolean {
  return pageControls(pathname).time === "range";
}

export function showsGranularity(pathname: string): boolean {
  return pageControls(pathname).granularity;
}

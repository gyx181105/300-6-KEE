"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function Pager({ total }: { total: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const page = Number(params.get("page") ?? "1");
  const pageSize = Number(params.get("pageSize") ?? "25");
  const pages = Math.max(1, Math.ceil(Number(total) / pageSize));

  function go(nextPage: number, nextSize = pageSize) {
    const search = new URLSearchParams(params.toString());
    search.set("page", String(nextPage));
    search.set("pageSize", String(nextSize));
    router.push(`${pathname}?${search.toString()}`);
  }

  return (
    <div className="ops-pair ops-muted" style={{ marginTop: 12 }}>
      <span>共 {total} 条</span>
      <div className="ops-row">
        <button className="ops-outline" type="button" disabled={page <= 1} onClick={() => go(page - 1)} style={{ whiteSpace: "nowrap" }}>
          上一页
        </button>
        <span className="u-num">
          {page} / {pages}
        </span>
        <button className="ops-outline" type="button" disabled={page >= pages} onClick={() => go(page + 1)} style={{ whiteSpace: "nowrap" }}>
          下一页
        </button>
        <div className="ops-seg">
          {[25, 50, 100].map((size) => (
            <button key={size} type="button" aria-pressed={pageSize === size} onClick={() => go(1, size)}>
              {size}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

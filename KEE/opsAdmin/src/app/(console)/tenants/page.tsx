"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CopyId } from "@/components/CopyId";
import { DataTable } from "@/components/DataTable";
import { ExportButton } from "@/components/ExportButton";
import { LoadState } from "@/components/LoadState";
import { PageHeader } from "@/components/PageHeader";
import { Pager } from "@/components/Pager";
import { StatusBadge } from "@/components/StatusBadge";
import { useOps } from "@/components/useOps";
import { formatBytes, formatCount } from "@/lib/format";

type TenantList = {
  items: Array<{
    orgId: string;
    name: string;
    application: string | null;
    status: string;
    effectivePlan: string | null;
    kbCount: string;
    storageBytes: string | null;
    searches: string;
    lastActiveAt: string | null;
  }>;
  total: string;
};

const SORTS: Array<{ id: string; label: string }> = [
  { id: "name", label: "名称" },
  { id: "createdAt", label: "创建时间" },
  { id: "searches", label: "本月检索" },
  { id: "storageBytes", label: "存储" },
  { id: "lastActiveAt", label: "最后业务活动" },
];

function TenantsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { data, error, loading, reload } = useOps<TenantList>("/api/ops/v1/tenants");
  const [q, setQ] = useState(params.get("q") ?? "");
  const filtered = Boolean(params.get("q") || params.get("status") || params.get("plan") || params.get("risk") || params.get("application"));
  const sort = params.get("sort") ?? "createdAt";
  const order = params.get("order") ?? "desc";

  useEffect(() => {
    if (!loading) document.getElementById("ops-tenant-q")?.focus();
  }, [loading]);

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    next.set("page", "1");
    router.push(`/tenants?${next.toString()}`);
  }

  function toggleSort(id: string) {
    const next = new URLSearchParams(params.toString());
    next.set("sort", id);
    next.set("order", sort === id && order === "desc" ? "asc" : "desc");
    next.set("page", "1");
    router.push(`/tenants?${next.toString()}`);
  }

  if (loading) return <LoadState />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  return (
    <div>
      <PageHeader title="租户管理" actions={<ExportButton report="tenants" params={params} label="导出租户" />} />
      <form
        className="ops-row"
        style={{ flexWrap: "wrap", marginBottom: 16 }}
        onSubmit={(event) => {
          event.preventDefault();
          setFilter("q", q);
        }}
      >
        <input
          id="ops-tenant-q"
          value={q}
          onChange={(event) => setQ(event.target.value)}
          placeholder="名称或 UUID"
          aria-label="名称或 UUID"
          className="ops-input"
          style={{ width: 220 }}
        />
        <input
          defaultValue={params.get("application") ?? ""}
          placeholder="来源应用"
          aria-label="来源应用"
          className="ops-input"
          onBlur={(event) => setFilter("application", event.target.value)}
        />
        <select value={params.get("status") ?? ""} className="ops-select" aria-label="状态" onChange={(event) => setFilter("status", event.target.value)}>
          <option value="">全部状态</option>
          <option value="normal">正常</option>
          <option value="disabled">平台停用</option>
          <option value="suspended">应用暂停</option>
        </select>
        <select value={params.get("plan") ?? ""} className="ops-select" aria-label="当前套餐" onChange={(event) => setFilter("plan", event.target.value)}>
          <option value="">当前套餐</option>
          <option value="legacy">legacy</option>
          <option value="basic">basic</option>
          <option value="pro">pro</option>
          <option value="full">full</option>
        </select>
        <select value={params.get("risk") ?? ""} className="ops-select" aria-label="风险" onChange={(event) => setFilter("risk", event.target.value)}>
          <option value="">全部风险</option>
          <option value="warn">提醒</option>
          <option value="high">高风险</option>
          <option value="reached">已达限</option>
          <option value="closed_with_usage">未开放且有占用</option>
        </select>
        <button className="ops-btn" type="submit">
          搜索
        </button>
        <button type="button" className="ops-outline" onClick={() => router.push("/tenants")}>
          重置
        </button>
        {SORTS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="ops-outline"
            aria-pressed={sort === item.id}
            onClick={() => toggleSort(item.id)}
          >
            {item.label}
            {sort === item.id ? (order === "asc" ? " ↑" : " ↓") : ""}
          </button>
        ))}
      </form>
      {data.items.length === 0 ? (
        <LoadState empty emptyHint={filtered ? "没有匹配结果。可清除筛选后重试。" : "暂无租户数据。"} />
      ) : (
        <DataTable
          data={data.items}
          columns={[
            {
              header: "租户",
              cell: ({ row }) => (
                <div className="ops-row">
                  <span className="ops-avatar" style={{ width: 26, height: 26, borderRadius: 7, background: "var(--soft)", color: "var(--sub)" }}>
                    {row.original.name.slice(0, 1)}
                  </span>
                  <div>
                    <Link href={`/tenants/${row.original.orgId}?${params.toString()}`}>{row.original.name}</Link>
                    <div>
                      <CopyId id={row.original.orgId} />
                    </div>
                  </div>
                </div>
              ),
            },
            { header: "来源", cell: ({ row }) => row.original.application ?? "未绑定应用" },
            { header: "套餐", cell: ({ row }) => row.original.effectivePlan ?? "—" },
            { header: "库数", meta: { num: true }, cell: ({ row }) => formatCount(row.original.kbCount) },
            { header: "存储", meta: { num: true }, cell: ({ row }) => formatBytes(row.original.storageBytes) },
            { header: "本月检索", meta: { num: true }, cell: ({ row }) => formatCount(row.original.searches) },
            { header: "最后业务活动", cell: ({ row }) => row.original.lastActiveAt ?? "—" },
            { header: "状态", cell: ({ row }) => <StatusBadge status={row.original.status} /> },
          ]}
        />
      )}
      <Pager total={data.total} />
    </div>
  );
}

export default function TenantsPage() {
  return (
    <Suspense fallback={<LoadState />}>
      <TenantsInner />
    </Suspense>
  );
}

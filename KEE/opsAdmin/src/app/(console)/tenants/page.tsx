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
import { formatBytes, formatCount, formatStamp, relativeTime } from "@/lib/format";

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

const FILTER_LABELS: Record<string, string> = {
  q: "搜索",
  application: "来源",
  status: "状态",
  plan: "套餐",
  risk: "风险",
};

function TenantsInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { data, error, loading, reload } = useOps<TenantList>("/api/ops/v1/tenants");
  const urlQ = params.get("q") ?? "";
  const urlApplication = params.get("application") ?? "";
  const [q, setQ] = useState(urlQ);
  const [application, setApplication] = useState(urlApplication);
  const [draftKey, setDraftKey] = useState(`${urlQ}|${urlApplication}`);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filteredKeys = ["q", "status", "plan", "risk", "application"].filter((key) => params.get(key));
  const sort = params.get("sort") ?? "createdAt";
  const order = params.get("order") ?? "desc";
  const fromSearch = params.get("focus") === "search";
  if (draftKey !== `${urlQ}|${urlApplication}`) {
    setDraftKey(`${urlQ}|${urlApplication}`);
    setQ(urlQ);
    setApplication(urlApplication);
  }

  useEffect(() => {
    if (!loading && fromSearch) document.getElementById("ops-tenant-q")?.focus();
  }, [loading, fromSearch]);

  function push(next: URLSearchParams) {
    next.delete("focus");
    next.set("page", "1");
    router.push(`/tenants?${next.toString()}`);
  }

  function applyDraft() {
    const next = new URLSearchParams(params.toString());
    if (q) next.set("q", q);
    else next.delete("q");
    if (application) next.set("application", application);
    else next.delete("application");
    push(next);
  }

  function setFilter(key: string, value: string) {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    push(next);
  }

  function toggleSort(id: string) {
    const next = new URLSearchParams(params.toString());
    next.set("sort", id);
    next.set("order", sort === id && order === "desc" ? "asc" : "desc");
    next.set("page", "1");
    router.push(`/tenants?${next.toString()}`);
  }

  function sortHeader(id: string, label: string) {
    return (
      <button type="button" className="ops-text-btn" onClick={() => toggleSort(id)}>
        {label}
        {sort === id ? (order === "asc" ? " ↑" : " ↓") : ""}
      </button>
    );
  }

  if (loading) return <LoadState variant="table" />;
  if (error || !data) return <LoadState error={error} onRetry={reload} />;
  return (
    <div>
      <PageHeader
        title="用户管理"
        subtitle="当前快照。存储与本月检索按当前状态统计。"
        actions={<ExportButton report="tenants" params={params} label="导出用户" />}
      />
      <form
        className="ops-row"
        style={{ flexWrap: "wrap", marginBottom: 12 }}
        onSubmit={(event) => {
          event.preventDefault();
          applyDraft();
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
        <button className="ops-btn" type="submit">
          应用
        </button>
        <button type="button" className="ops-outline" aria-expanded={filtersOpen} onClick={() => setFiltersOpen((value) => !value)}>
          筛选{filteredKeys.length ? ` ${filteredKeys.length}` : ""}
        </button>
        <button
          type="button"
          className="ops-outline"
          onClick={() => {
            setQ("");
            setApplication("");
            router.push("/tenants");
          }}
        >
          重置
        </button>
        <label className="ops-muted">
          排序方式
          <select
            className="ops-select"
            value={sort}
            aria-label="排序方式"
            onChange={(event) => toggleSort(event.target.value)}
            style={{ marginLeft: 6 }}
          >
            <option value="createdAt">创建时间</option>
            <option value="name">名称</option>
            <option value="storageBytes">存储</option>
            <option value="searches">本月检索</option>
            <option value="lastActiveAt">最后业务活动</option>
          </select>
        </label>
      </form>
      {filtersOpen ? (
        <div className="ops-row" style={{ flexWrap: "wrap", marginBottom: 12 }}>
          <input
            value={application}
            onChange={(event) => setApplication(event.target.value)}
            placeholder="来源应用"
            aria-label="来源应用"
            className="ops-input"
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
          <button type="button" className="ops-btn" onClick={applyDraft}>
            应用来源
          </button>
        </div>
      ) : null}
      {filteredKeys.length ? (
        <div className="ops-row" style={{ flexWrap: "wrap", marginBottom: 12 }}>
          {filteredKeys.map((key) => (
            <button key={key} type="button" className="ops-outline" onClick={() => setFilter(key, "")}>
              {FILTER_LABELS[key]} {params.get(key)} ×
            </button>
          ))}
        </div>
      ) : null}
      {data.items.length === 0 ? (
        <div>
          <LoadState empty emptyHint={filteredKeys.length ? "没有匹配结果。" : "暂无用户数据。"} />
          {filteredKeys.length ? (
            <button type="button" className="ops-outline" style={{ marginTop: 12 }} onClick={() => router.push("/tenants")}>
              清除筛选
            </button>
          ) : null}
        </div>
      ) : (
        <DataTable
          data={data.items}
          columns={[
            {
              id: "name",
              header: () => sortHeader("name", "用户"),
              meta: { sort: sort === "name" ? (order === "asc" ? "ascending" : "descending") : "none" },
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
            {
              header: "套餐",
              cell: ({ row }) => <span className="ops-badge">{row.original.effectivePlan ?? "—"}</span>,
            },
            { header: "库数", meta: { num: true }, cell: ({ row }) => formatCount(row.original.kbCount) },
            {
              id: "storageBytes",
              header: () => sortHeader("storageBytes", "存储"),
              meta: { num: true, sort: sort === "storageBytes" ? (order === "asc" ? "ascending" : "descending") : "none" },
              cell: ({ row }) => formatBytes(row.original.storageBytes),
            },
            {
              id: "searches",
              header: () => sortHeader("searches", "本月检索"),
              meta: { num: true, sort: sort === "searches" ? (order === "asc" ? "ascending" : "descending") : "none" },
              cell: ({ row }) => formatCount(row.original.searches),
            },
            {
              id: "lastActiveAt",
              header: () => sortHeader("lastActiveAt", "最后业务活动"),
              meta: { sort: sort === "lastActiveAt" ? (order === "asc" ? "ascending" : "descending") : "none" },
              cell: ({ row }) =>
                row.original.lastActiveAt ? (
                  <span title={formatStamp(row.original.lastActiveAt)}>{relativeTime(row.original.lastActiveAt)}</span>
                ) : (
                  "—"
                ),
            },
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

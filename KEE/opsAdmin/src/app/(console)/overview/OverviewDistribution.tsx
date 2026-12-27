"use client";

import { useRouter } from "next/navigation";
import type { ReadonlyURLSearchParams } from "next/navigation";
import { useState } from "react";
import { DistributionCard } from "@/components/DistributionCard";
import { LoadState } from "@/components/LoadState";
import { useOps } from "@/components/useOps";
import { hrefFor } from "@/lib/nav";

export function OverviewDistribution({
  applications,
  params,
}: {
  applications: Array<{ application: string; tenants: string }>;
  params: ReadonlyURLSearchParams;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"app" | "plan">("app");
  const plans = useOps<{ plans: Array<{ plan: string; name: string; tenants: string }> }>("/api/ops/v1/resources", mode === "plan");
  const planItems = plans.data?.plans.map((row) => ({ key: row.plan, label: row.name || row.plan, value: row.tenants })) ?? [];
  const appItems = applications.map((row) => ({ key: row.application, label: row.application, value: row.tenants }));

  return (
    <div className="ops-grid ops-grid-single">
      {mode === "plan" && plans.loading ? (
        <article className="ops-panel">
          <div className="ops-pair">
            <h2 className="ops-h2">套餐分布</h2>
            <button type="button" className="ops-outline" onClick={() => setMode("app")}>
              按应用
            </button>
          </div>
          <LoadState variant="chart" />
        </article>
      ) : mode === "plan" && (plans.error || !plans.data) ? (
        <article className="ops-panel">
          <div className="ops-pair">
            <h2 className="ops-h2">套餐分布</h2>
            <button type="button" className="ops-outline" onClick={() => setMode("app")}>
              按应用
            </button>
          </div>
          <LoadState error={plans.error ?? "套餐分布加载失败"} onRetry={plans.reload} />
          <p className="ops-muted">应用分布仍保留，可切回查看。</p>
        </article>
      ) : (
        <DistributionCard
          title={mode === "app" ? "应用分布" : "套餐分布"}
          note={mode === "app" ? "表示用户归属，不解释为每次请求来源。" : "按生效套餐统计。"}
          items={mode === "app" ? appItems : planItems}
          onPick={(key) =>
            router.push(mode === "app" ? hrefFor("/tenants", params, { application: key }) : hrefFor("/tenants", params, { plan: key }))
          }
          extra={
            <button type="button" className="ops-outline" onClick={() => setMode(mode === "app" ? "plan" : "app")}>
              {mode === "app" ? "按套餐" : "按应用"}
            </button>
          }
        />
      )}
    </div>
  );
}

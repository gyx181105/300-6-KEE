export const METRIC_HELP: Record<string, { definition: string; source: string }> = {
  tenants: { definition: "当前仍存在的组织数，含停用与无调用组织。", source: "当前租户快照" },
  newTenants: { definition: "区间内新增的组织。硬删除无法恢复历史。", source: "当前租户快照" },
  activeTenants: { definition: "区间内至少一次检索准入或已记录模型调用的去重组织，标为资源活跃。", source: "区间日报" },
  monthSearches: { definition: "本月上海自然月的检索准入次数。", source: "本月配额" },
  sourceTokens: { definition: "就绪且未删除文档的原文 Tokens；未计量文档单独计数。", source: "当前资产快照" },
  billedStorage: { definition: "计费存储含回收站，不是物理磁盘占用。", source: "当前空间快照" },
  periodSearches: { definition: "所选区间内检索准入次数汇总。部分时段暂无计量时不把缺失补成零。", source: "区间日报" },
  periodModelCalls: { definition: "所选区间内已记录模型调用次数。部分时段暂无计量时单独标明。", source: "区间日报" },
};

export function metricTitle(id: string, range?: { from?: string; to?: string; asOf?: string }) {
  const help = METRIC_HELP[id];
  if (!help) return undefined;
  const window = range?.from && range?.to ? ` 时间 ${range.from} 至 ${range.to}` : "";
  const asOf = range?.asOf ? ` 更新 ${range.asOf}` : "";
  return `${help.definition}${window} 来源 ${help.source}${asOf}`;
}

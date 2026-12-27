export type RiskRow = {
  orgId: string;
  resource: string;
  risk: string;
  used: string;
  limit: string | null;
  ratio: number | null;
};

const RISK_ORDER: Record<string, number> = {
  closed_with_usage: 0,
  reached: 1,
  high: 2,
  warn: 3,
};

export function sortRisks<T extends RiskRow>(rows: T[]): T[] {
  return [...rows].sort((left, right) => {
    const rank = (RISK_ORDER[left.risk] ?? 9) - (RISK_ORDER[right.risk] ?? 9);
    if (rank !== 0) return rank;
    const leftRatio = left.ratio ?? -1;
    const rightRatio = right.ratio ?? -1;
    if (leftRatio !== rightRatio) return rightRatio - leftRatio;
    if (left.orgId !== right.orgId) return left.orgId.localeCompare(right.orgId);
    return left.resource.localeCompare(right.resource);
  });
}

export function pageRisks<T extends RiskRow>(rows: T[], page: number, pageSize: number) {
  const sorted = sortRisks(rows);
  const start = Math.max(0, (page - 1) * pageSize);
  return { items: sorted.slice(start, start + pageSize), total: sorted.length, sorted };
}

export type OverviewSnapshots = {
  tenants: string;
  newTenants: string;
  activeTenants: string;
  activeRate: number | null;
  monthSearches: string;
  sourceTokens: string | null;
  sourceTokenWarning: string | null;
  billedStorage: string | null;
  todayIncomplete: boolean;
  comparablePeriod: boolean;
  spaceStale: boolean;
  spaceAsOf: string | null;
};

export type OverviewRisk = {
  orgId: string;
  resource: string;
  risk: string;
  used: string;
  limit: string | null;
  ratio: number | null;
};

export type Overview = {
  snapshots: OverviewSnapshots;
  series: Array<Record<string, string | null>>;
  userSeries: Array<Record<string, string | null>>;
  applications: Array<{ application: string; tenants: string }>;
  risks: OverviewRisk[];
};

export function LoadState({
  error,
  requestId,
  empty,
  emptyHint,
  onRetry,
  variant = "table",
}: {
  error?: string;
  requestId?: string;
  empty?: boolean;
  emptyHint?: string;
  onRetry?: () => void;
  variant?: "cards" | "chart" | "table";
}) {
  if (error) {
    return (
      <div className="ops-error">
        <div>{error}</div>
        {requestId ? <div className="ops-muted">请求编号 {requestId}</div> : null}
        {onRetry ? (
          <button className="ops-outline" style={{ marginTop: 12 }} onClick={onRetry} type="button">
            重试
          </button>
        ) : null}
      </div>
    );
  }
  if (empty) {
    return <div className="ops-empty ops-muted">{emptyHint ?? "没有匹配结果。可清除筛选后重试。"}</div>;
  }
  const height = variant === "cards" ? 118 : variant === "chart" ? 236 : 180;
  return <div className={`ops-skel ops-skel-${variant}`} style={{ height }} aria-busy="true" aria-label="加载中" />;
}

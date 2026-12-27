export function LoadState({
  error,
  requestId,
  empty,
  emptyHint,
  onRetry,
}: {
  error?: string;
  requestId?: string;
  empty?: boolean;
  emptyHint?: string;
  onRetry?: () => void;
}) {
  if (error) {
    return (
      <div className="ops-error">
        <div>{error}</div>
        {requestId ? <div className="ops-muted">requestId: {requestId}</div> : null}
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
  return <div className="ops-skel" style={{ height: 96 }} aria-busy="true" aria-label="加载中" />;
}

export function httpErrorMessage(status: number, fallback?: string): string {
  if (status === 400) return fallback ? `请检查筛选条件：${fallback}` : "请检查筛选条件";
  if (status === 401) return "会话已过期，请重新登录";
  if (status === 403) return "当前账号无权查看这些数据";
  if (status === 404) return "记录不可用";
  if (status === 413) return "结果过大，请缩小筛选范围后重试";
  if (status === 429) return "请求过于频繁，请稍后再试";
  if (status === 503 || status === 504) return "服务暂时不可用，请重试";
  return fallback ?? "加载失败";
}

export function withRequestId(message: string, requestId?: string) {
  return requestId ? `${message}（请求编号 ${requestId}）` : message;
}

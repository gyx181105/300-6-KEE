export const modes = ["search", "context", "ask"] as const;
export type Mode = (typeof modes)[number];
export type KeyInfo = {
  id: string;
  name: string;
  prefix: string;
  scopes: Mode[];
  monthly_limit: number | null;
  calls: number;
  expires_at: string;
  last_used_at: string | null;
  expired: boolean;
  revoked_at: string | null;
};

export function payload(
  mode: Mode,
  query: string,
  k: number,
  budget: number,
  cite: boolean,
) {
  return {
    query: query.trim(),
    top_k: k,
    ...(mode === "search"
      ? {}
      : { max_tokens: budget, include_citations: cite }),
  };
}

// Do not place a live credential in copied snippets. Quote shell metacharacters.
export function curl(url: string, body: object) {
  const quote = (s: string) => "'" + s.replaceAll("'", "'\\''") + "'";
  return [
    "curl -X POST " + quote(url),
    '  -H "Authorization: Bearer $KEE_API_KEY"',
    "  -H 'Content-Type: application/json'",
    "  --data " + quote(JSON.stringify(body)),
  ].join(" " + String.fromCharCode(92) + "\n");
}

export function debugCall(path: string, key: string, body: object) {
  return fetch(path, {
    method: "POST",
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + key.trim(),
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

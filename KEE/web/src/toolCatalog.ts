import python from "./examples/kee-agent.py.txt?raw";
import javascript from "./examples/kee-agent.mjs.txt?raw";
import { modes, type Mode } from "./openApi";

export type Definition = {
  name: string;
  description: string;
  parameters: { type: "object"; properties: Record<string, { type: string }> };
};
export type Catalog = {
  total: number;
  tools: Definition[];
  bindings: Record<string, { method: "POST"; path: string; scope: Mode }>;
};
export const providers = ["OpenAI", "DeepSeek", "Qwen"] as const;
export type Provider = (typeof providers)[number];

export function discover(kb: string, key: string) {
  return fetch("/api/v1/open/kbs/" + encodeURIComponent(kb) + "/tools", {
    method: "GET",
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    headers: { Authorization: "Bearer " + key.trim() },
  });
}

export function validateCatalog(data: Catalog, kb: string) {
  if (
    !Array.isArray(data?.tools) ||
    data.tools.length !== data.total ||
    !data.tools.every((tool) => {
      const b = data.bindings?.[tool.name];
      return (
        tool.parameters?.type === "object" &&
        b?.method === "POST" &&
        modes.includes(b.scope) &&
        b.path === "/api/v1/open/kbs/" + encodeURIComponent(kb) + "/" + b.scope
      );
    })
  )
    throw new Error("Unexpected catalog");
  return data;
}

export function agentExample(
  language: "Python" | "JavaScript",
  provider: Provider,
  origin: string,
  kb: string,
) {
  const template = language === "Python" ? python : javascript;
  return template
    .replace("__ORIGIN__", () => JSON.stringify(origin))
    .replace("__KB__", () => JSON.stringify(encodeURIComponent(kb)))
    .replace("__FORMAT__", provider.toLowerCase());
}
export function mcpExample(origin: string, kb: string) {
  return JSON.stringify(
    {
      mcpServers: {
        kee: {
          type: "http",
          url: origin + "/api/v1/kbs/" + encodeURIComponent(kb) + "/mcp",
          headers: { Authorization: "Bearer <KEE_PERSONAL_ACCESS_TOKEN>" },
        },
      },
    },
    null,
    2,
  );
}

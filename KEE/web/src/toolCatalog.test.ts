import { describe, it, expect, vi } from "vitest";
import {
  agentExample,
  discover,
  mcpExample,
  providers,
  validateCatalog,
  type Catalog,
} from "./toolCatalog";

const catalog: Catalog = {
  total: 1,
  tools: [
    {
      name: "search_knowledge",
      description: "Find sources",
      parameters: { type: "object", properties: { query: { type: "string" } } },
    },
  ],
  bindings: {
    search_knowledge: {
      scope: "search",
      method: "POST",
      path: "/api/v1/open/kbs/demo/search",
    },
  },
};
describe("AI tool center", () => {
  it("does not use the browser session to discover tools", async () => {
    const mock = vi.fn().mockResolvedValue({});
    vi.stubGlobal("fetch", mock);
    try {
      await discover("demo", " sample ");
      expect(mock).toHaveBeenCalledWith("/api/v1/open/kbs/demo/tools", {
        method: "GET",
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        headers: { Authorization: "Bearer sample" },
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it("requires known, same-KB POST targets before sending a secret", () => {
    expect(validateCatalog(catalog, "demo")).toBe(catalog);
    expect(() => validateCatalog(catalog, "other")).toThrow();
    const unsafe = structuredClone(catalog);
    unsafe.bindings.search_knowledge.path = "https://example.invalid/search";
    expect(() => validateCatalog(unsafe, "demo")).toThrow();
    expect(() => validateCatalog({ ...catalog, total: 2 }, "demo")).toThrow();
  });
  it("exports a separate PAT template for MCP", () => {
    const config = JSON.parse(mcpExample("https://kee.test", "demo")).mcpServers
      .kee;
    expect(config.url).toBe("https://kee.test/api/v1/kbs/demo/mcp");
    expect(config.headers.Authorization).toBe(
      "Bearer <KEE_PERSONAL_ACCESS_TOKEN>",
    );
  });
  for (const provider of providers) {
    it("produces both server examples for " + provider, () => {
      for (const language of ["Python", "JavaScript"] as const) {
        const text = agentExample(
          language,
          provider,
          "https://kee.test",
          "demo",
        );
        expect(text).toContain("tools?format=" + provider.toLowerCase());
        expect(text).toContain("KEE_API_KEY");
        expect(text).toContain("MODEL_API_KEY");
        expect(text).toContain("tool_call_id");
        expect(text).not.toMatch(/__(ORIGIN|FORMAT|KB)__/);
      }
    });
  }
});

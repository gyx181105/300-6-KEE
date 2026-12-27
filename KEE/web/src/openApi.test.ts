import { describe, expect, it, vi } from "vitest";
import { curl, debugCall, payload } from "./openApi";

describe("Open platform console", () => {
  it("sends only relevant parameters", () => {
    expect(payload("search", " a ", 2, 64, true)).toEqual({
      query: "a",
      top_k: 2,
    });
    for (const mode of ["context", "ask"] as const) {
      expect(payload(mode, "q", 3, 512, false)).toEqual({
        query: "q",
        top_k: 3,
        max_tokens: 512,
        include_citations: false,
      });
    }
  });
  it("quotes apostrophes and uses an environment variable", () => {
    const code = curl("https://example.org", { query: "a'b" });
    expect(code).toContain("a'\\''b");
    expect(code).toContain("$KEE_API_KEY");
  });
  it("does not send cookies or follow redirects", async () => {
    const mock = vi.fn().mockResolvedValue({});
    vi.stubGlobal("fetch", mock);
    try {
      await debugCall("/api/v1/open/kbs/abc/search", " example ", {
        query: "abc",
      });
      expect(mock).toHaveBeenCalledWith(
        "/api/v1/open/kbs/abc/search",
        expect.objectContaining({
          credentials: "omit",
          redirect: "error",
          headers: expect.objectContaining({ Authorization: "Bearer example" }),
        }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

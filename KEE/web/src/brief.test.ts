import { expect, test } from "vitest";
import { clearQuestion, prepareQuestion, suggestions, takeQuestion } from "./brief";
const source = (name: string, questions: string[]) => ({
  id: name, name, brief: { summary: name, questions },
});
test("prioritizes the digest and rotates source documents without duplicates", () => {
  expect(suggestions([source("a", ["A", "A2"]), source("b", ["B", "A"])],
    { summary: "summary", questions: ["Overview", "A"] })).toEqual(["Overview", "A", "B", "A2"]);
  expect(suggestions([])).toEqual([]);
});
test("question handoff is single-use and bounded to the current KB and account", () => {
  prepareQuestion("a", "What changed?");
  expect(takeQuestion("a")).toBe("What changed?");
  expect(takeQuestion("a")).toBeUndefined();
  prepareQuestion("b", "Private");
  expect(takeQuestion("a")).toBeUndefined();
  prepareQuestion("b", "Private");
  clearQuestion();
  expect(takeQuestion("b")).toBeUndefined();
});

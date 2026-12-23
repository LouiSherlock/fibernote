import { beforeEach, describe, expect, it } from "vitest";
import {
  clearAllStashedDrafts,
  clearStashedDraft,
  discardStashedDraft,
  readStashedDraft,
  stashDraft,
} from "@/lib/draft-session-store";

describe("draft session store", () => {
  beforeEach(() => {
    clearAllStashedDrafts();
  });

  it("stores and returns copies so callers cannot mutate stashed arrays", () => {
    const input = { title: "t", content: "c", tagIds: ["a"] };
    stashDraft("n1", input);
    input.tagIds.push("b");

    const first = readStashedDraft("n1");
    expect(first).toEqual({ title: "t", content: "c", tagIds: ["a"] });
    first?.tagIds.push("mutated");
    expect(readStashedDraft("n1")?.tagIds).toEqual(["a"]);
  });

  it("clears individual or all stashed drafts", () => {
    stashDraft("n1", { title: "", content: "one", tagIds: [] });
    stashDraft("n2", { title: "", content: "two", tagIds: [] });
    clearStashedDraft("n1");
    expect(readStashedDraft("n1")).toBeNull();
    expect(readStashedDraft("n2")?.content).toBe("two");

    discardStashedDraft("n2");
    expect(readStashedDraft("n2")).toBeNull();
  });
});

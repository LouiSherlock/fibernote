import { describe, expect, it } from "vitest";
import {
  MAX_NOTE_CONTEXT_CHARS,
  buildNoteContext,
} from "@/lib/ai/prompts";

describe("buildNoteContext", () => {
  it("wraps the note title and body for the model", () => {
    const context = buildNoteContext({
      title: "周会记录",
      content: "下周完成登录页。",
    });

    expect(context).toContain("当前笔记标题：周会记录");
    expect(context).toContain("<note>");
    expect(context).toContain("下周完成登录页。");
    expect(context).toContain("</note>");
  });

  it("handles an empty title and body", () => {
    const context = buildNoteContext({ title: "   ", content: "" });

    expect(context).toContain("当前笔记标题：无标题笔记");
    expect(context).toContain("笔记正文为空");
  });

  it("returns nothing when no note is attached", () => {
    expect(buildNoteContext(null)).toBe("");
    expect(buildNoteContext(undefined)).toBe("");
  });

  it("truncates long notes and marks the cut", () => {
    const context = buildNoteContext({
      title: "长笔记",
      content: "a".repeat(MAX_NOTE_CONTEXT_CHARS + 100),
    });

    expect(context).toContain("以上仅为前一部分");
    expect(context.length).toBeLessThan(MAX_NOTE_CONTEXT_CHARS + 200);
  });
});

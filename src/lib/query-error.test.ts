import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api-client";
import { queryErrorMessage } from "@/lib/query-error";

describe("queryErrorMessage", () => {
  it("uses the localized ApiError message", () => {
    expect(
      queryErrorMessage(
        new ApiError("note_not_found", 404),
        "无法加载笔记，请检查网络后重试。",
      ),
    ).toBe("笔记不存在或已被删除。");
  });

  it("uses the fallback for raw network errors", () => {
    expect(
      queryErrorMessage(
        new TypeError("Failed to fetch"),
        "无法加载笔记，请检查网络后重试。",
      ),
    ).toBe("无法加载笔记，请检查网络后重试。");
  });
});

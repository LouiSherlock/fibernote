import { describe, expect, it } from "vitest";
import {
  isValidSharePassword,
  sharePasswordUrl,
} from "@/lib/share-password";

describe("isValidSharePassword", () => {
  it("accepts exactly six digits or letters", () => {
    expect(isValidSharePassword("abc123")).toBe(true);
    expect(isValidSharePassword("ABC123")).toBe(true);
    expect(isValidSharePassword("aB3dE9")).toBe(true);
    expect(isValidSharePassword("123456")).toBe(true);
  });

  it("rejects other lengths and characters", () => {
    expect(isValidSharePassword("abc12")).toBe(false);
    expect(isValidSharePassword("abc1234")).toBe(false);
    expect(isValidSharePassword("abc-12")).toBe(false);
    expect(isValidSharePassword("abc 12")).toBe(false);
    expect(isValidSharePassword("密码1234")).toBe(false);
  });
});

describe("sharePasswordUrl", () => {
  it("adds the password as the q parameter", () => {
    expect(sharePasswordUrl("https://example.com/share/token", "Ab3dE9")).toBe(
      "https://example.com/share/token?q=Ab3dE9",
    );
  });

  it("keeps other query parameters", () => {
    expect(
      sharePasswordUrl("https://example.com/share/token?from=mail", "Ab3dE9"),
    ).toBe("https://example.com/share/token?from=mail&q=Ab3dE9");
  });
});

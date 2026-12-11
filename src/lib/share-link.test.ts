import { beforeAll, describe, expect, it } from "vitest";
import {
  createShareToken,
  createUnlockToken,
  hashSharePassword,
  isValidCustomShareToken,
  isValidShareToken,
  shareUrlFor,
  verifySharePassword,
  verifyUnlockToken,
} from "@/lib/share-link";

beforeAll(() => {
  process.env.BETTER_AUTH_SECRET = "test-share-secret";
});

describe("share links", () => {
  it("hashes and verifies a share password", async () => {
    const stored = await hashSharePassword("correct horse");
    await expect(verifySharePassword("correct horse", stored)).resolves.toBe(
      true,
    );
    await expect(verifySharePassword("wrong horse", stored)).resolves.toBe(
      false,
    );
  });

  it("rejects malformed or mismatched unlock tokens", () => {
    const { token } = createUnlockToken({
      noteId: "note-1",
      shareToken: "share-1",
    });

    expect(verifyUnlockToken(token, "note-1", "share-1")).toBe(true);
    expect(verifyUnlockToken(token, "note-2", "share-1")).toBe(false);
    expect(verifyUnlockToken(token, "note-1", "share-2")).toBe(false);
    expect(verifyUnlockToken("not-a-token", "note-1", "share-1")).toBe(false);
    expect(
      verifyUnlockToken(token, "note-1", "share-1", Date.now() + 1000),
    ).toBe(false);
  });

  it("creates a local development share url from the request origin", () => {
    const request = new Request("http://internal.local/api/notes/x/share", {
      headers: { Origin: "http://localhost:3000" },
    });
    expect(shareUrlFor(request, "token-value")).toBe(
      "http://localhost:3000/share/token-value",
    );
  });

  it("creates unguessable tokens", () => {
    expect(createShareToken()).not.toBe(createShareToken());
  });

  it("validates custom share tokens", () => {
    expect(isValidCustomShareToken("my-note_1")).toBe(true);
    expect(isValidCustomShareToken("abc")).toBe(true);
    expect(isValidCustomShareToken("ab")).toBe(false);
    expect(isValidCustomShareToken("a".repeat(65))).toBe(false);
    expect(isValidCustomShareToken("bad/slug")).toBe(false);
    expect(isValidCustomShareToken("bad slug")).toBe(false);
    expect(isValidShareToken(createShareToken())).toBe(true);
    expect(isValidShareToken("abc")).toBe(true);
    expect(isValidShareToken("ab")).toBe(false);
  });
});

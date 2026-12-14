import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UIMessage } from "ai";

const signImageUrl = vi.hoisted(() =>
  vi.fn(async (key: string) => `https://signed.test/${key}?X-Amz-Signature=fresh`),
);

vi.mock("@/lib/storage", () => ({
  IMAGE_BUCKET: "fibernote-uploads",
  isOwnedImageKey: (userId: string, key: string) =>
    key.startsWith(`ai-images/${userId}/`),
  signImageUrl,
}));

import { refreshImageUrls } from "@/lib/ai/image-parts";

const endpoint = "https://storage.test";

function filePart(key: string) {
  return {
    type: "file" as const,
    mediaType: "image/png",
    filename: "shot.png",
    url: `${endpoint}/fibernote-uploads/${key}?X-Amz-Signature=old`,
  };
}

describe("refreshImageUrls", () => {
  beforeEach(() => {
    process.env.AWS_ENDPOINT_URL_S3 = endpoint;
    signImageUrl.mockClear();
  });

  it("mints a fresh signed URL for image parts", async () => {
    const messages = [
      {
        id: "u1",
        role: "user",
        parts: [
          filePart("ai-images/u1/shot.png"),
          { type: "text" as const, text: "看图" },
        ],
      },
    ] as unknown as UIMessage[];

    const result = await refreshImageUrls(messages, "u1");
    const parts = result[0].parts as { type: string; url?: string }[];
    const image = parts.find((part) => part.type === "file");

    expect(image?.url).toBe(
      "https://signed.test/ai-images/u1/shot.png?X-Amz-Signature=fresh",
    );
    expect(signImageUrl).toHaveBeenCalledWith("ai-images/u1/shot.png");
  });

  it("keeps data URLs untouched", async () => {
    const messages = [
      {
        id: "u1",
        role: "user",
        parts: [
          {
            type: "file" as const,
            mediaType: "image/png",
            url: "data:image/png;base64,abc",
          },
        ],
      },
    ] as unknown as UIMessage[];

    const result = await refreshImageUrls(messages, "u1");

    expect((result[0].parts[0] as { url: string }).url).toBe(
      "data:image/png;base64,abc",
    );
    expect(signImageUrl).not.toHaveBeenCalled();
  });

  it("drops image parts owned by another user", async () => {
    const messages = [
      {
        id: "u1",
        role: "user",
        parts: [filePart("ai-images/other/shot.png")],
      },
    ] as unknown as UIMessage[];

    const result = await refreshImageUrls(messages, "u1");

    expect(result[0].parts).toHaveLength(0);
    expect(signImageUrl).not.toHaveBeenCalled();
  });
});

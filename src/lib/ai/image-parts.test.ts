import { describe, expect, it, vi } from "vitest";
import type { UIMessage } from "ai";

vi.mock("@/lib/storage", () => ({
  IMAGE_BUCKET: "fibernote-uploads",
  isOwnedImageKey: (userId: string, key: string) =>
    key.startsWith(`ai-images/${userId}/`),
}));

import { keepOwnedImageParts } from "@/lib/ai/image-parts";

const endpoint = "https://storage.test";

function filePart(key: string, signature = "old") {
  return {
    type: "file" as const,
    mediaType: "image/png",
    filename: "shot.png",
    url: `${endpoint}/fibernote-uploads/${key}?X-Amz-Signature=${signature}`,
  };
}

describe("keepOwnedImageParts", () => {
  it("leaves the original signed URL untouched", () => {
    process.env.AWS_ENDPOINT_URL_S3 = endpoint;
    const messages = [
      {
        id: "u1",
        role: "user",
        parts: [filePart("ai-images/u1/shot.png"), { type: "text" as const, text: "看图" }],
      },
    ] as unknown as UIMessage[];

    const result = keepOwnedImageParts(messages, "u1");
    const image = (result[0].parts as { type: string; url?: string }[]).find(
      (part) => part.type === "file",
    );

    expect(image?.url).toBe(
      `${endpoint}/fibernote-uploads/ai-images/u1/shot.png?X-Amz-Signature=old`,
    );
  });

  it("keeps data URLs", () => {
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

    const result = keepOwnedImageParts(messages, "u1");

    expect((result[0].parts[0] as { url: string }).url).toBe(
      "data:image/png;base64,abc",
    );
  });

  it("drops image parts owned by another user", () => {
    process.env.AWS_ENDPOINT_URL_S3 = endpoint;
    const messages = [
      {
        id: "u1",
        role: "user",
        parts: [filePart("ai-images/other/shot.png")],
      },
    ] as unknown as UIMessage[];

    const result = keepOwnedImageParts(messages, "u1");

    expect(result[0].parts).toHaveLength(0);
  });
});

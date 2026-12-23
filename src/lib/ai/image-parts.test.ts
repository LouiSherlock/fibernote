import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UIMessage } from "ai";

const signImageUrlMock = vi.fn(async (key: string) => `https://signed.test/${key}?fresh=1`);

vi.mock("@/lib/storage", () => ({
  IMAGE_BUCKET: "fibernote-uploads",
  isOwnedImageKey: (userId: string, key: string) =>
    key.startsWith(`ai-images/${userId}/`) && !key.includes(".."),
  signImageUrl: (key: string) => signImageUrlMock(key),
}));

import {
  hasImageParts,
  keepOwnedImageParts,
  lastUserImageCount,
} from "@/lib/ai/image-parts";

const endpoint = "https://storage.test";

function filePart(key: string, signature = "old") {
  return {
    type: "file" as const,
    mediaType: "image/png",
    filename: "shot.png",
    url: `${endpoint}/fibernote-uploads/${key}?X-Amz-Signature=${signature}`,
  };
}

function messageWithParts(parts: unknown[], role: "user" | "assistant" = "user") {
  return [{ id: "m1", role, parts }] as unknown as UIMessage[];
}

describe("keepOwnedImageParts", () => {
  beforeEach(() => {
    process.env.AWS_ENDPOINT_URL_S3 = endpoint;
    signImageUrlMock.mockClear();
  });

  it("re-signs owned S3 image URLs", async () => {
    const result = await keepOwnedImageParts(
      messageWithParts([filePart("ai-images/u1/shot.png"), { type: "text", text: "看图" }]),
      "u1",
    );

    expect(result[0].parts[0]).toMatchObject({
      type: "file",
      url: "https://signed.test/ai-images/u1/shot.png?fresh=1",
    });
    expect(signImageUrlMock).toHaveBeenCalledWith("ai-images/u1/shot.png");
  });

  it("keeps data URLs whose header MIME matches the part mediaType", async () => {
    const result = await keepOwnedImageParts(
      messageWithParts([
        { type: "file", mediaType: "image/png", url: "data:image/png;base64,abc" },
      ]),
      "u1",
    );
    expect(result[0].parts).toHaveLength(1);
    expect(signImageUrlMock).not.toHaveBeenCalled();
  });

  it("drops image parts owned by another user or on another host", async () => {
    const result = await keepOwnedImageParts(
      messageWithParts([
        filePart("ai-images/other/shot.png"),
        {
          type: "file",
          mediaType: "image/png",
          url: `https://evil.test/fibernote-uploads/ai-images/u1/shot.png`,
        },
      ]),
      "u1",
    );
    expect(result[0].parts).toHaveLength(0);
  });

  it("drops non-image file parts so they cannot trigger server-side URL downloads (SSRF)", async () => {
    const result = await keepOwnedImageParts(
      messageWithParts([
        {
          type: "file",
          mediaType: "text/plain",
          url: "http://169.254.169.254.nip.io/latest/meta-data/iam/security-credentials/",
        },
        {
          type: "file",
          mediaType: "application/pdf",
          url: "http://127.0.0.1.nip.io:8080/internal",
        },
        { type: "text", text: "正常问题" },
      ]),
      "u1",
    );

    expect(result[0].parts).toEqual([{ type: "text", text: "正常问题" }]);
    expect(hasImageParts(result)).toBe(false);
  });

  it("drops spoofed mediaType/data URLs and non-allowed image types (vision check bypass)", async () => {
    const result = await keepOwnedImageParts(
      messageWithParts([
        // Declared text/plain so hasImageParts skips it, data URL is a PNG.
        { type: "file", mediaType: "text/plain", url: "data:image/png;base64,iVBORw0KGgo=" },
        // Mismatched data URL header MIME.
        { type: "file", mediaType: "image/png", url: "data:image/jpeg;base64,/9j/4AAQ" },
        // SVG is not in the allowed attachment types.
        { type: "file", mediaType: "image/svg+xml", url: "data:image/svg+xml;base64,PHN2Zz4=" },
        // Uppercase/spoofed media type variants must be rejected consistently.
        { type: "file", mediaType: "Image/PNG", url: "data:image/png;base64,iVBORw0KGgo=" },
      ]),
      "u1",
    );

    expect(result[0].parts).toHaveLength(0);
    expect(hasImageParts(result)).toBe(false);
  });

  it("drops file parts on assistant messages and reasoning-file parts", async () => {
    const assistantResult = await keepOwnedImageParts(
      messageWithParts(
        [filePart("ai-images/u1/shot.png"), { type: "text", text: "hi" }],
        "assistant",
      ),
      "u1",
    );
    expect(assistantResult[0].parts).toEqual([{ type: "text", text: "hi" }]);

    const reasoningResult = await keepOwnedImageParts(
      messageWithParts([
        {
          type: "reasoning-file",
          mediaType: "image/png",
          url: "http://169.254.169.254.nip.io/x",
        } as unknown,
      ]),
      "u1",
    );
    expect(reasoningResult[0].parts).toHaveLength(0);
  });

  it("caps images per user message to MAX_IMAGES", async () => {
    const parts = Array.from({ length: 6 }, (_, i) => ({
      type: "file",
      mediaType: "image/png",
      url: `data:image/png;base64,${"a".repeat(8)}${i}`,
    }));
    const result = await keepOwnedImageParts(messageWithParts(parts), "u1");
    expect(lastUserImageCount(result)).toBe(4);
  });
});

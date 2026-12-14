import { describe, expect, it } from "vitest";
import {
  detectImageMediaType,
  imageExtension,
  matchesImageSignature,
} from "@/lib/ai/image-utils";

describe("detectImageMediaType", () => {
  it("recognizes supported image types by MIME and extension", () => {
    expect(detectImageMediaType("shot.png", "")).toBe("image/png");
    expect(detectImageMediaType("photo.JPG", "image/jpeg")).toBe("image/jpeg");
    expect(detectImageMediaType("", "image/webp")).toBe("image/webp");
  });

  it("rejects other formats", () => {
    expect(detectImageMediaType("anim.gif", "image/gif")).toBeNull();
    expect(detectImageMediaType("vector.svg", "image/svg+xml")).toBeNull();
    expect(detectImageMediaType("notes.txt", "text/plain")).toBeNull();
  });
});

describe("imageExtension", () => {
  it("maps media types to storage extensions", () => {
    expect(imageExtension("image/png")).toBe("png");
    expect(imageExtension("image/jpeg")).toBe("jpg");
    expect(imageExtension("image/webp")).toBe("webp");
  });
});

describe("matchesImageSignature", () => {
  const pad = (bytes: number[]) => new Uint8Array([...bytes, ...Array(12).fill(0)]);

  it("accepts matching signatures", () => {
    expect(matchesImageSignature("image/png", pad([0x89, 0x50, 0x4e, 0x47]))).toBe(true);
    expect(matchesImageSignature("image/jpeg", pad([0xff, 0xd8, 0xff]))).toBe(true);
    expect(
      matchesImageSignature(
        "image/webp",
        new Uint8Array([
          0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50,
        ]),
      ),
    ).toBe(true);
  });

  it("rejects renamed or truncated files", () => {
    expect(matchesImageSignature("image/png", pad([0x25, 0x50, 0x44, 0x46]))).toBe(false);
    expect(matchesImageSignature("image/webp", new Uint8Array([0x52, 0x49]))).toBe(false);
  });
});

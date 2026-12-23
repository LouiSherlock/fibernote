import { isFileUIPart, type UIMessage } from "ai";
import { IMAGE_BUCKET, isOwnedImageKey, signImageUrl } from "@/lib/storage";
import {
  MAX_IMAGES,
  MAX_IMAGE_BYTES,
  type ImageMediaType,
} from "@/lib/ai/image-utils";

/** Extracts our S3 object key from a signed URL belonging to this user. */
export function ownedImageKeyFromUrl(url: string, userId: string) {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3?.trim();
  if (!endpoint) return null;

  try {
    const parsed = new URL(url);
    const endpointUrl = new URL(endpoint);
    if (parsed.host !== endpointUrl.host) return null;
    if (parsed.protocol !== endpointUrl.protocol) return null;
    const prefix = `/${IMAGE_BUCKET}/`;
    if (!parsed.pathname.startsWith(prefix)) return null;
    const key = decodeURIComponent(parsed.pathname.slice(prefix.length));
    return isOwnedImageKey(userId, key) ? key : null;
  } catch {
    return null;
  }
}

const IMAGE_MEDIA_TYPES: readonly ImageMediaType[] = [
  "image/png",
  "image/jpeg",
  "image/webp",
];

// Base64 expands binary by 4/3; leave room for the data URL prefix.
const MAX_DATA_URL_LENGTH = Math.ceil((MAX_IMAGE_BYTES * 4) / 3) + 128;
// Bound how many images a single request can make the server download from S3.
const MAX_TOTAL_IMAGE_PARTS = MAX_IMAGES * 8;

function isAllowedImageMediaType(mediaType: string): mediaType is ImageMediaType {
  return (IMAGE_MEDIA_TYPES as readonly string[]).includes(mediaType);
}

function isAllowedImageDataUrl(mediaType: ImageMediaType, url: string) {
  // The data URL header MIME must match the part mediaType so downstream media
  // detection cannot be steered to a different type than what we validated.
  const prefix = `data:${mediaType};base64,`;
  if (!url.startsWith(prefix)) return false;
  if (url.length > MAX_DATA_URL_LENGTH) return false;
  return url.length > prefix.length;
}

function isSupportedImageFilePart(part: UIMessage["parts"][number]) {
  return isFileUIPart(part) && isAllowedImageMediaType(part.mediaType);
}

/** Image parts living in the latest user message. */
export function lastUserImageCount(messages: UIMessage[]) {
  const lastUser = [...messages].reverse().find((message) => {
    return message.role === "user";
  });
  if (!lastUser) return 0;
  return lastUser.parts.filter(isSupportedImageFilePart).length;
}

/** Any image in the conversation history. */
export function hasImageParts(messages: UIMessage[]) {
  return messages.some(
    (message) =>
      message.role === "user" && message.parts.some(isSupportedImageFilePart),
  );
}

/**
 * Strips every file part that is not one of our user's PNG/JPEG/WebP images,
 * re-signs our S3 URLs, and caps image counts per message and per request.
 * Non-image file parts must never reach the model call: AI SDK would download
 * their URLs on the server (SSRF) and forward text/file bodies to the provider.
 */
export async function keepOwnedImageParts(
  messages: UIMessage[],
  userId: string,
): Promise<UIMessage[]> {
  let totalImages = 0;

  return Promise.all(
    messages.map(async (message) => {
      const parts: UIMessage["parts"] = [];
      let messageImages = 0;

      for (const part of message.parts) {
        if (part.type === "reasoning-file") continue;
        if (isFileUIPart(part)) {
          if (message.role !== "user") continue;
          if (!isAllowedImageMediaType(part.mediaType)) continue;

          if (part.url.startsWith("data:")) {
            if (!isAllowedImageDataUrl(part.mediaType, part.url)) continue;
            if (
              messageImages >= MAX_IMAGES ||
              totalImages >= MAX_TOTAL_IMAGE_PARTS
            ) {
              continue;
            }
            messageImages += 1;
            totalImages += 1;
            parts.push(part);
            continue;
          }

          const key = ownedImageKeyFromUrl(part.url, userId);
          if (!key) continue;
          if (
            messageImages >= MAX_IMAGES ||
            totalImages >= MAX_TOTAL_IMAGE_PARTS
          ) {
            continue;
          }
          messageImages += 1;
          totalImages += 1;
          const freshUrl = await signImageUrl(key);
          parts.push({ ...part, mediaType: part.mediaType, url: freshUrl });
          continue;
        }

        parts.push(part);
      }

      return { ...message, parts };
    }),
  );
}

import { isFileUIPart, type UIMessage } from "ai";
import {
  IMAGE_BUCKET,
  isOwnedImageKey,
  signImageUrl,
} from "@/lib/storage";

function keyFromOurUrl(url: string, userId: string) {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3?.trim();
  if (!endpoint) return null;

  try {
    const parsed = new URL(url);
    if (parsed.host !== new URL(endpoint).host) return null;
    const prefix = `/${IMAGE_BUCKET}/`;
    if (!parsed.pathname.startsWith(prefix)) return null;
    const key = decodeURIComponent(parsed.pathname.slice(prefix.length));
    return isOwnedImageKey(userId, key) ? key : null;
  } catch {
    return null;
  }
}

function isImageFilePart(
  part: UIMessage["parts"][number],
): part is Extract<UIMessage["parts"][number], { type: "file" }> {
  return isFileUIPart(part) && part.mediaType.startsWith("image/");
}

/** Image parts living in the latest user message. */
export function lastUserImageCount(messages: UIMessage[]) {
  const lastUser = [...messages].reverse().find((message) => {
    return message.role === "user";
  });
  if (!lastUser) return 0;
  return lastUser.parts.filter(isImageFilePart).length;
}

/** Any image in the conversation history. */
export function hasImageParts(messages: UIMessage[]) {
  return messages.some(
    (message) =>
      message.role === "user" && message.parts.some(isImageFilePart),
  );
}

/**
 * Image uploads are referenced by 5-minute signed URLs. History keeps those
 * parts for later turns, so mint a fresh URL for every request and drop
 * references that do not belong to this user.
 */
export async function refreshImageUrls(
  messages: UIMessage[],
  userId: string,
): Promise<UIMessage[]> {
  return Promise.all(
    messages.map(async (message) => {
      if (message.role !== "user") return message;

      const parts = await Promise.all(
        message.parts.map(async (part) => {
          if (!isImageFilePart(part)) return part;
          if (part.url.startsWith("data:")) return part;

          const key = keyFromOurUrl(part.url, userId);
          if (!key) return null;

          return { ...part, url: await signImageUrl(key) };
        }),
      );

      return {
        ...message,
        parts: parts.filter((part) => part !== null),
      } as UIMessage;
    }),
  );
}

import { isFileUIPart, type UIMessage } from "ai";
import { IMAGE_BUCKET, isOwnedImageKey } from "@/lib/storage";

/** Extracts our S3 object key from a signed URL belonging to this user. */
export function ownedImageKeyFromUrl(url: string, userId: string) {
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
 * Keep image parts that belong to this user and drop foreign references.
 * Signed URLs are intentionally left as-is: they expire after 7 days, and
 * an expired historical image simply fails instead of being re-signed here
 * (persisted conversation history re-signs from stored keys when loaded).
 */
export function keepOwnedImageParts(
  messages: UIMessage[],
  userId: string,
): UIMessage[] {
  return messages.map((message) => {
    if (message.role !== "user") return message;

    const parts = message.parts.filter((part) => {
      if (!isImageFilePart(part)) return true;
      if (part.url.startsWith("data:")) return true;
      return ownedImageKeyFromUrl(part.url, userId) !== null;
    });

    return { ...message, parts } as UIMessage;
  });
}

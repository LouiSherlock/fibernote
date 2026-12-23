import { randomUUID } from "node:crypto";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { HttpsProxyAgent } from "https-proxy-agent";
import { imageExtension, type ImageMediaType } from "@/lib/ai/image-utils";

/** Private bucket that backs AI image attachments. */
export const IMAGE_BUCKET =
  process.env.S3_BUCKET?.trim() || "fibernote-uploads";
// SigV4 presigned URLs are capped at one week by the AWS signer.
export const IMAGE_URL_TTL_SECONDS = 60 * 60 * 24 * 7;

let cachedClient: S3Client | null = null;

function storageProxy() {
  return (
    process.env.NEON_STORAGE_PROXY?.trim() ||
    process.env.HTTPS_PROXY?.trim() ||
    process.env.https_proxy?.trim() ||
    ""
  );
}

/** Proxy URL used for Neon Storage on networks that require one. */
export function getStorageProxyUrl(): string | null {
  return storageProxy() || null;
}

/**
 * Neon injects AWS_ENDPOINT_URL_S3 / AWS_REGION / AWS_ACCESS_KEY_ID /
 * AWS_SECRET_ACCESS_KEY for the linked branch. A proxy is only needed on
 * networks that block the storage endpoint directly (local dev here).
 */
function getClient() {
  if (cachedClient) return cachedClient;

  const proxy = storageProxy();
  cachedClient = new S3Client({
    forcePathStyle: true,
    ...(proxy
      ? {
          requestHandler: new NodeHttpHandler({
            httpsAgent: new HttpsProxyAgent(proxy),
          }),
        }
      : {}),
  });
  return cachedClient;
}

export function imageObjectKey(userId: string, mediaType: ImageMediaType) {
  return `ai-images/${userId}/${randomUUID()}.${imageExtension(mediaType)}`;
}

export function isOwnedImageKey(userId: string, key: string) {
  return key.startsWith(`ai-images/${userId}/`) && !key.includes("..");
}

export async function uploadImageObject(
  key: string,
  body: Buffer,
  mediaType: ImageMediaType,
) {
  await getClient().send(
    new PutObjectCommand({
      Bucket: IMAGE_BUCKET,
      Key: key,
      Body: body,
      ContentType: mediaType,
      CacheControl: `private, max-age=${IMAGE_URL_TTL_SECONDS}`,
    }),
  );
}

/** Seven-day GET link handed to the model and browser; histories re-sign on load. */
export async function signImageUrl(key: string) {
  return getSignedUrl(
    getClient(),
    new GetObjectCommand({ Bucket: IMAGE_BUCKET, Key: key }),
    { expiresIn: IMAGE_URL_TTL_SECONDS },
  );
}

/**
 * Best-effort removal for images that belonged to a deleted conversation or
 * note. Database cleanup must not be rolled back by a transient S3 failure.
 */
export async function deleteImageObjects(keys: string[]) {
  const uniqueKeys = Array.from(new Set(keys));
  await Promise.allSettled(
    uniqueKeys.map(async (key) => {
      try {
        await getClient().send(
          new DeleteObjectCommand({ Bucket: IMAGE_BUCKET, Key: key }),
        );
      } catch (error) {
        console.error("AI image cleanup failed:", key, error);
      }
    }),
  );
}

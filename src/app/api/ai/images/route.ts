import {
  MAX_IMAGE_BYTES,
  detectImageMediaType,
  matchesImageSignature,
} from "@/lib/ai/image-utils";
import {
  IMAGE_URL_TTL_SECONDS,
  imageObjectKey,
  signImageUrl,
  uploadImageObject,
} from "@/lib/storage";
import { requireUser, unauthorized } from "@/lib/session";

export const maxDuration = 30;

function errorResponse(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return errorResponse("请选择要上传的图片。", 400);
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return errorResponse("图片不能超过 10MB。", 413);
  }

  const mediaType = detectImageMediaType(file.name, file.type);
  if (!mediaType) {
    return errorResponse("仅支持 PNG、JPEG、WebP 图片。", 400);
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!matchesImageSignature(mediaType, bytes)) {
    return errorResponse("文件内容不是有效的图片。", 400);
  }

  const key = imageObjectKey(user.id, mediaType);
  try {
    await uploadImageObject(key, Buffer.from(bytes), mediaType);
    const url = await signImageUrl(key);
    return Response.json({
      name: file.name,
      key,
      mediaType,
      size: file.size,
      url,
      expiresAt: new Date(
        Date.now() + IMAGE_URL_TTL_SECONDS * 1000,
      ).toISOString(),
    });
  } catch (error) {
    console.error("AI image upload failed:", error);
    return errorResponse("图片上传失败，请稍后重试。", 502);
  }
}

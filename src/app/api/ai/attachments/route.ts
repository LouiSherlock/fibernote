import { MAX_ATTACHMENT_BYTES } from "@/lib/ai/attachment-utils";
import {
  AttachmentError,
  convertAttachmentToMarkdown,
} from "@/lib/ai/attachments";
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
    return errorResponse("请选择要上传的文件。", 400);
  }
  if (file.size > MAX_ATTACHMENT_BYTES) {
    return errorResponse("文件不能超过 10MB。", 413);
  }

  try {
    const result = await convertAttachmentToMarkdown(file);
    return Response.json(result);
  } catch (error) {
    if (error instanceof AttachmentError) {
      return errorResponse(
        error.code === "unsupported"
          ? "仅支持 Markdown、TXT 与 Word（.docx）文件。"
          : "附件里没有可解析的文字内容。",
        400,
      );
    }
    console.error("Attachment conversion failed:", error);
    return errorResponse("无法解析这个文件，请确认它是有效的文档。", 400);
  }
}

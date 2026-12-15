import {
  convertImportFileToNote,
  NoteImportError,
} from "@/lib/note-import";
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
    return errorResponse("请选择要导入的文件。", 400);
  }

  try {
    return Response.json(await convertImportFileToNote(file));
  } catch (error) {
    if (error instanceof NoteImportError) {
      if (error.code === "too_large") {
        return errorResponse("文件不能超过 10MB。", 413);
      }
      return errorResponse("仅支持 Markdown、TXT 与 Word（.docx）文件。", 400);
    }
    console.error("Note import conversion failed:", error);
    return errorResponse("无法解析这个文件，请确认它是有效的文档。", 400);
  }
}

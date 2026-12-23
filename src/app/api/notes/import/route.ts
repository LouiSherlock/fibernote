import {
  convertImportFileToNote,
  NoteImportError,
} from "@/lib/note-import";
import { requireUser, unauthorized } from "@/lib/session";

export const maxDuration = 30;

function errorResponse(code: string, status: number) {
  return Response.json({ error: code }, { status });
}

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 11 * 1024 * 1024) {
    return errorResponse("note_import_too_large", 413);
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return errorResponse("note_import_unsupported", 400);
  }

  try {
    return Response.json(await convertImportFileToNote(file));
  } catch (error) {
    if (error instanceof NoteImportError) {
      if (error.code === "too_large") {
        return errorResponse("note_import_too_large", 413);
      }
      if (error.code === "too_long") {
        return errorResponse("note_import_too_long", 400);
      }
      return errorResponse("note_import_unsupported", 400);
    }
    console.error("Note import conversion failed:", error);
    return errorResponse("note_import_parse_failed", 400);
  }
}

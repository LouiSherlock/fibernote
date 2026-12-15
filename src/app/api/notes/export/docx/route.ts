import { z } from "zod";
import {
  noteExportFileName,
  noteMarkdownDocument,
} from "@/lib/export-note";
import { requireUser, unauthorized } from "@/lib/session";

export const maxDuration = 30;

const exportSchema = z.object({
  title: z.string().max(500).default(""),
  content: z.string().max(1_000_000).default(""),
});

export async function POST(request: Request) {
  const user = await requireUser(request);
  if (!user) return unauthorized();

  const parsed = exportSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "invalid_note" }, { status: 400 });
  }

  try {
    // Keep the converter behind a dynamic import: native sharp is an async
    // external in Turbopack, and a static import makes the route's module
    // graph async, which can leave the exported converter undefined.
    const { markdownToDocx } = await import("@/lib/markdown-to-docx");
    const buffer = await markdownToDocx(noteMarkdownDocument(parsed.data));
    const fileName = `${noteExportFileName(parsed.data.title)}.docx`;
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="note.docx"; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    console.error("Word export failed", error);
    return Response.json({ error: "export_failed" }, { status: 500 });
  }
}

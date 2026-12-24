import "katex/dist/katex.min.css";
import type { Metadata } from "next";
import { SharedNoteView } from "@/components/share/shared-note-view";
import { QueryProvider } from "@/components/query-provider";

export const instant = false;

export const metadata: Metadata = {
  title: "分享笔记 · 云笺",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function SharePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <QueryProvider accountId={`share:${token}`}>
      <SharedNoteView token={token} />
    </QueryProvider>
  );
}

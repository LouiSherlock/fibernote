"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Markdown } from "@astryxdesign/core/Markdown";
import { Theme } from "@astryxdesign/core/theme";
import { defaultThemeSlug, themes } from "@/astryx-themes";
import type { Note } from "@/lib/workspace-types";
import { noteExportFileName } from "@/lib/export-note";
import {
  noteMarkdownComponents,
  noteMarkdownPlugins,
} from "./note-markdown";

type ExportableNote = Pick<Note, "title" | "content">;

const UNSUPPORTED_COLOR_FN = /\b(?:oklch|oklab|lab|lch|color-mix)\(/i;

function resolveColorToRgba(value: string, ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = "rgba(0, 0, 0, 0)";
  ctx.fillStyle = value;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return `rgba(${r}, ${g}, ${b}, ${(a / 255).toFixed(3)})`;
}

/**
 * PDF exports are intentionally monochrome: resolve unsupported color syntax
 * for html2canvas, then force text, backgrounds and borders into black/white.
 */
function normalizePdfColors(doc: Document, root: HTMLElement) {
  const view = doc.defaultView;
  if (!view) return;
  const canvas = doc.createElement("canvas");
  canvas.width = 1;
  canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return;

  const colorProps = [
    "color",
    "backgroundColor",
    "borderTopColor",
    "borderRightColor",
    "borderBottomColor",
    "borderLeftColor",
    "outlineColor",
    "textDecorationColor",
  ] as const;

  const elements = [root, ...root.querySelectorAll<HTMLElement>("*")];
  for (const el of elements) {
    const style = view.getComputedStyle(el);
    for (const prop of colorProps) {
      const val = style[prop];
      if (val && UNSUPPORTED_COLOR_FN.test(val)) {
        el.style[prop] = resolveColorToRgba(val, ctx);
      }
    }

    const tag = el.tagName.toLowerCase();
    if (tag === "svg" || el.closest("svg")) {
      if (tag === "svg") {
        el.style.setProperty("filter", "grayscale(1)", "important");
      }
      continue;
    }
    if (tag === "img") continue;

    el.style.setProperty("color", "#111111", "important");
    el.style.setProperty("background-color", "transparent", "important");
    el.style.setProperty("background-image", "none", "important");
    el.style.setProperty("border-color", "#111111", "important");
    el.style.setProperty("outline-color", "#111111", "important");
    el.style.setProperty("text-decoration-color", "#111111", "important");
    el.style.setProperty("box-shadow", "none", "important");
    el.style.setProperty("text-shadow", "none", "important");
  }

  root.style.setProperty("background-color", "#ffffff", "important");
}

interface PendingExport {
  note: ExportableNote;
  resolve: () => void;
  reject: (error: unknown) => void;
}

export interface NotePdfExporterHandle {
  exportNote: (note: ExportableNote) => Promise<void>;
}

export const NotePdfExporter = forwardRef<NotePdfExporterHandle>(
  function NotePdfExporter(_props, ref) {
    const [pendingExport, setPendingExport] =
      useState<PendingExport | null>(null);
    const elementRef = useRef<HTMLElement>(null);
    const isExportingRef = useRef(false);

    useImperativeHandle(
      ref,
      () => ({
        exportNote(note) {
          if (isExportingRef.current) {
            return Promise.reject(new Error("PDF export is already in progress."));
          }

          isExportingRef.current = true;
          return new Promise<void>((resolve, reject) => {
            setPendingExport({ note, resolve, reject });
          });
        },
      }),
      [],
    );

    useEffect(() => {
      if (!pendingExport) return;
      const currentExport = pendingExport;

      async function savePdf() {
        try {
          const element = elementRef.current;
          if (!element) throw new Error("PDF content is not available.");

          const { default: html2pdf } = await import("html2pdf.js");
          await document.fonts.ready;
          await new Promise<void>((resolve) => {
            requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
          });
          await html2pdf()
            .set({
              margin: 12,
              filename: `${noteExportFileName(currentExport.note.title)}.pdf`,
              image: { type: "jpeg", quality: 0.98 },
              enableLinks: true,
              html2canvas: {
                scale: 2,
                useCORS: true,
                backgroundColor: "#ffffff",
                onclone: (clonedDoc: Document, clonedElement: HTMLElement) => {
                  normalizePdfColors(clonedDoc, clonedElement);
                },
              },
              jsPDF: {
                unit: "mm",
                format: "a4",
                orientation: "portrait",
              },
            })
            .from(element)
            .save();
          currentExport.resolve();
        } catch (error) {
          currentExport.reject(error);
        } finally {
          isExportingRef.current = false;
          setPendingExport(null);
        }
      }

      void savePdf();
    }, [pendingExport]);

    if (!pendingExport) return null;

    return (
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 0,
          left: "-10000px",
          pointerEvents: "none",
        }}
      >
        <article
          ref={elementRef}
          style={{
            width: "186mm",
            boxSizing: "border-box",
            padding: "8mm",
            backgroundColor: "#ffffff",
            color: "#111111",
            fontSize: "11pt",
            lineHeight: 1.6,
          }}
        >
          <Theme theme={themes[defaultThemeSlug]} mode="light">
            <h1
              style={{
                margin: "0 0 8mm",
                fontSize: "22pt",
                lineHeight: 1.25,
                overflowWrap: "anywhere",
                color: "#111111",
              }}
            >
              {pendingExport.note.title.trim() || "无标题"}
            </h1>
            <Markdown
              density="default"
              contentWidth="100%"
              plugins={noteMarkdownPlugins}
              components={noteMarkdownComponents}
            >
              {pendingExport.note.content}
            </Markdown>
          </Theme>
        </article>
      </div>
    );
  },
);

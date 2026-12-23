"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useThemeMode } from "@/components/theme/app-theme";

interface MermaidDiagramProps {
  source: string;
  label?: string;
  mode?: "light" | "dark";
  onSettled?: (success: boolean) => void;
}

type DiagramResult =
  | { source: string; mode: "light" | "dark"; svg: string }
  | { source: string; mode: "light" | "dark"; hasError: true };

let nextRenderSeq = 0;

export function MermaidDiagram({
  source,
  label,
  mode,
  onSettled,
}: MermaidDiagramProps) {
  const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const { resolvedMode } = useThemeMode();
  const effectiveMode = mode ?? resolvedMode;
  const [result, setResult] = useState<DiagramResult | null>(null);
  const onSettledRef = useRef(onSettled);

  useEffect(() => {
    onSettledRef.current = onSettled;
  }, [onSettled]);

  useEffect(() => {
    let cancelled = false;

    async function renderDiagram() {
      try {
        const { default: mermaid } = await import("mermaid");
        mermaid.initialize({
          startOnLoad: false,
          theme: effectiveMode === "dark" ? "dark" : "default",
          securityLevel: "strict",
          suppressErrorRendering: true,
        });
        nextRenderSeq += 1;
        const renderId = `note-mermaid-${generatedId}-${nextRenderSeq}`;
        const rendered = await mermaid.render(renderId, source);
        if (!cancelled) {
          setResult({ source, mode: effectiveMode, svg: rendered.svg });
        }
      } catch {
        if (!cancelled) {
          setResult({ source, mode: effectiveMode, hasError: true });
        }
      }
    }

    void renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [generatedId, effectiveMode, source]);

  const currentResult =
    result?.source === source && result.mode === effectiveMode ? result : null;

  useEffect(() => {
    if (!currentResult) return;
    onSettledRef.current?.(!("hasError" in currentResult));
  }, [currentResult]);

  if (currentResult && "hasError" in currentResult) {
    return (
      <VStack className="note-mermaid-error" gap={2} role="status">
        <Text type="supporting">Mermaid 图表渲染失败，请检查图表语法。</Text>
        <pre>
          <code>{source}</code>
        </pre>
      </VStack>
    );
  }

  if (!currentResult || !("svg" in currentResult)) {
    return <Text type="supporting">正在渲染 Mermaid 图表…</Text>;
  }

  return (
    <figure
      className="note-mermaid-diagram"
      aria-label={label || "Mermaid 图表"}
      dangerouslySetInnerHTML={{ __html: currentResult.svg }}
    />
  );
}

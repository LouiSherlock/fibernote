"use client";

import { useEffect, useId, useState } from "react";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useThemeMode } from "@/components/theme/app-theme";

interface MermaidDiagramProps {
  source: string;
  label?: string;
}

type DiagramResult =
  | { source: string; svg: string }
  | { source: string; hasError: true };

export function MermaidDiagram({ source, label }: MermaidDiagramProps) {
  const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const { resolvedMode } = useThemeMode();
  const [result, setResult] = useState<DiagramResult | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function renderDiagram() {
      try {
        const { default: mermaid } = await import("mermaid");
        mermaid.initialize({
          startOnLoad: false,
          theme: resolvedMode === "dark" ? "dark" : "default",
          securityLevel: "strict",
          suppressErrorRendering: true,
        });
        const result = await mermaid.render(
          `note-mermaid-${generatedId}`,
          source,
        );
        if (!cancelled) setResult({ source, svg: result.svg });
      } catch {
        if (!cancelled) setResult({ source, hasError: true });
      }
    }

    void renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [generatedId, resolvedMode, source]);

  const currentResult = result?.source === source ? result : null;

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

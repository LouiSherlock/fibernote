"use client";

import type { MarkdownComponents } from "@astryxdesign/core/Markdown";
import {
  createMarkdownFenceTransform,
  createMarkdownPlugin,
  type MarkdownExtensionNode,
} from "@astryxdesign/core/Markdown/plugins";
import { BlockMath, InlineMath } from "react-katex";
import { MermaidDiagram } from "./mermaid-diagram";

type MermaidNode = MarkdownExtensionNode<
  "note-mermaid",
  "diagram",
  { readonly code: string; readonly label?: string },
  "block"
>;

const mermaidMarkdownPlugin = createMarkdownPlugin<
  "note-mermaid",
  MermaidNode
>({
  name: "note-mermaid",
  apiVersion: 1,
  transform: createMarkdownFenceTransform({
    languages: ["mermaid"],
    createNode: ({ code, meta }) => ({
      type: "extension",
      plugin: "note-mermaid",
      name: "diagram",
      display: "block",
      data: { code, ...(meta == null ? {} : { label: meta }) },
    }),
  }),
  renderers: {
    diagram: {
      render: ({ node }) => (
        <MermaidDiagram source={node.data.code} label={node.data.label} />
      ),
      toText: (node) => node.data.code,
    },
  },
});

export const noteMarkdownPlugins = [mermaidMarkdownPlugin];

export const noteMarkdownComponents: MarkdownComponents = {
  math: ({ value, display }) =>
    display === "block" ? (
      <BlockMath math={value} />
    ) : (
      <InlineMath math={value} />
    ),
};

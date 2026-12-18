"use client";

import type { MutableRefObject } from "react";
import { redo, undo } from "@codemirror/commands";
import { EditorView } from "@codemirror/view";
import {
  Bold,
  Code2,
  Heading1,
  Italic,
  Link2,
  List,
  ListOrdered,
  Redo2,
  Quote,
  Sigma,
  SquareRadical,
  Strikethrough,
  Undo2,
  Workflow,
} from "lucide-react";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Toolbar } from "@astryxdesign/core/Toolbar";

interface MarkdownSnippet {
  prefix: string;
  suffix: string;
  placeholder: string;
  mode?: "wrap" | "line" | "block";
}

interface ToolbarSnippet extends MarkdownSnippet {
  label: string;
  icon: typeof Bold;
}

const TOOLBAR_SNIPPETS: ToolbarSnippet[] = [
  { label: "一级标题", icon: Heading1, prefix: "# ", suffix: "", placeholder: "标题", mode: "line" },
  { label: "粗体", icon: Bold, prefix: "**", suffix: "**", placeholder: "粗体文字" },
  { label: "斜体", icon: Italic, prefix: "*", suffix: "*", placeholder: "斜体文字" },
  { label: "删除线", icon: Strikethrough, prefix: "~~", suffix: "~~", placeholder: "删除线文字" },
  { label: "无序列表", icon: List, prefix: "- ", suffix: "", placeholder: "列表项", mode: "line" },
  { label: "有序列表", icon: ListOrdered, prefix: "1. ", suffix: "", placeholder: "列表项", mode: "line" },
  { label: "引用", icon: Quote, prefix: "> ", suffix: "", placeholder: "引用文字", mode: "line" },
  { label: "代码块", icon: Code2, prefix: "```text\n", suffix: "\n```", placeholder: "代码", mode: "block" },
  { label: "插入链接", icon: Link2, prefix: "[", suffix: "](https://)", placeholder: "链接文字" },
  { label: "行内数学公式", icon: Sigma, prefix: "$", suffix: "$", placeholder: "x^2 + y^2 = z^2" },
  { label: "块级数学公式", icon: SquareRadical, prefix: "$$\n", suffix: "\n$$", placeholder: "\\sum_{i=1}^{n} x_i", mode: "block" },
  { label: "Mermaid 流程图", icon: Workflow, prefix: "```mermaid\n", suffix: "\n```", placeholder: "flowchart TD\n  A[开始] --> B[结束]", mode: "block" },
];

function applyMarkdownSnippet(view: EditorView, snippet: MarkdownSnippet) {
  const { from, to } = view.state.selection.main;
  const doc = view.state.doc;
  const selected = doc.sliceString(from, to);
  const content = selected || snippet.placeholder;

  if (snippet.mode === "line") {
    const line = doc.lineAt(from);
    const isApplied = line.text.startsWith(snippet.prefix);
    view.dispatch({
      changes: isApplied
        ? {
            from: line.from,
            to: line.from + snippet.prefix.length,
            insert: "",
          }
        : { from: line.from, insert: snippet.prefix },
    });
    view.focus();
    return;
  }

  if (snippet.mode === "block") {
    const before =
      from > 0 && doc.sliceString(from - 1, from) !== "\n" ? "\n\n" : "";
    const after =
      to < doc.length && doc.sliceString(to, to + 1) !== "\n" ? "\n\n" : "";
    const insert = `${before}${snippet.prefix}${content}${snippet.suffix}${after}`;
    const contentStart = from + before.length + snippet.prefix.length;
    view.dispatch({
      changes: { from, to, insert },
      selection: {
        anchor: contentStart,
        head: contentStart + content.length,
      },
    });
    view.focus();
    return;
  }

  const insert = `${snippet.prefix}${content}${snippet.suffix}`;
  const contentStart = from + snippet.prefix.length;
  view.dispatch({
    changes: { from, to, insert },
    selection: { anchor: contentStart, head: contentStart + content.length },
  });
  view.focus();
}

interface NoteEditorMarkdownToolbarProps {
  editorViewRef: MutableRefObject<EditorView | null>;
  isDisabled: boolean;
}

export function NoteEditorMarkdownToolbar({
  editorViewRef,
  isDisabled,
}: NoteEditorMarkdownToolbarProps) {
  function runHistoryCommand(command: "undo" | "redo") {
    const view = editorViewRef.current;
    if (!view) return;
    if (command === "undo") undo(view);
    else redo(view);
    view.focus();
  }

  function insertSnippet(snippet: MarkdownSnippet) {
    const view = editorViewRef.current;
    if (view) applyMarkdownSnippet(view, snippet);
  }

  return (
    <Toolbar
      label="Markdown 编辑工具栏"
      size="sm"
      gap={1}
      dividers={["bottom"]}
      startContent={
        <HStack gap={1} wrap="wrap">
          <IconButton
            label="撤销"
            tooltip="撤销 (Ctrl+Z)"
            icon={<Icon icon={Undo2} color="inherit" />}
            variant="ghost"
            size="sm"
            isDisabled={isDisabled}
            onClick={() => runHistoryCommand("undo")}
          />
          <IconButton
            label="重做"
            tooltip="重做 (Ctrl+Shift+Z)"
            icon={<Icon icon={Redo2} color="inherit" />}
            variant="ghost"
            size="sm"
            isDisabled={isDisabled}
            onClick={() => runHistoryCommand("redo")}
          />
          {TOOLBAR_SNIPPETS.map((snippet) => (
            <IconButton
              key={snippet.label}
              label={snippet.label}
              tooltip={snippet.label}
              icon={<Icon icon={snippet.icon} color="inherit" />}
              variant="ghost"
              size="sm"
              isDisabled={isDisabled}
              onClick={() => insertSnippet(snippet)}
            />
          ))}
        </HStack>
      }
    />
  );
}

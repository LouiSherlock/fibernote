"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { redo, redoDepth, undo, undoDepth } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import type { MarkdownComponents } from "@astryxdesign/core/Markdown";
import {
  Bold,
  Code2,
  Heading1,
  Italic,
  Link2,
  List,
  ListOrdered,
  Quote,
  Redo2,
  Sigma,
  SquareRadical,
  Strikethrough,
  Undo2,
  Workflow,
} from "lucide-react";
import {
  createMarkdownFenceTransform,
  createMarkdownPlugin,
  type MarkdownExtensionNode,
} from "@astryxdesign/core/Markdown/plugins";
import { BlockMath, InlineMath } from "react-katex";
import { tags } from "@lezer/highlight";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { LayoutHeader } from "@astryxdesign/core/Layout";
import { Markdown } from "@astryxdesign/core/Markdown";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import { ScrollableArea } from "@astryxdesign/core/ScrollableArea";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@astryxdesign/core/SegmentedControl";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Toolbar } from "@astryxdesign/core/Toolbar";
import { Timestamp } from "@astryxdesign/core/Timestamp";
import { useToast } from "@astryxdesign/core/Toast";
import { VStack } from "@astryxdesign/core/VStack";
import { useNote, useTags } from "@/hooks/use-notes";
import { exportNoteAsMarkdown } from "@/lib/export-note";
import { localDb, type LocalTag } from "@/lib/local-db";
import { deleteNote, saveNote } from "@/lib/note-store";
import { normalizeMathDelimiters } from "@/lib/normalize-math";
import { registerSaveFlush } from "@/lib/save-bus";
import { useUi } from "@/lib/ui-store";
import { MermaidDiagram } from "./mermaid-diagram";

const SAVE_DEBOUNCE_MS = 1500;

interface MarkdownSnippet {
  prefix: string;
  suffix: string;
  placeholder: string;
  mode?: "wrap" | "line" | "block";
}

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

const noteMarkdownPlugins = [mermaidMarkdownPlugin];
const noteMarkdownComponents: MarkdownComponents = {
  math: ({ value, display }) =>
    display === "block" ? (
      <BlockMath math={value} />
    ) : (
      <InlineMath math={value} />
    ),
};

const noteHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: "var(--color-text-primary)", fontWeight: "700" },
  { tag: tags.strong, color: "var(--color-text-primary)", fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  {
    tag: tags.strikethrough,
    textDecoration: "line-through",
    color: "var(--color-text-secondary)",
  },
  { tag: tags.link, color: "var(--color-text-accent)" },
  { tag: tags.url, color: "var(--color-text-accent)" },
  {
    tag: tags.monospace,
    color: "var(--color-text-secondary)",
    fontFamily: "var(--font-family-body)",
  },
  {
    tag: [tags.meta, tags.processingInstruction, tags.punctuation],
    color: "var(--color-text-secondary)",
  },
  { tag: tags.quote, color: "var(--color-text-secondary)" },
]);

const markdownExtensions = [
  markdown(),
  EditorView.lineWrapping,
  syntaxHighlighting(noteHighlightStyle),
];
const editorSetup = {
  lineNumbers: false,
  foldGutter: false,
  history: true,
  historyKeymap: true,
  highlightActiveLine: false,
  highlightActiveLineGutter: false,
  bracketMatching: true,
  syntaxHighlighting: false,
} as const;

type SaveState = "pending" | "saving" | "saved" | "error";

interface NoteDraft {
  title: string;
  content: string;
  tagIds: string[];
}

const EMPTY_DRAFT: NoteDraft = { title: "", content: "", tagIds: [] };

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "无法保存笔记，请重试。";
}

function sameDraft(a: NoteDraft, b: NoteDraft) {
  return (
    a.title === b.title &&
    a.content === b.content &&
    a.tagIds.length === b.tagIds.length &&
    a.tagIds.every((id, index) => id === b.tagIds[index])
  );
}

interface NoteEditorProps {
  id: string;
  onBack?: () => void;
  onCreateTag: () => void;
}

export function NoteEditor({ id, onBack, onCreateTag }: NoteEditorProps) {
  const note = useNote(id);
  const tags = useTags();
  const select = useUi((state) => state.select);
  const setError = useUi((state) => state.setError);
  const toast = useToast();

  // The draft only exists while the local edit differs from the stored note.
  // When it is null, the editor reads straight from IndexedDB, so a pull from
  // another device becomes visible without a state-syncing effect.
  const [draft, setDraft] = useState<NoteDraft | null>(null);
  const draftRef = useRef<NoteDraft | null>(null);
  const [isPreview, setIsPreview] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [historyDepth, setHistoryDepth] = useState({ undo: 0, redo: 0 });
  const editorViewRef = useRef<EditorView | null>(null);
  const skipUnmountSave = useRef(false);

  const stored = useMemo<NoteDraft>(
    () =>
      note
        ? {
            title: note.title,
            content: note.content,
            tagIds: note.tagIds,
          }
        : EMPTY_DRAFT,
    [note],
  );
  const value = draft ?? stored;
  const previewContent = useMemo(
    () => normalizeMathDelimiters(value.content),
    [value.content],
  );

  function applyDraft(next: NoteDraft) {
    if (note && sameDraft(next, stored)) {
      draftRef.current = null;
      setDraft(null);
      setSaveState("saved");
      return;
    }
    draftRef.current = next;
    setDraft(next);
    setSaveState("pending");
    setError(null);
  }

  function updateDraft(patch: Partial<NoteDraft>) {
    applyDraft({ ...(draftRef.current ?? stored), ...patch });
  }

  const persist = useCallback(
    async (snapshot: NoteDraft) => {
      setSaveState("saving");
      try {
        await saveNote({ id, ...snapshot });
        setSavedAt(new Date().toISOString());
        setError(null);
        if (draftRef.current && sameDraft(draftRef.current, snapshot)) {
          draftRef.current = null;
          setDraft(null);
          setSaveState("saved");
        } else {
          setSaveState("pending");
        }
      } catch (error) {
        setSaveState("error");
        setError(errorMessage(error));
      }
    },
    [id, setError],
  );

  useEffect(() => {
    if (!draft) return;
    const snapshot = draft;
    if (note && sameDraft(snapshot, stored)) return;

    const timeoutId = window.setTimeout(() => {
      const latestDraft = draftRef.current;
      if (!latestDraft) return;
      void persist(latestDraft);
    }, SAVE_DEBOUNCE_MS);

    return () => window.clearTimeout(timeoutId);
  }, [draft, note, persist, stored]);

  // The top-nav Save button asks the editor to commit a draft that is still in
  // the debounce window before syncing.
  useEffect(
    () =>
      registerSaveFlush(async () => {
        const snapshot = draftRef.current;
        if (!snapshot) return;
        await persist(snapshot);
      }),
    [persist],
  );

  // A note closed inside the debounce window still saves. A note removed from
  // the list (or another device) is skipped so the editor cannot resurrect it.
  useEffect(
    () => () => {
      if (skipUnmountSave.current) return;
      const latestDraft = draftRef.current;
      if (!latestDraft) return;
      void localDb.notes
        .get(id)
        .then((existing) => {
          if (!existing || existing.deletedAt) return;
          return saveNote({ id, ...latestDraft });
        })
        .catch((error: unknown) => {
          setError(errorMessage(error));
        });
    },
    [id, setError],
  );

  if (!note) {
    return (
      <VStack padding={8} gap={2}>
        <Text type="large">正在打开笔记…</Text>
        <Text type="supporting">笔记保存在本机，可离线继续编辑。</Text>
      </VStack>
    );
  }

  function toggleTag(tag: LocalTag) {
    const current = draftRef.current ?? stored;
    updateDraft({
      tagIds: current.tagIds.includes(tag.id)
        ? current.tagIds.filter((tagId) => tagId !== tag.id)
        : [...current.tagIds, tag.id],
    });
  }

  async function removeNote() {
    skipUnmountSave.current = true;
    setIsDeleting(true);
    try {
      await deleteNote(id);
      setIsDeleteOpen(false);
      select(null);
      setError(null);
      toast({ body: "笔记已移入回收站。" });
    } catch (error) {
      skipUnmountSave.current = false;
      setError(errorMessage(error));
      toast({ body: "删除笔记失败，请重试。", type: "error" });
    } finally {
      setIsDeleting(false);
    }
  }

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(value.content);
      toast({ body: "已复制笔记的 Markdown 内容。" });
    } catch {
      toast({ body: "复制失败，请检查浏览器权限。", type: "error" });
    }
  }

  function exportMarkdown() {
    try {
      exportNoteAsMarkdown({ title: value.title, content: value.content });
      toast({ body: "已导出 Markdown 文件。" });
    } catch {
      toast({ body: "导出失败，请重试。", type: "error" });
    }
  }

  function retrySave() {
    if (!draftRef.current) return;
    setSaveState("pending");
    setDraft({ ...draftRef.current });
  }

  function runHistoryCommand(command: typeof undo) {
    const view = editorViewRef.current;
    if (!view) return;
    command(view);
    view.focus();
  }

  function insertSnippet(snippet: MarkdownSnippet) {
    const view = editorViewRef.current;
    if (view) applyMarkdownSnippet(view, snippet);
  }

  const saveMeta =
    saveState === "pending"
      ? { label: "有未保存的更改", variant: "neutral" as const }
      : saveState === "saving"
        ? { label: "正在保存…", variant: "accent" as const }
        : saveState === "error"
          ? { label: "保存失败", variant: "error" as const }
          : { label: "已自动保存", variant: "success" as const };

  const lastUpdated =
    savedAt && savedAt > note.updatedAt ? savedAt : note.updatedAt;

  return (
    <VStack height="100%" minHeight={0} gap={0}>
      <LayoutHeader padding={4} hasDivider>
        <VStack gap={3}>
          <HStack hAlign="between" vAlign="center" gap={2}>
            <HStack gap={1} vAlign="center">
              {onBack && (
                <IconButton
                  label="返回笔记列表"
                  icon={<Icon icon="chevronLeft" />}
                  variant="ghost"
                  size="sm"
                  tooltip="返回笔记列表"
                  onClick={onBack}
                />
              )}
              <Text type="label" color="secondary">
                笔记
              </Text>
            </HStack>

            <HStack gap={2} vAlign="center">
              <SegmentedControl
                label="编辑或预览"
                value={isPreview ? "preview" : "edit"}
                onChange={(next) => setIsPreview(next === "preview")}
                size="sm"
              >
                <SegmentedControlItem value="edit" label="编辑" />
                <SegmentedControlItem value="preview" label="预览" />
              </SegmentedControl>
              <MoreMenu
                label="更多笔记操作"
                size="sm"
                variant="ghost"
                items={[
                  {
                    label: "复制 Markdown",
                    onClick: () => void copyMarkdown(),
                  },
                  {
                    label: "导出 Markdown",
                    onClick: exportMarkdown,
                  },
                  {
                    label: "标记标签",
                    items:
                      tags.length > 0
                        ? [
                            ...tags.map((tag) => ({
                              id: tag.id,
                              label: tag.name,
                              icon: value.tagIds.includes(tag.id) ? (
                                <Icon icon="check" color="accent" size="sm" />
                              ) : undefined,
                              onClick: () => toggleTag(tag),
                            })),
                            { type: "divider" as const },
                            {
                              label: "新建标签…",
                              onClick: onCreateTag,
                            },
                          ]
                        : [
                            {
                              label: "还没有标签",
                              isDisabled: true,
                            },
                            {
                              label: "新建标签…",
                              onClick: onCreateTag,
                            },
                          ],
                  },
                  { type: "divider" },
                  {
                    label: "删除笔记",
                    variant: "destructive",
                    onClick: () => setIsDeleteOpen(true),
                  },
                ]}
              />
            </HStack>
          </HStack>

          <TextInput
            label="笔记标题"
            isLabelHidden
            value={value.title}
            onChange={(next) =>
              updateDraft({ title: next.slice(0, 500) })
            }
            placeholder="无标题笔记"
            size="lg"
          />

          <HStack gap={3} vAlign="center" wrap="wrap">
            <Timestamp
              value={lastUpdated}
              format="relative"
              type="supporting"
              size="sm"
            />
            <Text type="supporting" size="sm">
              {value.content.trim().length.toLocaleString("zh-CN")} 字
            </Text>
            <HStack gap={1} vAlign="center">
              <StatusDot variant={saveMeta.variant} label={saveMeta.label} />
              <Text type="supporting" size="sm">
                {saveMeta.label}
              </Text>
            </HStack>
            {saveState === "error" && (
              <Button
                label="重试"
                variant="ghost"
                size="sm"
                onClick={retrySave}
              />
            )}
          </HStack>
        </VStack>
      </LayoutHeader>

      <VStack
        className="min-h-0 flex-1"
        height="100%"
        gap={4}
        paddingInline={5}
        paddingBlock={4}
      >
        <VStack className="min-h-0 flex-1" height="100%" gap={0}>
          {isPreview ? null : (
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
                    isDisabled={historyDepth.undo === 0}
                    onClick={() => runHistoryCommand(undo)}
                  />
                  <IconButton
                    label="重做"
                    tooltip="重做 (Ctrl+Shift+Z)"
                    icon={<Icon icon={Redo2} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    isDisabled={historyDepth.redo === 0}
                    onClick={() => runHistoryCommand(redo)}
                  />
                  <IconButton
                    label="一级标题"
                    tooltip="一级标题"
                    icon={<Icon icon={Heading1} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "# ",
                        suffix: "",
                        placeholder: "标题",
                        mode: "line",
                      })
                    }
                  />
                  <IconButton
                    label="粗体"
                    tooltip="粗体 (Ctrl+B)"
                    icon={<Icon icon={Bold} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "**",
                        suffix: "**",
                        placeholder: "粗体文字",
                      })
                    }
                  />
                  <IconButton
                    label="斜体"
                    tooltip="斜体 (Ctrl+I)"
                    icon={<Icon icon={Italic} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "*",
                        suffix: "*",
                        placeholder: "斜体文字",
                      })
                    }
                  />
                  <IconButton
                    label="删除线"
                    tooltip="删除线"
                    icon={<Icon icon={Strikethrough} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "~~",
                        suffix: "~~",
                        placeholder: "删除线文字",
                      })
                    }
                  />
                  <IconButton
                    label="无序列表"
                    tooltip="无序列表"
                    icon={<Icon icon={List} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "- ",
                        suffix: "",
                        placeholder: "列表项",
                        mode: "line",
                      })
                    }
                  />
                  <IconButton
                    label="有序列表"
                    tooltip="有序列表"
                    icon={<Icon icon={ListOrdered} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "1. ",
                        suffix: "",
                        placeholder: "列表项",
                        mode: "line",
                      })
                    }
                  />
                  <IconButton
                    label="引用"
                    tooltip="引用"
                    icon={<Icon icon={Quote} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "> ",
                        suffix: "",
                        placeholder: "引用文字",
                        mode: "line",
                      })
                    }
                  />
                  <IconButton
                    label="代码块"
                    tooltip="代码块"
                    icon={<Icon icon={Code2} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "```text\n",
                        suffix: "\n```",
                        placeholder: "代码",
                        mode: "block",
                      })
                    }
                  />
                  <IconButton
                    label="插入链接"
                    tooltip="插入链接"
                    icon={<Icon icon={Link2} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "[",
                        suffix: "](https://)",
                        placeholder: "链接文字",
                      })
                    }
                  />
                  <IconButton
                    label="行内数学公式"
                    tooltip="行内数学公式"
                    icon={<Icon icon={Sigma} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "$",
                        suffix: "$",
                        placeholder: "x^2 + y^2 = z^2",
                      })
                    }
                  />
                  <IconButton
                    label="块级数学公式"
                    tooltip="块级数学公式"
                    icon={<Icon icon={SquareRadical} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "$$\n",
                        suffix: "\n$$",
                        placeholder: "\\sum_{i=1}^{n} x_i",
                        mode: "block",
                      })
                    }
                  />
                  <IconButton
                    label="Mermaid 流程图"
                    tooltip="Mermaid 流程图"
                    icon={<Icon icon={Workflow} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      insertSnippet({
                        prefix: "```mermaid\n",
                        suffix: "\n```",
                        placeholder: "flowchart TD\n  A[开始] --> B[结束]",
                        mode: "block",
                      })
                    }
                  />
                </HStack>
              }
            />
          )}

          <CodeMirror
            aria-label="笔记 Markdown 内容"
            className={
              isPreview ? "note-editor hidden" : "note-editor min-h-0 flex-1"
            }
            height="100%"
            value={value.content}
            extensions={markdownExtensions}
            basicSetup={editorSetup}
            placeholder="写点什么… 支持 Markdown、数学公式和 Mermaid"
            onCreateEditor={(view) => {
              editorViewRef.current = view;
              setHistoryDepth({
                undo: undoDepth(view.state),
                redo: redoDepth(view.state),
              });
            }}
            onChange={(next, update) => {
              updateDraft({ content: next });
              setHistoryDepth({
                undo: undoDepth(update.state),
                redo: redoDepth(update.state),
              });
            }}
          />

          {isPreview ? (
            <ScrollableArea
              axis="block"
              label="笔记预览"
              height="100%"
              padding={6}
            >
              {previewContent.trim() ? (
                <Markdown
                  density="default"
                  contentWidth={720}
                  plugins={noteMarkdownPlugins}
                  components={noteMarkdownComponents}
                >
                  {previewContent}
                </Markdown>
              ) : (
                <EmptyState
                  isCompact
                  headingLevel={2}
                  title="还没有内容"
                  description="切回编辑，写下第一条想法。"
                  actions={
                    <Button
                      label="继续编辑"
                      variant="secondary"
                      size="sm"
                      onClick={() => setIsPreview(false)}
                    />
                  }
                />
              )}
            </ScrollableArea>
          ) : null}
        </VStack>
      </VStack>

      <AlertDialog
        isOpen={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="将这篇笔记移入回收站？"
        description={`“${value.title.trim() || "无标题"}”会暂时保留在回收站，你可以之后恢复或永久删除。`}
        actionLabel="移入回收站"
        cancelLabel="取消"
        isActionLoading={isDeleting}
        onAction={() => void removeNote()}
      />
    </VStack>
  );
}

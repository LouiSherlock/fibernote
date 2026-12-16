"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { redo, undo } from "@codemirror/commands";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import {
  Bold,
  Code2,
  Copy,
  Download,
  Eye,
  FileDown,
  FileType,
  Heading1,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  PanelLeftOpen,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Quote,
  Redo2,
  Save,
  Share2,
  Sigma,
  SquareRadical,
  Strikethrough,
  Tag as TagIcon,
  Tags,
  Trash2,
  Undo2,
  Workflow,
} from "lucide-react";
import { tags as highlightTags } from "@lezer/highlight";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { LayoutHeader } from "@astryxdesign/core/Layout";
import { Markdown } from "@astryxdesign/core/Markdown";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { ScrollableArea } from "@astryxdesign/core/ScrollableArea";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@astryxdesign/core/SegmentedControl";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Toolbar } from "@astryxdesign/core/Toolbar";
import { NoteTimestamp } from "@/components/common/note-timestamp";
import { useToast } from "@/hooks/use-toast";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { useNoteDetail, useTags } from "@/hooks/use-notes";
import {
  useDeleteNoteMutation,
  useSaveNoteMutation,
} from "@/hooks/use-workspace-mutations";
import type { AiNoteContext, NoteEditorActions } from "@/lib/ai/types";
import { appendNoteContent, extractHeadingTitle } from "@/lib/ai/note-tool-utils";
import { BrandIllustration } from "@/components/forms/brand-illustration";
import {
  exportNoteAsDocx,
  exportNoteAsMarkdown,
} from "@/lib/export-note";
import { normalizeMathDelimiters } from "@/lib/normalize-math";
import { useUi } from "@/lib/ui-store";
import { patchNote } from "@/lib/workspace-query";
import type { Note, NoteRole, Tag } from "@/lib/workspace-types";
import {
  noteMarkdownComponents,
  noteMarkdownPlugins,
} from "./note-markdown";
import { ShareDialog } from "./share-dialog";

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

const noteHighlightStyle = HighlightStyle.define([
  { tag: highlightTags.heading, color: "var(--color-text-primary)", fontWeight: "700" },
  { tag: highlightTags.strong, color: "var(--color-text-primary)", fontWeight: "700" },
  { tag: highlightTags.emphasis, fontStyle: "italic" },
  {
    tag: highlightTags.strikethrough,
    textDecoration: "line-through",
    color: "var(--color-text-secondary)",
  },
  { tag: highlightTags.link, color: "var(--color-text-accent)" },
  { tag: highlightTags.url, color: "var(--color-text-accent)" },
  {
    tag: highlightTags.monospace,
    color: "var(--color-text-secondary)",
    fontFamily: "var(--font-family-body)",
  },
  {
    tag: [highlightTags.meta, highlightTags.processingInstruction, highlightTags.punctuation],
    color: "var(--color-text-secondary)",
  },
  { tag: highlightTags.quote, color: "var(--color-text-secondary)" },
]);

const markdownExtensions = [
  markdown(),
  EditorView.lineWrapping,
  syntaxHighlighting(noteHighlightStyle),
];
const editorSetup = {
  lineNumbers: false,
  foldGutter: false,
  highlightActiveLine: false,
  highlightActiveLineGutter: false,
  bracketMatching: true,
  syntaxHighlighting: false,
} as const;

interface NoteDraft {
  title: string;
  content: string;
  tagIds: string[];
}

const EMPTY_DRAFT: NoteDraft = { title: "", content: "", tagIds: [] };

function draftFrom(note: Note): NoteDraft {
  return { title: note.title, content: note.content, tagIds: note.tagIds };
}

function sameDraft(a: NoteDraft, b: NoteDraft) {
  return (
    a.title === b.title &&
    a.content === b.content &&
    a.tagIds.length === b.tagIds.length &&
    a.tagIds.every((id, index) => id === b.tagIds[index])
  );
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "无法保存笔记，请重试。";
}

interface NoteEditorProps {
  id: string;
  accountId: string;
  isNew: boolean;
  aiNoteRef?: MutableRefObject<AiNoteContext | null>;
  editorActionsRef?: MutableRefObject<NoteEditorActions | null>;
  isLocked?: boolean;
  isAiWriting?: boolean;
  onNewNoteInitialized: (id: string) => void;
  isExpanded: boolean;
  canExpand: boolean;
  onBack?: () => void;
  onShowList?: () => void;
  onToggleExpand: () => void;
  onCreateTag: () => void;
  onExportPdf: (note: Pick<Note, "title" | "content">) => Promise<void>;
}

export function NoteEditor({
  id,
  accountId,
  isNew,
  aiNoteRef,
  editorActionsRef,
  isLocked = false,
  isAiWriting = false,
  onNewNoteInitialized,
  isExpanded,
  canExpand,
  onBack,
  onShowList,
  onToggleExpand,
  onCreateTag,
  onExportPdf,
}: NoteEditorProps) {
  const note = useNoteDetail(id);
  const tags = useTags();
  const isNarrow = useMediaQuery("(max-width: 767px)");
  const select = useUi((state) => state.select);
  const setError = useUi((state) => state.setError);
  const setUnsavedChanges = useUi((state) => state.setUnsavedChanges);
  const toast = useToast();
  const saveMutation = useSaveNoteMutation(id);
  const deleteMutation = useDeleteNoteMutation();

  const [draft, setDraft] = useState<NoteDraft | null>(null);
  const [saved, setSaved] = useState<NoteDraft | null>(() =>
    note ? draftFrom(note) : null,
  );
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [isPreview, setIsPreview] = useState(!isNew);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isActionBarVisible, setIsActionBarVisible] = useState(true);
  const editorViewRef = useRef<EditorView | null>(null);
  const draftRef = useRef(draft);
  const actionBarScroll = useRef<{ target: EventTarget | null; top: number }>({
    target: null,
    top: 0,
  });

  // Keep the draft empty until the user edits. A clean editor then always
  // reflects the latest detail query, including another tab's updates.
  if (note && saved === null) {
    const initial = draftFrom(note);
    setSaved(initial);
  }

  const value = draft ?? (note ? draftFrom(note) : EMPTY_DRAFT);
  const accessRole: NoteRole =
    note?.accessRole ?? (note?.ownerId && note.ownerId !== accountId ? "viewer" : "owner");
  const isOwner = accessRole === "owner";
  const canEdit = accessRole !== "viewer";
  const isDirty = draft !== null && saved !== null && !sameDraft(draft, saved);
  const previewContent = useMemo(
    () => normalizeMathDelimiters(value.content),
    [value.content],
  );

  useEffect(() => {
    setUnsavedChanges(isDirty);
  }, [isDirty, setUnsavedChanges]);

  // The AI panel lives beside the editor, so hand it the live draft rather than
  // the last saved body. Writing to a ref avoids a parent render per keystroke.
  useEffect(() => {
    if (!aiNoteRef) return;
    aiNoteRef.current = {
      id,
      title: value.title,
      content: value.content,
      folderId: note?.folderId,
    };
    return () => {
      aiNoteRef.current = null;
    };
  }, [aiNoteRef, id, note?.folderId, value.title, value.content]);

  useEffect(() => {
    if (isNew) onNewNoteInitialized(id);
  }, [id, isNew, onNewNoteInitialized]);

  useEffect(() => () => setUnsavedChanges(false), [setUnsavedChanges]);

  // The mobile action bar follows the scroll direction: it steps out of the
  // way while reading downward and returns as soon as the reader scrolls up.
  useEffect(() => {
    if (!isNarrow) return;

    function handleScroll(event: Event) {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      const next = target.scrollTop;
      const last = actionBarScroll.current;
      if (last.target !== target) {
        actionBarScroll.current = { target, top: next };
        return;
      }
      const delta = next - last.top;
      if (Math.abs(delta) < 6) return;
      actionBarScroll.current = { target, top: next };
      if (next <= 8) {
        setIsActionBarVisible(true);
        return;
      }
      setIsActionBarVisible(delta < 0);
    }

    // Scroll events do not bubble, so listen in the capture phase to see the
    // editor and preview scroll regions as well as the page itself.
    document.addEventListener("scroll", handleScroll, true);
    return () => document.removeEventListener("scroll", handleScroll, true);
  }, [isNarrow]);

  function updateDraft(patch: Partial<NoteDraft>) {
    const currentDraft = draftRef.current;
    if (currentDraft === null && note) setSaved(draftFrom(note));
    const next = { ...(currentDraft ?? value), ...patch };
    draftRef.current = next;
    setDraft(next);
  }

  /** Apply AI content to the draft without leaving the current view mode. */
  function applyEditorContent(
    nextContent: string,
    mode: "append" | "replace",
  ) {
    const heading = extractHeadingTitle(nextContent);
    const nextTitle =
      heading && (mode === "replace" || !value.title.trim())
        ? heading.slice(0, 500)
        : value.title;

    // Keep the AI snapshot synchronous so an automatic follow-up request sees
    // the draft that was just edited, before React commits the next render.
    if (aiNoteRef) {
      aiNoteRef.current = {
        id,
        title: nextTitle,
        content: nextContent,
        folderId: note?.folderId,
      };
    }
    updateDraft({
      content: nextContent,
      ...(nextTitle !== value.title ? { title: nextTitle } : {}),
    });
  }

  function appendContent(content: string) {
    if (!canEdit || !content.trim()) return false;
    applyEditorContent(appendNoteContent(value.content, content), "append");
    return true;
  }

  function replaceContent(content: string) {
    if (!canEdit || !content.trim()) return false;
    applyEditorContent(content, "replace");
    return true;
  }

  function applyTagIds(tagIds: string[]) {
    if (!canEdit) return;
    updateDraft({ tagIds });
    setSaved((previous) => (previous ? { ...previous, tagIds } : previous));
  }

  const save = useCallback(async () => {
    if (saveMutation.isPending) return;
    if (!draft || !saved || !canEdit || sameDraft(draft, saved)) {
      return;
    }
    const snapshot = draft;
    try {
      const savedNote = await saveMutation.mutateAsync({
        id,
        patch: {
          title: snapshot.title,
          content: snapshot.content,
          tagIds: snapshot.tagIds,
        },
      });
      setSaved(snapshot);
      // Do not let an older response replace a newer unsaved draft in the
      // shared cache. The editor keeps the newer draft; the next save commits it.
      const currentDraft = draftRef.current ?? draft;
      if (sameDraft(currentDraft, snapshot)) {
        patchNote(savedNote);
        draftRef.current = null;
        setDraft(null);
      }
      setSavedAt(new Date().toISOString());
      setError(null);
      toast({ body: "笔记已保存。" });
    } catch (error) {
      setError(errorMessage(error));
      toast({ body: "保存失败，请重试。", type: "error" });
    }
  }, [draft, saved, canEdit, saveMutation, id, setError, toast]);

  useEffect(() => {
    if (!editorActionsRef) return;
    editorActionsRef.current = {
      appendContent,
      replaceContent,
      applyTagIds,
    };
    return () => {
      editorActionsRef.current = null;
    };
  });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        void save();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [save]);

  if (!note) {
    return (
      <VStack height="100%" hAlign="center" vAlign="center" padding={8} gap={4}>
        <VStack width="100%" maxWidth={200}>
          <BrandIllustration />
        </VStack>
        <Text type="large">正在打开笔记…</Text>
      </VStack>
    );
  }

  async function toggleTag(tag: Tag) {
    if (!canEdit) return;
    const currentTagIds = draftRef.current?.tagIds ?? value.tagIds;
    const isAdding = !currentTagIds.includes(tag.id);
    const nextTagIds = isAdding
      ? [...currentTagIds, tag.id]
      : currentTagIds.filter((tagId) => tagId !== tag.id);

    // Tags take effect on their own: show the change in the draft at once and
    // persist it right away, so the note list and tag counts update without
    // waiting for the Save button. Title/content edits stay unsaved.
    updateDraft({ tagIds: nextTagIds });
    try {
      const savedNote = await saveMutation.mutateAsync({
        id,
        patch: { tagIds: nextTagIds },
      });
      setSaved((previous) =>
        previous ? { ...previous, tagIds: savedNote.tagIds } : previous,
      );
      patchNote(savedNote);
      setError(null);
      toast({
        body: isAdding
          ? `已添加标签“${tag.name}”。`
          : `已移除标签“${tag.name}”。`,
      });
    } catch (error) {
      setError(errorMessage(error));
      toast({ body: "更新标签失败，请重试。", type: "error" });
    }
  }

  async function togglePin() {
    if (!note || !isOwner) return;
    const nextPinned = !note.isPinned;
    try {
      const savedNote = await saveMutation.mutateAsync({
        id,
        patch: { isPinned: nextPinned },
      });
      patchNote(savedNote);
      setError(null);
      toast({
        body: nextPinned ? "笔记已置顶。" : "已取消置顶。",
      });
    } catch (error) {
      setError(errorMessage(error));
      toast({ body: "更新置顶状态失败，请重试。", type: "error" });
    }
  }

  async function removeNote() {
    try {
      await deleteMutation.mutateAsync(id);
      setUnsavedChanges(false);
      setIsDeleteOpen(false);
      select(null);
      setError(null);
      toast({ body: "笔记已移入回收站。" });
    } catch (error) {
      setError(errorMessage(error));
      toast({ body: "删除笔记失败，请重试。", type: "error" });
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

  async function exportWord() {
    try {
      await exportNoteAsDocx({ title: value.title, content: value.content });
      toast({ body: "已导出 Word 文件。" });
    } catch {
      toast({ body: "导出 Word 失败，请重试。", type: "error" });
    }
  }

  async function exportPdf() {
    try {
      await onExportPdf({ title: value.title, content: value.content });
      toast({ body: "已导出 PDF 文件。" });
    } catch {
      toast({ body: "导出 PDF 失败，请重试。", type: "error" });
    }
  }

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

  const saveStatus =
    isLocked && isAiWriting
      ? { label: "AI 正在写入…", variant: "accent" as const }
      : saveMutation.isPending
        ? { label: "正在保存…", variant: "accent" as const }
        : isDirty
          ? { label: "有未保存的更改", variant: "neutral" as const }
          : { label: "已保存", variant: "success" as const };

  const lastUpdated =
    savedAt && savedAt > note.updatedAt ? savedAt : note.updatedAt;

  const viewModeControl = (
    <SegmentedControl
      label="编辑或预览"
      value={isPreview ? "preview" : "edit"}
      onChange={(next) => {
        setIsPreview(next === "preview");
        setIsActionBarVisible(true);
        actionBarScroll.current = { target: null, top: 0 };
      }}
      size="sm"
    >
      <SegmentedControlItem
        value="edit"
        label="编辑"
        icon={<Icon icon={Pencil} size="sm" color="inherit" />}
      />
      <SegmentedControlItem
        value="preview"
        label="预览"
        icon={<Icon icon={Eye} size="sm" color="inherit" />}
      />
    </SegmentedControl>
  );

  const saveButton = (
    <Button
      label="保存"
      icon={<Icon icon={Save} color="inherit" />}
      variant="primary"
      size="sm"
      isLoading={saveMutation.isPending}
      isDisabled={!isDirty || !canEdit || isLocked}
      onClick={() => void save()}
    />
  );

  const moreActions = (
    <DropdownMenu
      button={{
        label: "更多笔记操作",
        tooltip: "更多",
        size: "sm",
        variant: "ghost",
        isIconOnly: true,
        isDisabled: isLocked,
        icon: <Icon icon="moreHorizontal" />,
      }}
      menuMaxHeight={800}
      items={[
        {
          label: "复制 Markdown",
          icon: Copy,
          onClick: () => void copyMarkdown(),
        },
        {
          label: "导出",
          icon: Download,
          items: [
            {
              label: "Markdown",
              icon: Download,
              onClick: exportMarkdown,
            },
            {
              label: "Word",
              icon: FileType,
              onClick: () => void exportWord(),
            },
            {
              label: "PDF",
              icon: FileDown,
              onClick: () => void exportPdf(),
            },
          ],
        },
        ...(isOwner
          ? [
              {
                label: note.isPinned ? "取消置顶" : "置顶",
                icon: note.isPinned ? PinOff : Pin,
                onClick: () => void togglePin(),
              },
              {
                label: "标记标签",
                icon: Tags,
                items:
                  tags.length > 0
                    ? [
                        ...tags.map((tag) => ({
                          id: tag.id,
                          label: tag.name,
                          icon: value.tagIds.includes(tag.id) ? (
                            <Icon icon="check" color="accent" size="sm" />
                          ) : (
                            <Icon icon={TagIcon} color="secondary" size="sm" />
                          ),
                          onClick: () => void toggleTag(tag),
                        })),
                        { type: "divider" as const },
                        {
                          label: "新建标签",
                          icon: Plus,
                          onClick: onCreateTag,
                        },
                      ]
                    : [
                        {
                          label: "还没有标签",
                          icon: TagIcon,
                          isDisabled: true,
                        },
                        {
                          label: "新建标签",
                          icon: Plus,
                          onClick: onCreateTag,
                        },
                      ],
              },
            ]
          : []),
        {
          label: "分享",
          icon: Share2,
          onClick: () => setIsShareOpen(true),
        },
        ...(isOwner
          ? [
              { type: "divider" as const },
              {
                label: "删除笔记",
                icon: Trash2,
                variant: "destructive" as const,
                onClick: () => setIsDeleteOpen(true),
              },
            ]
          : []),
      ]}
    />
  );

  return (
    <VStack height="100%" minHeight={0} gap={0}>
      <LayoutHeader
        padding={isNarrow ? 3 : 4}
        hasDivider
      >
        <VStack gap={2}>
          <HStack hAlign="between" vAlign="center" gap={2}>
            <HStack gap={1} vAlign="center" className="min-w-0 flex-1">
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
              {!onBack && onShowList && (
                <IconButton
                  label="展开笔记列表"
                  icon={<Icon icon={PanelLeftOpen} color="inherit" />}
                  variant="ghost"
                  size="sm"
                  tooltip="展开笔记列表"
                  onClick={onShowList}
                />
              )}
              <TextInput
                label="笔记标题"
                isLabelHidden
                value={value.title}
                onChange={(next) => updateDraft({ title: next.slice(0, 500) })}
                placeholder="无标题笔记"
                size="lg"
                containerClassName="min-w-0 flex-1"
                controlClassName="note-title-input-control"
                isDisabled={!canEdit || isLocked}
              />
              {!isOwner && (
                <Text type="supporting" size="sm" className="shrink-0">
                  {accessRole === "editor" ? "共享 · 可编辑" : "共享 · 只读"}
                </Text>
              )}
            </HStack>

            <HStack gap={2} vAlign="center" className="shrink-0">
              {canExpand && (
                <IconButton
                  label={isExpanded ? "恢复编辑器布局" : "放大编辑器"}
                  tooltip={isExpanded ? "恢复三栏布局" : "放大编辑器"}
                  icon={
                    <Icon
                      icon={isExpanded ? Minimize2 : Maximize2}
                      color="inherit"
                    />
                  }
                  variant="ghost"
                  size="sm"
                  onClick={onToggleExpand}
                />
              )}
              {!isNarrow ? (
                <>
                  {viewModeControl}
                  {saveButton}
                </>
              ) : null}
              {moreActions}
            </HStack>
          </HStack>

          <HStack gap={3} vAlign="center" wrap="wrap">
            <NoteTimestamp
              value={lastUpdated}
              format="relative"
              absoluteDateTime
              type="supporting"
              size="sm"
            />
            <Text type="supporting" size="sm">
              {value.content.trim().length.toLocaleString("zh-CN")} 字
            </Text>
            <HStack gap={1} vAlign="center">
              <StatusDot variant={saveStatus.variant} label={saveStatus.label} />
              <Text type="supporting" size="sm">
                {saveStatus.label}
              </Text>
            </HStack>
          </HStack>
        </VStack>
      </LayoutHeader>

      <VStack className="min-h-0 flex-1" height="100%" gap={0}>
        {isPreview || !canEdit ? null : (
          <VStack paddingInline={isNarrow ? 4 : 6}>
            <VStack className="mx-auto" width="100%" maxWidth={1024}>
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
                      isDisabled={isLocked}
                      onClick={() => runHistoryCommand("undo")}
                    />
                    <IconButton
                      label="重做"
                      tooltip="重做 (Ctrl+Shift+Z)"
                      icon={<Icon icon={Redo2} color="inherit" />}
                      variant="ghost"
                      size="sm"
                      isDisabled={isLocked}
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
                        isDisabled={isLocked}
                        onClick={() => insertSnippet(snippet)}
                      />
                    ))}
                  </HStack>
                }
              />
            </VStack>
          </VStack>
        )}

        {isPreview ? null : (
          <CodeMirror
            aria-label="笔记 Markdown 内容"
            className="note-editor min-h-0 flex-1"
            height="100%"
            value={value.content}
            extensions={markdownExtensions}
            editable={canEdit && !isLocked}
            basicSetup={editorSetup}
            placeholder="写点什么..."
            onCreateEditor={(view) => {
              editorViewRef.current = view;
            }}
            onChange={(next) => updateDraft({ content: next })}
          />
        )}

        {isPreview ? (
          <ScrollableArea
            axis="block"
            label="笔记预览"
            className={isNarrow ? "note-preview-scroll-mobile" : undefined}
            height="100%"
            paddingBlock={6}
            paddingInline={isNarrow ? 4 : 6}
          >
            {previewContent.trim() ? (
              <VStack width="100%" maxWidth={1024} className="mx-auto">
                <Markdown
                  density="default"
                  contentWidth={1024}
                  contentAlign="center"
                  plugins={noteMarkdownPlugins}
                  components={noteMarkdownComponents}
                >
                  {previewContent}
                </Markdown>
              </VStack>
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

      {isNarrow ? (
        <VStack
          className={`note-mobile-action-bar${isActionBarVisible ? "" : " is-hidden"}`}
          gap={0}
        >
          <Card padding={2} elevation="med">
            <HStack gap={2} vAlign="center" hAlign="between">
              {viewModeControl}
              {saveButton}
            </HStack>
          </Card>
        </VStack>
      ) : null}

      <AlertDialog
        isOpen={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="将这篇笔记移入回收站？"
        description={`“${value.title.trim() || "无标题"}”会暂时保留在回收站，你可以之后恢复或永久删除。`}
        actionLabel="移入回收站"
        cancelLabel="取消"
        isActionLoading={deleteMutation.isPending}
        onAction={() => void removeNote()}
      />

      <ShareDialog
        noteId={id}
        isOpen={isShareOpen}
        onOpenChange={setIsShareOpen}
        canManage={isOwner}
      />
    </VStack>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { yCollab } from "y-codemirror.next";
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
import {
  forgetNoteDocument,
  openNoteDocument,
  releaseNoteDocument,
  type DocumentSyncStatus,
  type NoteDocumentSession,
} from "@/lib/note-document";
import { deleteNote, saveNote } from "@/lib/note-store";
import { normalizeMathDelimiters } from "@/lib/normalize-math";
import { registerSaveFlush } from "@/lib/save-bus";
import { useUi } from "@/lib/ui-store";
import {
  noteMarkdownComponents,
  noteMarkdownPlugins,
} from "./note-markdown";
import { ShareDialog } from "./share-dialog";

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
  history: false,
  historyKeymap: false,
  highlightActiveLine: false,
  highlightActiveLineGutter: false,
  bracketMatching: true,
  syntaxHighlighting: false,
} as const;

type SaveState =
  | "pending"
  | "saving"
  | "saved"
  | "error"
  | "offline"
  | "loading";

interface NoteDraft {
  title: string;
  tagIds: string[];
}

const EMPTY_DRAFT: NoteDraft = { title: "", tagIds: [] };

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "无法保存笔记，请重试。";
}

function sameDraft(a: NoteDraft, b: NoteDraft) {
  return (
    a.title === b.title &&
    a.tagIds.length === b.tagIds.length &&
    a.tagIds.every((id, index) => id === b.tagIds[index])
  );
}

interface NoteEditorProps {
  id: string;
  accountId: string;
  onBack?: () => void;
  onCreateTag: () => void;
}

export function NoteEditor({
  id,
  accountId,
  onBack,
  onCreateTag,
}: NoteEditorProps) {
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
  const discardOnUnmount = useRef(false);

  const [session, setSession] = useState<NoteDocumentSession | null>(null);
  const sessionRef = useRef<NoteDocumentSession | null>(null);
  const [editorInitialText, setEditorInitialText] = useState("");
  const [documentText, setDocumentText] = useState("");
  const [documentStatus, setDocumentStatus] =
    useState<DocumentSyncStatus>("loading");
  const [documentError, setDocumentError] = useState<string | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const initialContentRef = useRef<string | null>(null);
  const noteId = note?.id ?? null;

  useEffect(() => {
    if (note && initialContentRef.current === null) {
      initialContentRef.current = note.content;
    }
  }, [note]);

  const stored = useMemo<NoteDraft>(
    () =>
      note
        ? {
            title: note.title,
            tagIds: note.tagIds,
          }
        : EMPTY_DRAFT,
    [note],
  );
  const storedRef = useRef<NoteDraft>(stored);
  useEffect(() => {
    storedRef.current = stored;
  }, [stored]);
  const value = draft ?? stored;
  const accessRole =
    note?.accessRole ??
    (note?.ownerId && note.ownerId !== accountId ? "viewer" : "owner");
  const isOwner = accessRole === "owner";
  const canEditMeta = accessRole !== "viewer";
  const canEditBody = accessRole !== "viewer";
  const visibleContent = session ? documentText : (note?.content ?? "");
  const previewContent = useMemo(
    () => normalizeMathDelimiters(visibleContent),
    [visibleContent],
  );
  const editorExtensions = useMemo(() => {
    if (!session) return markdownExtensions;
    return [
      ...markdownExtensions,
      yCollab(session.text, session.awareness, {
        undoManager: session.undoManager,
      }),
    ];
  }, [session]);

  const syncHistoryDepth = useCallback(() => {
    const undoManager = sessionRef.current?.undoManager;
    if (!undoManager) return;
    setHistoryDepth({
      undo: undoManager.undoStack.length,
      redo: undoManager.redoStack.length,
    });
  }, []);

  const handleEditorCreate = useCallback(
    (view: EditorView) => {
      editorViewRef.current = view;
      syncHistoryDepth();
    },
    [syncHistoryDepth],
  );

  const handleEditorChange = useCallback(() => {
    syncHistoryDepth();
  }, [syncHistoryDepth]);

  // The Yjs document is opened once per editor mount. It is loaded from
  // IndexedDB first and then reconciled with the HTTP snapshot.
  useEffect(() => {
    if (!noteId || initialContentRef.current === null) return;
    let cancelled = false;
    let openedSession: NoteDocumentSession | null = null;

    void openNoteDocument(id, initialContentRef.current).then((result) => {
      if (cancelled) {
        if (result.status === "ready") releaseNoteDocument(result.session);
        return;
      }
      if (result.status === "needs-network") {
        setDocumentStatus("offline");
        setDocumentError("首次打开这篇笔记需要联网建立文档，之后即可离线编辑。");
        return;
      }
      if (result.status === "denied") {
        setDocumentStatus("error");
        setDocumentError(result.message);
        return;
      }
      openedSession = result.session;
      sessionRef.current = result.session;
      setSession(result.session);
      setEditorInitialText(result.session.text.toString());
      setDocumentText(result.session.text.toString());
      setDocumentStatus(result.session.status$.value);
      setDocumentError(null);
    }).catch((error: unknown) => {
      if (cancelled) return;
      setDocumentStatus("error");
      setDocumentError(errorMessage(error));
    });

    return () => {
      cancelled = true;
      sessionRef.current = null;
      if (openedSession) releaseNoteDocument(openedSession);
    };
  }, [id, noteId]);

  useEffect(() => {
    if (!session) return;
    const textSubscription = session.text$.subscribe(setDocumentText);
    const statusSubscription = session.status$.subscribe(setDocumentStatus);
    return () => {
      textSubscription.unsubscribe();
      statusSubscription.unsubscribe();
    };
  }, [session]);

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
        await saveNote({
          id,
          title: snapshot.title,
          tagIds: snapshot.tagIds,
        });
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
    if (noteId && sameDraft(snapshot, storedRef.current)) return;

    const timeoutId = window.setTimeout(() => {
      const latestDraft = draftRef.current;
      if (!latestDraft) return;
      void persist(latestDraft);
    }, SAVE_DEBOUNCE_MS);

    return () => window.clearTimeout(timeoutId);
  }, [draft, noteId, persist]);

  // The top-nav Save button asks the editor to commit a draft that is still in
  // the debounce window before syncing.
  useEffect(
    () =>
      registerSaveFlush(async () => {
        const snapshot = draftRef.current;
        if (snapshot) await persist(snapshot);
        await sessionRef.current?.flush();
      }),
    [persist],
  );

  // A note closed inside the debounce window still saves its metadata. A note
  // removed from the list (or another device) is skipped so the editor cannot
  // resurrect it. Body content lives in the Yjs session and is persisted there.
  useEffect(
    () => () => {
      if (discardOnUnmount.current) return;
      const latestDraft = draftRef.current;
      if (!latestDraft) return;
      void localDb.notes
        .get(id)
        .then((existing) => {
          if (!existing || existing.deletedAt) return;
          return saveNote({
            id,
            title: latestDraft.title,
            tagIds: latestDraft.tagIds,
          });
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
    if (!canEditMeta) return;
    const current = draftRef.current ?? stored;
    updateDraft({
      tagIds: current.tagIds.includes(tag.id)
        ? current.tagIds.filter((tagId) => tagId !== tag.id)
        : [...current.tagIds, tag.id],
    });
  }

  async function removeNote() {
    setIsDeleting(true);
    try {
      discardOnUnmount.current = true;
      const currentSession = sessionRef.current;
      sessionRef.current = null;
      setSession(null);
      if (currentSession) forgetNoteDocument(currentSession);
      await deleteNote(id);
      setIsDeleteOpen(false);
      select(null);
      setError(null);
      toast({ body: "笔记已移入回收站。" });
    } catch (error) {
      discardOnUnmount.current = false;
      setError(errorMessage(error));
      toast({ body: "删除笔记失败，请重试。", type: "error" });
    } finally {
      setIsDeleting(false);
    }
  }

  async function copyMarkdown() {
    try {
      await navigator.clipboard.writeText(visibleContent);
      toast({ body: "已复制笔记的 Markdown 内容。" });
    } catch {
      toast({ body: "复制失败，请检查浏览器权限。", type: "error" });
    }
  }

  function exportMarkdown() {
    try {
      exportNoteAsMarkdown({ title: value.title, content: visibleContent });
      toast({ body: "已导出 Markdown 文件。" });
    } catch {
      toast({ body: "导出失败，请重试。", type: "error" });
    }
  }

  function retrySave() {
    if (draftRef.current) {
      setSaveState("pending");
      setDraft({ ...draftRef.current });
    }
    void sessionRef.current?.flush();
  }

  function runHistoryCommand(command: "undo" | "redo") {
    const undoManager = sessionRef.current?.undoManager;
    if (!undoManager) return;
    if (command === "undo") undoManager.undo();
    else undoManager.redo();
    syncHistoryDepth();
    editorViewRef.current?.focus();
  }

  function insertSnippet(snippet: MarkdownSnippet) {
    const view = editorViewRef.current;
    if (view) applyMarkdownSnippet(view, snippet);
  }

  const effectiveSaveState: SaveState =
    documentStatus === "loading"
      ? "loading"
      : documentError
        ? "error"
        : documentStatus === "error" || saveState === "error"
          ? "error"
          : documentStatus === "saving" || saveState === "saving"
            ? "saving"
            : documentStatus === "dirty" || saveState === "pending"
              ? "pending"
              : documentStatus === "offline"
                ? "offline"
                : "saved";

  const saveMeta =
    effectiveSaveState === "loading"
      ? { label: "正在载入文档…", variant: "accent" as const }
      : effectiveSaveState === "pending"
        ? { label: "有未保存的更改", variant: "neutral" as const }
        : effectiveSaveState === "saving"
          ? { label: "正在保存…", variant: "accent" as const }
          : effectiveSaveState === "offline"
            ? { label: "离线，稍后同步", variant: "neutral" as const }
            : effectiveSaveState === "error"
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
              {!isOwner && (
                <Text type="supporting" size="sm">
                  {accessRole === "editor" ? "共享 · 可编辑" : "共享 · 只读"}
                </Text>
              )}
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
                  ...(isOwner
                    ? [
                        {
                          label: "标记标签",
                          items:
                            tags.length > 0
                              ? [
                                  ...tags.map((tag) => ({
                                    id: tag.id,
                                    label: tag.name,
                                    icon: value.tagIds.includes(tag.id) ? (
                                      <Icon
                                        icon="check"
                                        color="accent"
                                        size="sm"
                                      />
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
                      ]
                    : []),
                  {
                    label: "共享与权限…",
                    onClick: () => setIsShareOpen(true),
                  },
                  ...(isOwner
                    ? [
                        { type: "divider" as const },
                        {
                          label: "删除笔记",
                          variant: "destructive" as const,
                          onClick: () => setIsDeleteOpen(true),
                        },
                      ]
                    : []),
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
            isDisabled={!canEditMeta}
          />

          <HStack gap={3} vAlign="center" wrap="wrap">
            <Timestamp
              value={lastUpdated}
              format="relative"
              type="supporting"
              size="sm"
            />
            <Text type="supporting" size="sm">
              {visibleContent.trim().length.toLocaleString("zh-CN")} 字
            </Text>
            <HStack gap={1} vAlign="center">
              <StatusDot variant={saveMeta.variant} label={saveMeta.label} />
              <Text type="supporting" size="sm">
                {saveMeta.label}
              </Text>
            </HStack>
            {effectiveSaveState === "error" && (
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
          {isPreview || !canEditBody ? null : (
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
                    onClick={() => runHistoryCommand("undo")}
                  />
                  <IconButton
                    label="重做"
                    tooltip="重做 (Ctrl+Shift+Z)"
                    icon={<Icon icon={Redo2} color="inherit" />}
                    variant="ghost"
                    size="sm"
                    isDisabled={historyDepth.redo === 0}
                    onClick={() => runHistoryCommand("redo")}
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

          {session ? (
            <CodeMirror
              aria-label="笔记 Markdown 内容"
              className={
                isPreview ? "note-editor hidden" : "note-editor min-h-0 flex-1"
              }
              height="100%"
              value={editorInitialText}
              extensions={editorExtensions}
              editable={canEditBody}
              basicSetup={editorSetup}
              placeholder="写点什么… 支持 Markdown、数学公式和 Mermaid"
              onCreateEditor={handleEditorCreate}
              onChange={handleEditorChange}
            />
          ) : (
            <VStack padding={6} gap={2} height="100%">
              <Text type="large">
                {documentError ??
                  (documentStatus === "offline"
                    ? "首次打开需要联网"
                    : "正在载入笔记文档…")}
              </Text>
              <Text type="supporting">
                {documentError
                  ? "已有内容仍保存在本机，不会因为读取失败而丢失。"
                  : "文档会在本机缓存，之后可以离线继续编辑。"}
              </Text>
            </VStack>
          )}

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

      <ShareDialog
        noteId={id}
        isOpen={isShareOpen}
        onOpenChange={setIsShareOpen}
        canManage={isOwner}
      />
    </VStack>
  );
}

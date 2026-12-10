"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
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
import { Timestamp } from "@astryxdesign/core/Timestamp";
import { useToast } from "@astryxdesign/core/Toast";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { VStack } from "@astryxdesign/core/VStack";
import { useNote, useTags } from "@/hooks/use-notes";
import { exportNoteAsMarkdown } from "@/lib/export-note";
import { localDb, type LocalTag } from "@/lib/local-db";
import { deleteNote, saveNote } from "@/lib/note-store";
import { registerSaveFlush } from "@/lib/save-bus";
import { useUi } from "@/lib/ui-store";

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
    fontFamily: "var(--font-family-code)",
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
    }, 700);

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
      toast({ body: "笔记已删除。" });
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
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Text type="label" color="secondary">
            标签
          </Text>
          {tags.map((tag) => (
            <ToggleButton
              key={tag.id}
              label={tag.name}
              size="sm"
              isPressed={value.tagIds.includes(tag.id)}
              onPressedChange={() => toggleTag(tag)}
            />
          ))}
          {tags.length === 0 && (
            <Text type="supporting" size="sm">
              还没有标签
            </Text>
          )}
          <Button
            label="新建标签"
            variant="ghost"
            size="sm"
            onClick={onCreateTag}
          />
        </HStack>

        <VStack className="min-h-0 flex-1" height="100%">
          {isPreview ? (
            <ScrollableArea
              axis="block"
              label="笔记预览"
              height="100%"
              padding={6}
            >
              {value.content.trim() ? (
                <Markdown density="default" contentWidth={720}>
                  {value.content}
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
          ) : (
            <CodeMirror
              aria-label="笔记 Markdown 内容"
              className="note-editor min-h-0 flex-1"
              height="100%"
              value={value.content}
              extensions={markdownExtensions}
              basicSetup={editorSetup}
              placeholder="写点什么… 支持 Markdown"
              onChange={(next) => updateDraft({ content: next })}
            />
          )}
        </VStack>
      </VStack>

      <AlertDialog
        isOpen={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="删除这篇笔记？"
        description={`“${value.title.trim() || "无标题"}”会从本机移除，并同步删除到其他设备。此操作无法撤销。`}
        actionLabel="删除笔记"
        cancelLabel="保留笔记"
        isActionLoading={isDeleting}
        onAction={() => void removeNote()}
      />
    </VStack>
  );
}

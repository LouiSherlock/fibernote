"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import { useToast } from "@/hooks/use-toast";
import {
  useSaveNoteMutation,
} from "@/hooks/use-workspace-mutations";
import type { AiNoteContext, NoteEditorActions } from "@/lib/ai/types";
import { appendNoteContent, extractHeadingTitle } from "@/lib/ai/note-tool-utils";
import { patchNote } from "@/lib/workspace-query";
import type { Note, Tag } from "@/lib/workspace-types";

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

interface UseNoteEditorDraftOptions {
  id: string;
  note: Note | undefined;
  aiNoteRef?: MutableRefObject<AiNoteContext | null>;
  editorActionsRef?: MutableRefObject<NoteEditorActions | null>;
  setError: (message: string | null) => void;
  setUnsavedChanges: (isUnsaved: boolean) => void;
}

export function useNoteEditorDraft({
  id,
  note,
  aiNoteRef,
  editorActionsRef,
  setError,
  setUnsavedChanges,
}: UseNoteEditorDraftOptions) {
  const toast = useToast();
  const saveMutation = useSaveNoteMutation(id);
  const [draft, setDraft] = useState<NoteDraft | null>(null);
  const [saved, setSaved] = useState<NoteDraft | null>(() =>
    note ? draftFrom(note) : null,
  );
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const draftRef = useRef(draft);

  // Keep the draft empty until the user edits so a clean editor reflects
  // updates to the detail query, including changes made in another tab.
  if (note && saved === null) {
    setSaved(draftFrom(note));
  }

  const value = draft ?? (note ? draftFrom(note) : EMPTY_DRAFT);
  const isDirty = draft !== null && saved !== null && !sameDraft(draft, saved);

  useEffect(() => {
    setUnsavedChanges(isDirty);
  }, [isDirty, setUnsavedChanges]);

  // Keep AI context current without sending a parent render on every keystroke.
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

  useEffect(() => () => setUnsavedChanges(false), [setUnsavedChanges]);

  function updateDraft(patch: Partial<NoteDraft>) {
    const currentDraft = draftRef.current;
    if (currentDraft === null && note) setSaved(draftFrom(note));
    const next = { ...(currentDraft ?? value), ...patch };
    draftRef.current = next;
    setDraft(next);
  }

  /** Apply AI content to the draft without changing the current view mode. */
  function applyEditorContent(
    nextContent: string,
    mode: "append" | "replace",
  ) {
    const heading = extractHeadingTitle(nextContent);
    const nextTitle =
      heading && (mode === "replace" || !value.title.trim())
        ? heading.slice(0, 500)
        : value.title;

    // Keep follow-up AI requests in sync before React commits the next render.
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
    if (!content.trim()) return false;
    applyEditorContent(appendNoteContent(value.content, content), "append");
    return true;
  }

  function replaceContent(content: string) {
    if (!content.trim()) return false;
    applyEditorContent(content, "replace");
    return true;
  }

  function applyTagIds(tagIds: string[]) {
    updateDraft({ tagIds });
    setSaved((previous) => (previous ? { ...previous, tagIds } : previous));
  }

  const save = useCallback(async () => {
    if (saveMutation.isPending) return;
    if (!draft || !saved || sameDraft(draft, saved)) return;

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
      // An older response must not replace a newer unsaved draft in the cache.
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
  }, [draft, saved, saveMutation, id, setError, toast]);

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

  async function toggleTag(tag: Tag) {
    const currentTagIds = draftRef.current?.tagIds ?? value.tagIds;
    const isAdding = !currentTagIds.includes(tag.id);
    const nextTagIds = isAdding
      ? [...currentTagIds, tag.id]
      : currentTagIds.filter((tagId) => tagId !== tag.id);

    // Tags persist immediately; title and body remain part of the unsaved draft.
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
    if (!note) return;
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

  return {
    value,
    isDirty,
    isSaving: saveMutation.isPending,
    savedAt,
    updateDraft,
    save,
    toggleTag,
    togglePin,
  };
}

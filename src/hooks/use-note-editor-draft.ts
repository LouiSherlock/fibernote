"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MutableRefObject } from "react";
import { useMutation } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useSaveNoteMutation } from "@/hooks/use-workspace-mutations";
import type { AiNoteContext, NoteEditorActions } from "@/lib/ai/types";
import { appendNoteContent, extractHeadingTitle } from "@/lib/ai/note-tool-utils";
import {
  clearStashedDraft,
  DISCARD_DRAFT_EVENT,
  readStashedDraft,
  stashDraft,
} from "@/lib/draft-session-store";
import { saveNote } from "@/lib/note-store";
import { patchNote } from "@/lib/workspace-query";
import type { Note, NotePatch, Tag } from "@/lib/workspace-types";

interface NoteDraft {
  title: string;
  content: string;
  tagIds: string[];
}

const EMPTY_DRAFT: NoteDraft = { title: "", content: "", tagIds: [] };

function draftFrom(note: Note): NoteDraft {
  return { title: note.title, content: note.content, tagIds: [...note.tagIds] };
}

function sameTagIds(a: string[], b: string[]) {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

function sameDraft(a: NoteDraft, b: NoteDraft) {
  return (
    a.title === b.title &&
    a.content === b.content &&
    sameTagIds(a.tagIds, b.tagIds)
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
  isLocked?: boolean;
  setError: (message: string | null) => void;
  setUnsavedChanges: (isUnsaved: boolean) => void;
}

export function useNoteEditorDraft({
  id,
  note,
  aiNoteRef,
  editorActionsRef,
  isLocked = false,
  setError,
  setUnsavedChanges,
}: UseNoteEditorDraftOptions) {
  const toast = useToast();
  const saveMutation = useSaveNoteMutation(id);
  const saveAsync = saveMutation.mutateAsync;
  const tagMutation = useMutation({
    mutationFn: (patch: NotePatch) => saveNote({ id, ...patch }),
  });
  const pinMutation = useMutation({
    mutationFn: (patch: NotePatch) => saveNote({ id, ...patch }),
  });

  const [draft, setDraft] = useState<NoteDraft | null>(() => {
    const stashed = readStashedDraft(id);
    return stashed ? { ...stashed, tagIds: [...stashed.tagIds] } : null;
  });
  const [saved, setSaved] = useState<NoteDraft | null>(() =>
    note ? draftFrom(note) : null,
  );
  const [savedAt, setSavedAt] = useState<string | null>(null);

  const draftRef = useRef(draft);
  const savedRef = useRef(saved);
  const noteRef = useRef(note);
  const isLockedRef = useRef(isLocked);
  const mountedRef = useRef(true);
  const inFlightSaveRef = useRef(false);
  const queuedSaveRef = useRef(false);
  const saveRef = useRef<() => Promise<void>>(async () => {});

  const value = draft ?? (note ? draftFrom(note) : EMPTY_DRAFT);
  const isDirty = draft !== null && saved !== null && !sameDraft(draft, saved);

  // Mount/unmount bookkeeping and global unsaved flag.
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      setUnsavedChanges(false);
    };
  }, [setUnsavedChanges]);

  useEffect(() => {
    setUnsavedChanges(isDirty);
  }, [isDirty, setUnsavedChanges]);

  useEffect(() => {
    isLockedRef.current = isLocked;
  }, [isLocked]);

  // Sync the AI live context ref.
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

  // Merge external field updates (rename, tag edits from the list, AI tag updates)
  // into the baseline and any local draft so the next save never writes stale
  // title/tags back over them. Unsaved local content is preserved.
  useEffect(() => {
    noteRef.current = note;
    if (!note) return;
    const previousSaved = savedRef.current;
    if (!previousSaved) {
      const nextSaved = draftFrom(note);
      savedRef.current = nextSaved;
      setSaved(nextSaved);
      return;
    }
    const titleChanged = note.title !== previousSaved.title;
    const tagsChanged = !sameTagIds(note.tagIds, previousSaved.tagIds);
    if (!titleChanged && !tagsChanged) return;

    const nextSaved: NoteDraft = {
      ...previousSaved,
      ...(titleChanged ? { title: note.title } : {}),
      ...(tagsChanged ? { tagIds: [...note.tagIds] } : {}),
    };
    savedRef.current = nextSaved;
    setSaved(nextSaved);

    const currentDraft = draftRef.current;
    if (currentDraft) {
      const nextDraft: NoteDraft = {
        ...currentDraft,
        ...(titleChanged ? { title: note.title } : {}),
        ...(tagsChanged ? { tagIds: [...note.tagIds] } : {}),
      };
      draftRef.current = nextDraft;
      setDraft(nextDraft);
      if (!sameDraft(nextDraft, nextSaved)) stashDraft(id, nextDraft);
      else clearStashedDraft(id);
    }
  }, [note, id]);

  // Explicit discard from the leave confirmation dialog.
  useEffect(() => {
    function onDiscard(event: Event) {
      const detail = (event as CustomEvent<{ noteId?: unknown }>).detail;
      if (detail?.noteId !== id) return;
      draftRef.current = null;
      setDraft(null);
      clearStashedDraft(id);
    }
    window.addEventListener(DISCARD_DRAFT_EVENT, onDiscard);
    return () => window.removeEventListener(DISCARD_DRAFT_EVENT, onDiscard);
  }, [id]);

  const updateDraft = useCallback((patch: Partial<NoteDraft>) => {
    const fallback = noteRef.current ? draftFrom(noteRef.current) : EMPTY_DRAFT;
    const next = { ...(draftRef.current ?? fallback), ...patch };
    draftRef.current = next;
    setDraft(next);

    const baseline = savedRef.current;
    if (baseline && !sameDraft(next, baseline)) stashDraft(id, next);
    else clearStashedDraft(id);

    if (aiNoteRef) {
      aiNoteRef.current = {
        id,
        title: next.title,
        content: next.content,
        folderId: noteRef.current?.folderId,
      };
    }
  }, [id, aiNoteRef]);

  /** Apply AI content to the draft without changing the current view mode. */
  function applyEditorContent(
    nextContent: string,
    mode: "append" | "replace",
  ) {
    const current = draftRef.current ??
      (noteRef.current ? draftFrom(noteRef.current) : EMPTY_DRAFT);
    const heading = extractHeadingTitle(nextContent);
    const nextTitle =
      heading && (mode === "replace" || !current.title.trim())
        ? heading.slice(0, 500)
        : current.title;

    updateDraft({
      content: nextContent,
      ...(nextTitle !== current.title ? { title: nextTitle } : {}),
    });
  }

  function appendContent(content: string) {
    if (!content.trim()) return false;
    const current = draftRef.current ??
      (noteRef.current ? draftFrom(noteRef.current) : EMPTY_DRAFT);
    applyEditorContent(appendNoteContent(current.content, content), "append");
    return true;
  }

  function replaceContent(content: string) {
    if (!content.trim()) return false;
    applyEditorContent(content, "replace");
    return true;
  }

  function applyTagIds(tagIds: string[]) {
    updateDraft({ tagIds });
    const nextSaved = savedRef.current
      ? { ...savedRef.current, tagIds: [...tagIds] }
      : null;
    savedRef.current = nextSaved;
    setSaved(nextSaved);
  }

  const save = useCallback(async () => {
    if (isLockedRef.current) return;
    // Queue a follow-up save instead of silently dropping Ctrl+S while saving.
    if (inFlightSaveRef.current) {
      queuedSaveRef.current = true;
      return;
    }
    const snapshot = draftRef.current;
    const baseline = savedRef.current;
    if (!snapshot || !baseline || sameDraft(snapshot, baseline)) return;

    inFlightSaveRef.current = true;
    try {
      const savedNote = await saveAsync({
        id,
        patch: {
          title: snapshot.title,
          content: snapshot.content,
          tagIds: snapshot.tagIds,
        },
      });
      const nextSaved: NoteDraft = {
        title: savedNote.title,
        content: savedNote.content,
        tagIds: savedNote.tagIds,
      };
      savedRef.current = nextSaved;
      setSaved(nextSaved);
      patchNote(savedNote);

      const currentDraft = draftRef.current;
      if (!currentDraft || sameDraft(currentDraft, snapshot)) {
        draftRef.current = null;
        setDraft(null);
        clearStashedDraft(id);
      } else {
        stashDraft(id, currentDraft);
      }

      if (mountedRef.current) {
        setSavedAt(new Date().toISOString());
        setError(null);
        toast({ body: "笔记已保存。" });
      }
    } catch (error) {
      if (mountedRef.current) {
        setError(errorMessage(error));
        toast({ body: "保存失败，请重试。", type: "error" });
      }
    } finally {
      inFlightSaveRef.current = false;
      if (queuedSaveRef.current) {
        queuedSaveRef.current = false;
        void saveRef.current();
      }
    }
  }, [id, saveAsync, setError, toast]);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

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
    if (isLockedRef.current) return;
    const currentTagIds = draftRef.current?.tagIds ?? value.tagIds;
    const isAdding = !currentTagIds.includes(tag.id);
    const nextTagIds = isAdding
      ? [...currentTagIds, tag.id]
      : currentTagIds.filter((tagId) => tagId !== tag.id);

    // Tags persist immediately; title and body remain part of the unsaved draft.
    updateDraft({ tagIds: nextTagIds });
    try {
      const savedNote = await tagMutation.mutateAsync({ tagIds: nextTagIds });
      const nextSaved = savedRef.current
        ? { ...savedRef.current, tagIds: [...savedNote.tagIds] }
        : { ...draftFrom(savedNote), tagIds: [...savedNote.tagIds] };
      savedRef.current = nextSaved;
      setSaved(nextSaved);
      patchNote(savedNote);
      setError(null);
      toast({
        body: isAdding
          ? `已添加标签“${tag.name}”。`
          : `已移除标签“${tag.name}”。`,
      });
    } catch (error) {
      // Roll back the optimistic tag change so a later body save cannot persist
      // a tag update that failed on the server.
      const rollbackTags = savedRef.current?.tagIds ?? [];
      const current = draftRef.current;
      if (current) {
        const reverted = { ...current, tagIds: [...rollbackTags] };
        draftRef.current = reverted;
        setDraft(reverted);
        if (savedRef.current && !sameDraft(reverted, savedRef.current)) {
          stashDraft(id, reverted);
        } else {
          clearStashedDraft(id);
        }
      }
      setError(errorMessage(error));
      toast({ body: "更新标签失败，请重试。", type: "error" });
    }
  }

  async function togglePin() {
    if (isLockedRef.current || !noteRef.current) return;
    const nextPinned = !noteRef.current.isPinned;
    try {
      const savedNote = await pinMutation.mutateAsync({ isPinned: nextPinned });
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

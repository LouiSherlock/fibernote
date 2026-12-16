"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { animate } from "motion/react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { ResizeHandle, useResizable } from "@astryxdesign/core/Resizable";
import { useToast } from "@/hooks/use-toast";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { useImperativeAlertDialog } from "@astryxdesign/core/AlertDialog";
import { useFolders, useNotesQuery, useNoteDetail, useNoteStats, useTags } from "@/hooks/use-notes";
import { useDelayedLoading } from "@/hooks/use-delayed-loading";
import type { AiNoteContext, NoteEditorActions } from "@/lib/ai/types";
import type { NoteToolPort } from "@/lib/ai/note-tool-runtime";
import {
  deriveNoteTitle,
  resolveCreateFolder,
} from "@/lib/ai/note-tool-utils";
import { apiRequest } from "@/lib/api-client";
import {
  useCreateNoteMutation,
  useDeleteFolderMutation,
  useDeleteNoteMutation,
  useDeleteNotesMutation,
  useDeleteTagMutation,
  useEmptyTrashMutation,
  useMoveNoteMutation,
  useMoveNotesMutation,
  usePurgeNoteMutation,
  useRestoreNoteMutation,
} from "@/hooks/use-workspace-mutations";
import {
  exportNoteAsDocx,
  exportNoteAsMarkdown,
} from "@/lib/export-note";
import {
  createFolder as createWorkspaceFolder,
  deleteFolder as deleteWorkspaceFolder,
  moveNoteToFolder,
  renameFolder as renameWorkspaceFolder,
} from "@/lib/folder-store";
import { logout } from "@/lib/logout";
import {
  deleteNote as deleteNoteRequest,
  parseImportFile,
  restoreTrash as restoreTrashRequest,
  restoreTrashNotes as restoreTrashNotesRequest,
  saveNote,
} from "@/lib/note-store";
import {
  createTag as createWorkspaceTag,
  deleteTag as deleteWorkspaceTag,
  saveTag as saveWorkspaceTag,
} from "@/lib/tag-store";
import { useUi } from "@/lib/ui-store";
import {
  fetchNote,
  invalidateWorkspace,
  patchNote,
  prefetchNote,
} from "@/lib/workspace-query";
import {
  ALL_NOTES_FOLDER_ID,
  type Folder,
  type Note as FullNote,
  type NoteListItem as Note,
  type Tag,
} from "@/lib/workspace-types";
import { AppSideNav } from "./app-side-nav";
import { AppTopNav } from "./app-top-nav";
import { AiAssistantPanel } from "./ai-assistant-panel";
import { BatchMoveDialog } from "./batch-move-dialog";
import { FolderDialog } from "./folder-dialog";
import { MarkdownImportDialog } from "./markdown-import-dialog";
import { NoteEditor } from "./note-editor";
import {
  NotePdfExporter,
  type NotePdfExporterHandle,
} from "./note-pdf-exporter";
import { NoteRenameDialog } from "./note-rename-dialog";
import { NotesListPanel } from "./notes-list-panel";
import { ShareDialog } from "./share-dialog";
import { TagDialog } from "./tag-dialog";
import { TrashBinSheet } from "./trash-bin-sheet";

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : "操作失败，请重试。";
}

interface TagDialogState {
  isOpen: boolean;
  tag: Tag | null;
}

interface FolderDialogState {
  isOpen: boolean;
  folder: Folder | null;
}

interface BatchSelectionState {
  scope: string;
  ids: Set<string>;
  isMoveOpen: boolean;
  isDeleteOpen: boolean;
}

const EMPTY_BATCH_IDS: ReadonlySet<string> = new Set();

function folderPath(folderId: string, noteId?: string | null) {
  return noteId
    ? `/file/${folderId}/note/${noteId}`
    : `/file/${folderId}`;
}

function allNotesPath(noteId?: string | null) {
  return noteId ? `/notes/note/${noteId}` : "/notes";
}

function tagPath(tagId: string, noteId?: string | null) {
  return noteId ? `/tag/${tagId}/note/${noteId}` : `/tag/${tagId}`;
}

interface NotesWorkspaceProps {
  accountId: string;
  accountName: string;
  accountEmail: string;
}

export function NotesWorkspace({
  accountId,
  accountName,
  accountEmail,
}: NotesWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const notePdfExporterRef = useRef<NotePdfExporterHandle>(null);
  const aiNoteRef = useRef<AiNoteContext | null>(null);
  const aiEditorActionsRef = useRef<NoteEditorActions | null>(null);
  const aiCreatedTagsRef = useRef<Map<string, Tag>>(new Map());
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [isAiPanelMounted, setIsAiPanelMounted] = useState(false);
  const [aiPanelSession, setAiPanelSession] = useState(0);
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [isAiWriting, setIsAiWriting] = useState(false);
  const [isSideNavCollapsed, setIsSideNavCollapsed] = useState(false);
  const leaveEditorAlert = useImperativeAlertDialog();
  const isNarrow = useMediaQuery("(max-width: 767px)");
  const isCompact = useMediaQuery("(max-width: 1023px)");
  const listPanel = useResizable({
    defaultSize: 272,
    minSize: 220,
    maxSize: 400,
    collapsible: true,
    autoSaveId: "fibernote-notelist-width",
  });
  const [isAiPanelResizing, setIsAiPanelResizing] = useState(false);
  const aiPanelResizeTimer = useRef<number | null>(null);
  const handleAiPanelSizeChange = useCallback(() => {
    setIsAiPanelResizing(true);
    if (aiPanelResizeTimer.current !== null) {
      window.clearTimeout(aiPanelResizeTimer.current);
    }
    aiPanelResizeTimer.current = window.setTimeout(() => {
      aiPanelResizeTimer.current = null;
      setIsAiPanelResizing(false);
    }, 140);
  }, []);
  useEffect(() => {
    return () => {
      if (aiPanelResizeTimer.current !== null) {
        window.clearTimeout(aiPanelResizeTimer.current);
      }
    };
  }, []);
  const aiPanel = useResizable({
    defaultSize: 520,
    minSize: 360,
    maxSize: 760,
    collapsible: false,
    autoSaveId: "fibernote-ai-panel-width",
    onSizeChange: handleAiPanelSizeChange,
  });
  const createNoteMutation = useCreateNoteMutation();
  const isCreateNoteLoading = useDelayedLoading(createNoteMutation.isPending);
  const restoreNoteMutation = useRestoreNoteMutation();
  const moveNoteMutation = useMoveNoteMutation();
  const moveNotesMutation = useMoveNotesMutation();
  const deleteTagMutation = useDeleteTagMutation();
  const deleteNoteMutation = useDeleteNoteMutation();
  const deleteNotesMutation = useDeleteNotesMutation();
  const deleteFolderMutation = useDeleteFolderMutation();
  const purgeNoteMutation = usePurgeNoteMutation();
  const emptyTrashMutation = useEmptyTrashMutation();

  // The layout owns the workspace fetch, so route state can be derived from
  // the URL immediately instead of waiting for a client-side request.
  const segments = pathname.split("/").filter(Boolean);
  const routeIsAllNotes = segments[0] === "notes";
  const routeFolderId = segments[0] === "file" ? (segments[1] ?? null) : null;
  const routeTagId = segments[0] === "tag" ? (segments[1] ?? null) : null;
  const routeNoteId = segments.includes("note")
    ? (segments[segments.indexOf("note") + 1] ?? null)
    : null;
  const routeIsTrash = segments[0] === "trash";

  const [search, setSearch] = useState("");
  const [tagDialog, setTagDialog] = useState<TagDialogState>({
    isOpen: false,
    tag: null,
  });
  const [folderDialog, setFolderDialog] = useState<FolderDialogState>({
    isOpen: false,
    folder: null,
  });
  const [isTrashSheetOpen, setIsTrashSheetOpen] = useState(false);
  const [isImportDialogOpen, setIsImportDialogOpen] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [newNoteId, setNewNoteId] = useState<string | null>(null);
  const [folderToDelete, setFolderToDelete] = useState<Folder | null>(null);
  const [tagToDelete, setTagToDelete] = useState<Tag | null>(null);
  const [noteToDelete, setNoteToDelete] = useState<Note | null>(null);
  const [batchState, setBatchState] = useState<BatchSelectionState | null>(
    null,
  );
  const [noteToRename, setNoteToRename] = useState<Note | null>(null);
  const [noteToShare, setNoteToShare] = useState<Note | null>(null);
  const [noteToPurge, setNoteToPurge] = useState<Note | null>(null);
  const [isEmptyTrashOpen, setIsEmptyTrashOpen] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isEditorExpanded, setIsEditorExpanded] = useState(false);
  const [isEditorFramePositioned, setIsEditorFramePositioned] = useState(false);
  const pendingSelection = useRef<string | null>(null);
  const createNoteLock = useRef(false);
  const importNotesLock = useRef(false);
  const editorHostRef = useRef<HTMLDivElement | null>(null);
  const editorFrameRef = useRef<HTMLDivElement | null>(null);
  const editorAnimationRef = useRef<ReturnType<typeof animate> | null>(null);
  const handleNewNoteInitialized = useCallback((id: string) => {
    setNewNoteId((current) => (current === id ? null : current));
  }, []);

  const selectedId = useUi((state) => state.selectedId);
  const selectedFolderId = useUi((state) => state.selectedFolderId);
  const selectedTagId = useUi((state) => state.selectedTagId);
  const selectedNote = useNoteDetail(selectedId);
  const isTrashView = useUi((state) => state.isTrashView);
  const errorMessage = useUi((state) => state.errorMessage);
  const select = useUi((state) => state.select);
  const selectFolder = useUi((state) => state.selectFolder);
  const filterByTag = useUi((state) => state.filterByTag);
  const setError = useUi((state) => state.setError);
  const isEditorFrameExpanded = isEditorExpanded && selectedId !== null;
  const isEditorFrameActive = isEditorFramePositioned && selectedId !== null;

  useEffect(() => {
    return () => {
      editorAnimationRef.current?.stop();
    };
  }, []);

  function confirmLeaveEditor(
    action: () => void,
    description = "当前笔记有未保存的修改，离开后将丢失。确定离开吗？",
  ) {
    if (!useUi.getState().hasUnsavedChanges) {
      action();
      return;
    }

    leaveEditorAlert.show({
      title: "存在未保存的修改",
      description,
      actionLabel: "放弃修改",
      actionVariant: "destructive",
      cancelLabel: "继续编辑",
      onAction: () => {
        leaveEditorAlert.hide();
        action();
      },
    });
  }

  const folders = useFolders();
  const tags = useTags();
  const defaultFolder = folders.find((folder) => folder.isDefault);
  const activeFolderId =
    selectedFolderId === ALL_NOTES_FOLDER_ID
      ? null
      : folders.some((folder) => folder.id === selectedFolderId)
        ? selectedFolderId
        : (defaultFolder?.id ?? null);
  const activeTagId = tags.some((tag) => tag.id === selectedTagId)
    && !isTrashView
    ? selectedTagId
    : null;
  const isAllNotesView =
    !isTrashView &&
    !activeTagId &&
    selectedFolderId === ALL_NOTES_FOLDER_ID;
  const { notes, isLoading, isSearching } = useNotesQuery(
    search,
    activeTagId ? null : activeFolderId,
    activeTagId,
    isTrashView,
    true,
    !isTrashView,
  );
  const {
    notes: trashedNotes,
    isLoading: isTrashLoading,
  } = useNotesQuery("", null, null, true, isTrashSheetOpen);
  const stats = useNoteStats();

  const selectedTagName =
    tags.find((tag) => tag.id === activeTagId)?.name ?? null;
  const activeScopeTitle =
    selectedTagName ??
    (isAllNotesView
      ? "全部笔记"
      : folders.find((folder) => folder.id === activeFolderId)?.name) ??
    "笔记";
  const batchScope = `${activeFolderId ?? ""}|${activeTagId ?? ""}|${isTrashView ? "trash" : "notes"}|${search}`;
  const activeBatchState =
    batchState && batchState.scope === batchScope ? batchState : null;
  const isBatchSelecting = activeBatchState !== null;
  const batchSelectedIds = activeBatchState?.ids ?? EMPTY_BATCH_IDS;
  const isBatchMoveOpen = activeBatchState?.isMoveOpen ?? false;
  const isBatchDeleteOpen = activeBatchState?.isDeleteOpen ?? false;
  const batchSelectedNotes = notes.filter(
    (note) =>
      batchSelectedIds.has(note.id) &&
      (!note.accessRole || note.accessRole === "owner"),
  );
  const batchSelectedFolderIds = new Set(
    batchSelectedNotes.map((note) => note.folderId),
  );
  const batchMoveFolders =
    batchSelectedFolderIds.size === 1
      ? folders.filter((folder) => !batchSelectedFolderIds.has(folder.id))
      : folders;

  // API calls dispatch this instead of hard-reloading the page.
  useEffect(() => {
    const onUnauthorized = () => router.replace("/login");
    window.addEventListener("cloud-notes:unauthorized", onUnauthorized);
    return () =>
      window.removeEventListener("cloud-notes:unauthorized", onUnauthorized);
  }, [router]);

  // The URL is the source of truth when the page is opened or refreshed.
  useEffect(() => {
    const ui = useUi.getState();
    if (routeIsTrash) {
      ui.showTrash();
      ui.select(null);
      return;
    }
    if (routeTagId) {
      ui.filterByTag(routeTagId);
      ui.select(routeNoteId);
      return;
    }
    if (routeIsAllNotes) {
      ui.selectFolder(ALL_NOTES_FOLDER_ID);
      ui.select(routeNoteId);
      return;
    }
    ui.selectFolder(routeFolderId);
    ui.select(routeNoteId);
  }, [routeFolderId, routeIsAllNotes, routeNoteId, routeTagId, routeIsTrash]);

  useEffect(() => {
    // A valid URL selection is authoritative. On initial mount this effect can
    // run in the same commit as the URL -> UI effect, before Zustand has
    // reflected that selection; do not overwrite it with the default folder.
    if (
      routeIsTrash ||
      isTrashView ||
      routeTagId ||
      selectedTagId ||
      routeIsAllNotes ||
      (routeFolderId && folders.some((folder) => folder.id === routeFolderId)) ||
      !defaultFolder
    ) {
      return;
    }
    if (
      selectedFolderId !== ALL_NOTES_FOLDER_ID &&
      !folders.some((folder) => folder.id === selectedFolderId)
    ) {
      selectFolder(defaultFolder.id);
    }
  }, [
    defaultFolder,
    folders,
    isTrashView,
    routeFolderId,
    routeIsAllNotes,
    routeIsTrash,
    routeTagId,
    selectFolder,
    selectedFolderId,
    selectedTagId,
  ]);

  // Desktop keeps a note open automatically; phones stay on the list until the
  // reader chooses one.
  useEffect(() => {
    if (isLoading) return;
    // Let the URL -> UI effect apply a bookmarked selection before automatic
    // desktop selection considers opening the first list item.
    if (routeNoteId && selectedId !== routeNoteId) return;
    if (routeIsTrash || isTrashView) {
      if (selectedId) select(null);
      return;
    }
    const selectionExists = notes.some((note) => note.id === selectedId);
    const listPath = activeTagId
      ? tagPath(activeTagId)
      : activeFolderId
        ? folderPath(activeFolderId)
        : "/notes";
    if (pendingSelection.current) {
      if (!notes.some((note) => note.id === pendingSelection.current)) return;
      pendingSelection.current = null;
      return;
    }
    if (isNarrow) {
      if (selectedId && !selectionExists) {
        select(null);
        if (routeNoteId) router.replace(listPath);
      }
      return;
    }
    if (search.trim()) {
      if (selectedId && !selectionExists) {
        select(null);
        if (routeNoteId) router.replace(listPath);
      }
      return;
    }
    if (selectionExists) return;
    const nextNoteId = notes[0]?.id ?? null;
    select(nextNoteId);
    const nextPath = nextNoteId
      ? activeTagId
        ? tagPath(activeTagId, nextNoteId)
        : activeFolderId
          ? folderPath(activeFolderId, nextNoteId)
          : allNotesPath(nextNoteId)
      : listPath;
    if (pathname !== nextPath) router.replace(nextPath);
  }, [
    activeFolderId,
    activeTagId,
    isLoading,
    isNarrow,
    isTrashView,
    notes,
    pathname,
    routeIsTrash,
    routeNoteId,
    router,
    search,
    select,
    selectedId,
  ]);

  function navigateTo(path: string) {
    if (path === pathname) return;
    router.push(path);
  }

  function clearEditorFrameInlineStyles(frame: HTMLDivElement) {
    frame.style.position = "";
    frame.style.zIndex = "";
    frame.style.top = "";
    frame.style.left = "";
    frame.style.width = "";
    frame.style.height = "";
  }

  function toggleEditorExpanded() {
    const host = editorHostRef.current;
    const frame = editorFrameRef.current;
    if (!host || !frame) {
      toast({ body: "无法定位编辑器区域，请重试。" });
      return;
    }

    editorAnimationRef.current?.stop();
    setIsMobileNavOpen(false);

    const hostRect = host.getBoundingClientRect();
    const startRect = isEditorFramePositioned
      ? frame.getBoundingClientRect()
      : hostRect;

    frame.style.position = "fixed";
    frame.style.zIndex = "2000";
    frame.style.top = `${startRect.top}px`;
    frame.style.left = `${startRect.left}px`;
    frame.style.width = `${startRect.width}px`;
    frame.style.height = `${startRect.height}px`;

    const transition = {
      type: "tween" as const,
      duration: 0.36,
      ease: [0.4, 0, 0.2, 1] as const,
    };

    if (isEditorExpanded) {
      setIsEditorFramePositioned(true);
      setIsEditorExpanded(false);
      const controls = animate(
        frame,
        {
          top: hostRect.top,
          left: hostRect.left,
          width: hostRect.width,
          height: hostRect.height,
        },
        transition,
      );
      editorAnimationRef.current = controls;
      void controls.then(() => {
        if (editorAnimationRef.current !== controls) return;
        editorAnimationRef.current = null;
        clearEditorFrameInlineStyles(frame);
        setIsEditorFramePositioned(false);
      });
      return;
    }

    setIsEditorFramePositioned(true);
    setIsEditorExpanded(true);
    const controls = animate(
      frame,
      {
        top: 0,
        left: 0,
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
      },
      transition,
    );
    editorAnimationRef.current = controls;
    void controls.then(() => {
      if (editorAnimationRef.current !== controls) return;
      editorAnimationRef.current = null;
      frame.style.width = "100vw";
      frame.style.height = "100dvh";
    });
  }

  function addNote() {
    if (createNoteLock.current || createNoteMutation.isPending) return;

    confirmLeaveEditor(() => {
      void createNoteAfterConfirmation();
    });
  }

  async function createNoteAfterConfirmation() {
    if (createNoteLock.current || createNoteMutation.isPending) return;
    createNoteLock.current = true;
    try {
      const targetFolderId = activeFolderId ?? defaultFolder?.id;
      if (!targetFolderId) throw new Error("正在准备默认笔记，请稍后重试。");
      const id = await createNoteMutation.mutateAsync(targetFolderId);
      // A new note starts empty, so clear the filters that would hide it.
      setSearch("");
      const stayInAllNotes = selectedFolderId === ALL_NOTES_FOLDER_ID;
      selectFolder(stayInAllNotes ? ALL_NOTES_FOLDER_ID : targetFolderId);
      pendingSelection.current = id;
      setNewNoteId(id);
      select(id);
      navigateTo(
        stayInAllNotes
          ? allNotesPath(id)
          : folderPath(targetFolderId, id),
      );
      setError(null);
      setIsMobileNavOpen(false);
    } catch (error) {
      setError(messageFromError(error));
    } finally {
      createNoteLock.current = false;
    }
  }

  async function importNoteFiles(files: File[]) {
    if (importNotesLock.current || files.length === 0) return;
    const targetFolderId = activeFolderId ?? defaultFolder?.id;
    if (!targetFolderId || isTrashView) {
      toast({ body: "请先选择一个文件夹再导入。", type: "error" });
      return;
    }

    importNotesLock.current = true;
    setIsImporting(true);
    let importedCount = 0;
    const failedFiles: string[] = [];

    for (const file of files) {
      let noteId: string | null = null;
      try {
        const { title, content } = await parseImportFile(file);
        noteId = await createNoteMutation.mutateAsync(targetFolderId);
        const importedNote = await saveNote({
          id: noteId,
          title,
          content,
          tagIds: [],
        });
        patchNote(importedNote);
        importedCount += 1;
      } catch {
        failedFiles.push(file.name);
        if (noteId) {
          try {
            await deleteNoteRequest(noteId);
          } catch {
            // Keep processing the remaining files if cleanup also fails.
          }
        }
      }
    }

    if (importedCount > 0) {
      const stayInAllNotes = selectedFolderId === ALL_NOTES_FOLDER_ID;
      filterByTag(null);
      selectFolder(stayInAllNotes ? ALL_NOTES_FOLDER_ID : targetFolderId);
      select(null);
      setSearch("");
      navigateTo(stayInAllNotes ? "/notes" : folderPath(targetFolderId));
      toast({ body: `已导入 ${importedCount} 篇笔记。` });
    }
    if (failedFiles.length > 0) {
      toast({
        body:
          importedCount > 0
            ? `${failedFiles.length} 个文件导入失败：${failedFiles.join("、")}`
            : `导入失败：${failedFiles.join("、")}`,
        type: "error",
      });
    }

    setIsImporting(false);
    importNotesLock.current = false;
  }

  function handleFilter(tagId: string | null) {
    confirmLeaveEditor(() => {
      filterByTag(tagId);
      select(null);
      if (tagId) {
        navigateTo(tagPath(tagId));
      } else if (selectedFolderId === ALL_NOTES_FOLDER_ID) {
        navigateTo("/notes");
      } else {
        const target = activeFolderId ?? defaultFolder?.id;
        if (target) navigateTo(folderPath(target));
      }
      setIsMobileNavOpen(false);
    });
  }

  function handleSelectAllNotes() {
    confirmLeaveEditor(() => {
      selectFolder(ALL_NOTES_FOLDER_ID);
      setSearch("");
      select(null);
      navigateTo("/notes");
      setIsMobileNavOpen(false);
    });
  }

  function handleSelectFolder(folderId: string) {
    confirmLeaveEditor(() => {
      selectFolder(folderId);
      setSearch("");
      select(null);
      navigateTo(folderPath(folderId));
      setIsMobileNavOpen(false);
    });
  }

  function clearFilterAndSearch() {
    setSearch("");
    if (!isTrashView) filterByTag(null);
    if (isNarrow) select(null);
    if (!isTrashView) {
      if (selectedFolderId === ALL_NOTES_FOLDER_ID) {
        navigateTo("/notes");
        return;
      }
      const folderId = activeFolderId ?? defaultFolder?.id;
      if (folderId) navigateTo(folderPath(folderId));
    }
  }

  function openNote(noteId: string) {
    const selectNote = () => {
      // Start loading the body before the editor mounts so it usually appears
      // with the note instead of after a request.
      void prefetchNote(noteId);
      select(noteId);
      const targetNote = notes.find((item) => item.id === noteId);
      const noteFolderId =
        targetNote && folders.some((folder) => folder.id === targetNote.folderId)
          ? targetNote.folderId
          : null;
      if (search.trim()) {
        if (isAllNotesView) {
          navigateTo(allNotesPath(noteId));
        } else if (noteFolderId) {
          navigateTo(folderPath(noteFolderId, noteId));
        } else if (activeTagId) {
          navigateTo(tagPath(activeTagId, noteId));
        } else if (activeFolderId) {
          navigateTo(folderPath(activeFolderId, noteId));
        } else {
          navigateTo(allNotesPath(noteId));
        }
      } else if (activeTagId) {
        navigateTo(tagPath(activeTagId, noteId));
      } else if (activeFolderId) {
        navigateTo(folderPath(activeFolderId, noteId));
      } else {
        navigateTo(allNotesPath(noteId));
      }
    };

    if (noteId === selectedId) {
      selectNote();
      return;
    }

    confirmLeaveEditor(selectNote);
  }

  function closeNote() {
    confirmLeaveEditor(() => {
      select(null);
      if (activeTagId) {
        navigateTo(tagPath(activeTagId));
      } else if (activeFolderId) {
        navigateTo(folderPath(activeFolderId));
      } else {
        navigateTo("/notes");
      }
    });
  }

  async function restoreTrashedNote(note: Note) {
    try {
      await restoreNoteMutation.mutateAsync(note.id);
      toast({ body: `笔记“${note.title.trim() || "无标题"}”已恢复。` });
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "恢复笔记失败，请重试。", type: "error" });
    }
  }

  async function handleMoveNote(note: Note, folderId: string) {
    try {
      await moveNoteMutation.mutateAsync({ noteId: note.id, folderId });
      if (selectedId === note.id) {
        select(null);
        navigateTo(isAllNotesView ? "/notes" : folderPath(folderId));
      }
      const folderName =
        folders.find((folder) => folder.id === folderId)?.name ?? "目标文件夹";
      toast({ body: `笔记已移动到“${folderName}”。` });
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "移动笔记失败，请重试。", type: "error" });
    }
  }

  async function toggleNoteTag(note: Note, tag: Tag) {
    const hasTag = note.tagIds.includes(tag.id);
    const nextTagIds = hasTag
      ? note.tagIds.filter((tagId) => tagId !== tag.id)
      : [...note.tagIds, tag.id];
    try {
      const updated = await saveNote({ id: note.id, tagIds: nextTagIds });
      patchNote(updated);
      toast({
        body: hasTag
          ? `已移除标签“${tag.name}”。`
          : `已添加标签“${tag.name}”。`,
      });
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "更新标签失败，请重试。", type: "error" });
    }
  }

  async function toggleNotePin(note: Note) {
    const nextPinned = !note.isPinned;
    try {
      const updated = await saveNote({ id: note.id, isPinned: nextPinned });
      patchNote(updated);
      toast({
        body: nextPinned
          ? `已置顶“${note.title.trim() || "无标题"}”。`
          : `已取消置顶“${note.title.trim() || "无标题"}”。`,
      });
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "更新置顶状态失败，请重试。", type: "error" });
    }
  }

  async function confirmDeleteTag() {
    if (!tagToDelete) return;
    try {
      await deleteTagMutation.mutateAsync(tagToDelete.id);
      if (selectedTagId === tagToDelete.id) {
        filterByTag(null);
        select(null);
        if (activeFolderId) navigateTo(folderPath(activeFolderId));
      }
      toast({ body: `标签“${tagToDelete.name}”已删除。` });
      setTagToDelete(null);
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "删除标签失败，请重试。", type: "error" });
    }
  }

  async function exportNote(note: Note) {
    try {
      // The list only has previews, so fetch the full body for the export.
      exportNoteAsMarkdown(await fetchNote(note.id));
      toast({ body: "已导出 Markdown 文件。" });
    } catch {
      toast({ body: "导出失败，请重试。", type: "error" });
    }
  }

  async function exportNoteWord(note: Note) {
    try {
      // The list only has previews, so fetch the full body for the export.
      await exportNoteAsDocx(await fetchNote(note.id));
      toast({ body: "已导出 Word 文件。" });
    } catch {
      toast({ body: "导出 Word 失败，请重试。", type: "error" });
    }
  }

  async function exportNotePdf(note: Note) {
    try {
      const fullNote = await fetchNote(note.id);
      await exportPdf(fullNote);
      toast({ body: "已导出 PDF 文件。" });
    } catch {
      toast({ body: "导出 PDF 失败，请重试。", type: "error" });
    }
  }

  async function exportPdf(note: Pick<FullNote, "title" | "content">) {
    const exporter = notePdfExporterRef.current;
    if (!exporter) throw new Error("PDF exporter is not available.");
    await exporter.exportNote(note);
  }

  function listDestinationPath() {
    return activeTagId
      ? tagPath(activeTagId)
      : activeFolderId
        ? folderPath(activeFolderId)
        : "/notes";
  }

  function startBatchOperation(note: Note) {
    if (isTrashView) return;
    if (note.accessRole && note.accessRole !== "owner") return;
    setBatchState({
      scope: batchScope,
      ids: new Set([note.id]),
      isMoveOpen: false,
      isDeleteOpen: false,
    });
  }

  function toggleBatchSelection(note: Note) {
    if (note.accessRole && note.accessRole !== "owner") return;
    setBatchState((current) => {
      if (!current || current.scope !== batchScope) return current;
      const next = new Set(current.ids);
      if (next.has(note.id)) {
        next.delete(note.id);
      } else {
        next.add(note.id);
      }
      return { ...current, ids: next };
    });
  }

  function setBatchMoveOpen(isOpen: boolean) {
    setBatchState((current) => {
      if (!current || current.scope !== batchScope) return current;
      return { ...current, isMoveOpen: isOpen };
    });
  }

  function setBatchDeleteOpen(isOpen: boolean) {
    setBatchState((current) => {
      if (!current || current.scope !== batchScope) return current;
      return { ...current, isDeleteOpen: isOpen };
    });
  }

  function cancelBatchOperation() {
    setBatchState(null);
  }

  async function batchMoveSelected(folderId: string) {
    if (batchSelectedNotes.length === 0) return;
    const ids = batchSelectedNotes.map((note) => note.id);
    try {
      await moveNotesMutation.mutateAsync({ ids, folderId });
      if (selectedId && ids.includes(selectedId)) {
        select(null);
        navigateTo(isAllNotesView ? "/notes" : folderPath(folderId));
      }
      const folderName =
        folders.find((folder) => folder.id === folderId)?.name ?? "目标文件夹";
      toast({ body: `已将 ${ids.length} 篇笔记移动到“${folderName}”。` });
      setBatchState(null);
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "批量移动失败，请重试。", type: "error" });
    }
  }

  async function confirmBatchDelete() {
    if (batchSelectedNotes.length === 0) return;
    const ids = batchSelectedNotes.map((note) => note.id);
    try {
      await deleteNotesMutation.mutateAsync(ids);
      if (selectedId && ids.includes(selectedId)) {
        select(null);
        navigateTo(listDestinationPath());
      }
      toast({ body: `已将 ${ids.length} 篇笔记移入回收站。` });
      setBatchState(null);
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "批量删除失败，请重试。", type: "error" });
    }
  }

  async function confirmDeleteNote() {
    if (!noteToDelete) return;
    try {
      await deleteNoteMutation.mutateAsync(noteToDelete.id);
      if (selectedId === noteToDelete.id) {
        select(null);
        navigateTo(listDestinationPath());
      }
      toast({
        body: `笔记“${noteToDelete.title.trim() || "无标题"}”已移入回收站。`,
      });
      setNoteToDelete(null);
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "删除笔记失败，请重试。", type: "error" });
    }
  }

  async function confirmDeleteFolder() {
    if (!folderToDelete) return;
    try {
      await deleteFolderMutation.mutateAsync(folderToDelete.id);
      if (selectedFolderId === folderToDelete.id && defaultFolder) {
        selectFolder(defaultFolder.id);
        navigateTo(folderPath(defaultFolder.id));
      }
      toast({
        body: `文件夹“${folderToDelete.name}”已删除，笔记已移至默认笔记。`,
      });
      setFolderToDelete(null);
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "删除文件夹失败，请重试。", type: "error" });
    }
  }

  async function confirmPermanentlyDeleteNote() {
    if (!noteToPurge) return;
    try {
      await purgeNoteMutation.mutateAsync(noteToPurge.id);
      toast({
        body: `笔记“${noteToPurge.title.trim() || "无标题"}”已永久删除。`,
      });
      setNoteToPurge(null);
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "永久删除笔记失败，请重试。", type: "error" });
    }
  }

  async function confirmEmptyTrash() {
    try {
      await emptyTrashMutation.mutateAsync();
      setIsEmptyTrashOpen(false);
      toast({ body: "回收站中的笔记已永久删除。" });
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "清空回收站失败，请重试。", type: "error" });
    }
  }

  async function refreshAll() {
    try {
      await invalidateWorkspace();
      setError(null);
      toast({ body: "已从服务器刷新。" });
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "刷新失败，请检查网络。", type: "error" });
    }
  }

  function closeAiPanel() {
    setIsAiOpen(false);
    setIsSideNavCollapsed(false);
    if (isCompact) setIsAiPanelMounted(false);
  }

  function handleAiExitComplete() {
    setIsAiPanelMounted(false);
  }

  function toggleAiPanel() {
    if (isAiOpen) {
      closeAiPanel();
      return;
    }
    // Remount the panel so every open starts with a fresh empty conversation;
    // the previous conversation is flushed by the outgoing panel's unmount.
    setAiPanelSession((current) => current + 1);
    setIsSideNavCollapsed(true);
    setIsAiPanelMounted(true);
    setIsAiOpen(true);
  }

  function resolveToolFolder(value: string) {
    const normalized = value.trim().toLowerCase();
    const folder = folders.find(
      (item) =>
        item.id === value ||
        item.name.trim().toLowerCase() === normalized,
    );
    if (!folder) throw new Error(`未找到文件夹“${value}”。`);
    return folder;
  }

  function toolAvailableTags() {
    return [...tags, ...Array.from(aiCreatedTagsRef.current.values())];
  }

  function resolveToolTag(value: string) {
    const normalized = value.trim().toLowerCase();
    const tag = toolAvailableTags().find(
      (item) =>
        item.id === value || item.name.trim().toLowerCase() === normalized,
    );
    if (!tag) {
      throw new Error(
        `未找到标签“${value}”。请先调用 list_tags 查看现有标签。`,
      );
    }
    return tag;
  }

  function resolveToolTags(values: string[]) {
    const available = toolAvailableTags();
    const resolved = values.map((value) => {
      const normalized = value.trim().toLowerCase();
      const tag = available.find(
        (item) =>
          item.id === value ||
          item.name.trim().toLowerCase() === normalized,
      );
      if (!tag) {
        throw new Error(
          `未找到标签“${value}”。请先调用 create_tag 创建标签。`,
        );
      }
      return tag;
    });
    return Array.from(new Map(resolved.map((tag) => [tag.id, tag])).values());
  }

  function toolNoteItem(note: Note, trashed = false) {
    const tagById = new Map(
      toolAvailableTags().map((tag) => [tag.id, tag.name] as const),
    );
    return {
      noteId: note.id,
      title: note.title.trim() || "无标题笔记",
      folderId: note.folderId,
      folderName:
        folders.find((folder) => folder.id === note.folderId)?.name ??
        "未知文件夹",
      updatedAt: note.updatedAt,
      isPinned: note.isPinned,
      tagIds: note.tagIds,
      tagNames: note.tagIds
        .map((tagId) => tagById.get(tagId))
        .filter((name): name is string => Boolean(name)),
      ...(note.preview?.trim() ? { preview: note.preview } : {}),
      ...(trashed ? { trashed: true } : {}),
    };
  }

  async function updateNoteTags(
    noteId: string,
    values: string[],
    mode: "add" | "remove",
  ) {
    const selectedTags = resolveToolTags(values);
    const note = await fetchNote(noteId);
    const selectedIds = new Set(selectedTags.map((tag) => tag.id));
    const nextTagIds =
      mode === "add"
        ? Array.from(new Set([...note.tagIds, ...selectedIds]))
        : note.tagIds.filter((tagId) => !selectedIds.has(tagId));
    const saved = await saveNote({ id: noteId, tagIds: nextTagIds });
    const applied = selectedTags.every((tag) =>
      mode === "add"
        ? saved.tagIds.includes(tag.id)
        : !saved.tagIds.includes(tag.id),
    );
    if (!applied) {
      throw new Error("只有笔记所有者可以修改标签。");
    }
    patchNote(saved);
    if (noteId === selectedId) {
      aiEditorActionsRef.current?.applyTagIds(saved.tagIds);
    }
    return {
      noteId: saved.id,
      title: saved.title,
      tagIds: saved.tagIds,
      tagNames: saved.tagIds
        .map((tagId) => tags.find((tag) => tag.id === tagId)?.name)
        .filter((name): name is string => Boolean(name)),
    };
  }

  const aiNoteToolPort: NoteToolPort = {
    async createNote(input, context) {
      const targetFolder = resolveCreateFolder(
        folders,
        input.folder,
        context.activeFolderId,
        context.noteFolderId,
        context.userText,
      );
      const note = await apiRequest<FullNote>("/api/notes", {
        method: "POST",
        body: {
          folderId: targetFolder?.id,
          title: deriveNoteTitle(input.content, input.title),
          content: input.content,
          tagIds: [],
        },
      });
      patchNote(note);
      await invalidateWorkspace();
      return {
        noteId: note.id,
        folderId: note.folderId,
        title: note.title,
      };
    },
    appendDraft(noteId, content) {
      if (noteId !== selectedId) {
        throw new Error("笔记已切换，未写入。");
      }
      const actions = aiEditorActionsRef.current;
      if (!actions?.appendContent(content)) {
        throw new Error("当前笔记不可编辑，无法写入。");
      }
    },
    replaceDraft(noteId, content) {
      if (noteId !== selectedId) {
        throw new Error("笔记已切换，未写入。");
      }
      const actions = aiEditorActionsRef.current;
      if (!actions?.replaceContent(content)) {
        throw new Error("当前笔记不可编辑，无法写入。");
      }
    },
    async searchNotes(query, limit, trash = false) {
      const params = new URLSearchParams({ q: query });
      if (trash) params.set("trash", "1");
      const results = await apiRequest<Note[]>(
        `/api/notes/search?${params.toString()}`,
      );
      return results.slice(0, limit).map((note) => toolNoteItem(note, trash));
    },
    async listNotes(filters) {
      const params = new URLSearchParams();
      if (filters.folder) {
        params.set("folderId", resolveToolFolder(filters.folder).id);
      }
      if (filters.tag) {
        params.set("tagId", resolveToolTag(filters.tag).id);
      }
      if (filters.pinned !== undefined) {
        params.set("pinned", String(filters.pinned));
      }
      if (filters.trash) params.set("trash", "true");
      const suffix = params.size > 0 ? `?${params.toString()}` : "";
      const results = await apiRequest<Note[]>(`/api/notes${suffix}`);
      return results
        .slice(0, filters.limit ?? 20)
        .map((note) => toolNoteItem(note, filters.trash === true));
    },
    async setNotePinned(noteId, isPinned) {
      const note = await fetchNote(noteId);
      if (note.deletedAt) {
        throw new Error("笔记已在回收站中，无法置顶。");
      }
      if (note.accessRole !== "owner") {
        throw new Error("只有笔记所有者可以置顶笔记。");
      }
      const updated = await saveNote({ id: noteId, isPinned });
      patchNote(updated);
      return {
        noteId: updated.id,
        title: updated.title.trim() || "无标题笔记",
        isPinned: updated.isPinned,
      };
    },
    async readNote(noteId) {
      const live = aiNoteRef.current;
      if (live?.id === noteId) {
        return {
          noteId: live.id,
          title: live.title.trim() || "无标题笔记",
          folderId: live.folderId ?? "",
          content: live.content,
        };
      }
      const note = await fetchNote(noteId);
      return {
        noteId: note.id,
        title: note.title.trim() || "无标题笔记",
        folderId: note.folderId,
        content: note.content,
      };
    },
    async listFolders() {
      return folders.map((folder) => ({
        folderId: folder.id,
        name: folder.name,
        isDefault: folder.isDefault,
      }));
    },
    async listTags() {
      return tags.map((tag) => ({ tagId: tag.id, name: tag.name }));
    },
    async moveNote(noteId, folderValue) {
      const targetFolder = resolveToolFolder(folderValue);
      const note = await moveNoteToFolder(noteId, targetFolder.id);
      if (note.folderId !== targetFolder.id) {
        throw new Error("只有笔记所有者可以移动笔记。");
      }
      if (noteId === selectedId) {
        // Keep the open note selected while its folder list switches, then
        // follow it to the target folder instead of falling back to the list.
        pendingSelection.current = noteId;
        selectFolder(note.folderId);
        navigateTo(folderPath(note.folderId, note.id));
      }
      return {
        noteId: note.id,
        title: note.title,
        folderId: note.folderId,
        folderName: targetFolder.name,
      };
    },
    async deleteNote(noteId) {
      const note = await fetchNote(noteId);
      if (note.deletedAt) {
        throw new Error("笔记已在回收站中。");
      }
      if (note.accessRole !== "owner") {
        throw new Error("只有笔记所有者可以删除笔记。");
      }
      const title = note.title.trim() || "无标题笔记";
      await deleteNoteRequest(noteId);
      if (noteId === selectedId) {
        select(null);
        navigateTo(isTrashView ? "/trash" : listDestinationPath());
      }
      return { noteId, title };
    },
    async restoreNotes(noteIds) {
      const result = await restoreTrashNotesRequest(noteIds);
      return result.notes.map((note) => ({
        noteId: note.noteId,
        title: note.title.trim() || "无标题笔记",
      }));
    },
    async restoreAllTrash() {
      const result = await restoreTrashRequest();
      return result.notes.map((note) => ({
        noteId: note.noteId,
        title: note.title.trim() || "无标题笔记",
      }));
    },
    addTags(noteId, values) {
      return updateNoteTags(noteId, values, "add");
    },
    removeTags(noteId, values) {
      return updateNoteTags(noteId, values, "remove");
    },
    async createTag(name) {
      const normalized = name.trim();
      const existing = toolAvailableTags().find(
        (tag) => tag.name.trim().toLowerCase() === normalized.toLowerCase(),
      );
      if (existing) {
        aiCreatedTagsRef.current.set(existing.id, existing);
        return { tagId: existing.id, name: existing.name };
      }
      const tagId = await createWorkspaceTag(normalized);
      const tag = { id: tagId, name: normalized };
      aiCreatedTagsRef.current.set(tagId, tag);
      return { tagId, name: normalized };
    },
    async renameTag(tagValue, name) {
      const target = resolveToolTag(tagValue);
      const normalized = name.trim();
      await saveWorkspaceTag({ id: target.id, name: normalized });
      if (aiCreatedTagsRef.current.has(target.id)) {
        aiCreatedTagsRef.current.set(target.id, {
          id: target.id,
          name: normalized,
        });
      }
      return { tagId: target.id, name: normalized };
    },
    async deleteTag(tagValue) {
      const target = resolveToolTag(tagValue);
      await deleteWorkspaceTag(target.id);
      aiCreatedTagsRef.current.delete(target.id);
      if (selectedTagId === target.id) {
        filterByTag(null);
        select(null);
        if (activeFolderId) navigateTo(folderPath(activeFolderId));
      }
      return { tagId: target.id, name: target.name };
    },
    async createFolder(name) {
      const normalized = name.trim();
      const folder = await createWorkspaceFolder(normalized);
      return {
        folderId: folder.id,
        name: folder.name,
        isDefault: folder.isDefault,
      };
    },
    async renameFolder(folderValue, name) {
      const target = resolveToolFolder(folderValue);
      const normalized = name.trim();
      await renameWorkspaceFolder(target.id, normalized);
      return {
        folderId: target.id,
        name: normalized,
        isDefault: target.isDefault,
      };
    },
    async deleteFolder(folderValue) {
      const target = resolveToolFolder(folderValue);
      if (target.isDefault) {
        throw new Error("默认笔记不能修改或删除。");
      }
      await deleteWorkspaceFolder(target.id);
      if (selectedFolderId === target.id && defaultFolder) {
        selectFolder(defaultFolder.id);
        navigateTo(folderPath(defaultFolder.id));
      }
      return { folderId: target.id, name: target.name };
    },
    async openNote(noteId) {
      const note = await fetchNote(noteId);
      if (note.deletedAt) throw new Error("笔记在回收站中，无法打开。");
      applyOpenNoteInWorkspace(note.id, note.folderId);
      return {
        noteId: note.id,
        folderId: note.folderId,
        title: note.title.trim() || "无标题笔记",
      };
    },
  };

  function applyOpenNoteInWorkspace(noteId: string, folderId?: string) {
    const targetFolderId = folderId ?? activeFolderId;
    if (!targetFolderId) return;
    if (noteId !== selectedId) {
      pendingSelection.current = noteId;
    }
    select(noteId);
    selectFolder(targetFolderId);
    navigateTo(folderPath(targetFolderId, noteId));
  }

  function openNoteInWorkspace(noteId: string, folderId?: string) {
    void (async () => {
      try {
        const note = await fetchNote(noteId);
        if (note.deletedAt) {
          toast({ body: "笔记已在回收站中，无法打开。", type: "error" });
          return;
        }
        applyOpenNoteInWorkspace(note.id, folderId ?? note.folderId);
      } catch (error) {
        toast({ body: messageFromError(error), type: "error" });
      }
    })();
  }

  function signOutNow() {
    const hasUnsavedChanges = useUi.getState().hasUnsavedChanges;
    leaveEditorAlert.show({
      title: "退出登录？",
      description: hasUnsavedChanges
        ? "当前笔记有未保存的修改，退出后将丢失。确定退出登录吗？"
        : "退出后需要重新登录才能继续使用云笺。",
      actionLabel: "退出登录",
      actionVariant: "destructive",
      cancelLabel: "取消",
      onAction: () => {
        leaveEditorAlert.hide();
        void signOutAfterConfirmation();
      },
    });
  }

  async function signOutAfterConfirmation() {
    try {
      await logout();
      router.replace("/login");
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "退出登录失败，请重试。", type: "error" });
    }
  }

  const banner: ReactNode = errorMessage ? (
    <Banner
      status="error"
      title="操作未完成"
      description={errorMessage}
      isDismissable
      onDismiss={() => setError(null)}
    />
  ) : undefined;

  const listPanelNode = (
    <NotesListPanel
      notes={notes}
      isLoading={isLoading}
      isSearching={isSearching}
      search={search}
      selectedId={selectedId}
      folders={folders}
      tags={tags}
      isTrashView={isTrashView}
      selectedTagName={selectedTagName}
      activeScopeTitle={activeScopeTitle}
      isNarrow={isNarrow}
      resizable={isNarrow ? undefined : listPanel}
      onSearchChange={setSearch}
      onSelect={openNote}
      onCreate={() => void addNote()}
      onRename={setNoteToRename}
      onShare={setNoteToShare}
      onToggleTag={(note, tag) => void toggleNoteTag(note, tag)}
      onCreateTag={() => setTagDialog({ isOpen: true, tag: null })}
      isCreating={isCreateNoteLoading}
      onClearFilter={clearFilterAndSearch}
      onExport={exportNote}
      onExportWord={(note) => void exportNoteWord(note)}
      onExportPdf={(note) => void exportNotePdf(note)}
      onDelete={(note) => setNoteToDelete(note)}
      onTogglePin={(note) => void toggleNotePin(note)}
      onMoveNote={(note, folderId) =>
        void handleMoveNote(note, folderId)
      }
      onRestore={(note) => void restoreTrashedNote(note)}
      onPermanentlyDelete={(note) => setNoteToPurge(note)}
      onEmptyTrash={() => setIsEmptyTrashOpen(true)}
      isBatchSelecting={isBatchSelecting}
      batchSelectedIds={batchSelectedIds}
      batchSelectedCount={batchSelectedNotes.length}
      onStartBatchOperation={startBatchOperation}
      onToggleBatchSelect={toggleBatchSelection}
      onCancelBatchOperation={cancelBatchOperation}
      canBatchMove={batchMoveFolders.length > 0}
      onRequestBatchMove={() => {
        if (batchSelectedNotes.length > 0) setBatchMoveOpen(true);
      }}
      onRequestBatchDelete={() => {
        if (batchSelectedNotes.length > 0) setBatchDeleteOpen(true);
      }}
    />
  );

  const editor = selectedId ? (
    <div
      ref={editorFrameRef}
      className="note-editor-frame"
      data-expanded={isEditorFrameExpanded}
      data-positioned={isEditorFrameActive}
    >
      <div className="note-editor-frame-content">
        <NoteEditor
          key={selectedId}
          id={selectedId}
          accountId={accountId}
          aiNoteRef={aiNoteRef}
          editorActionsRef={aiEditorActionsRef}
          isLocked={isAiGenerating}
          isAiWriting={isAiWriting}
          isNew={newNoteId === selectedId}
          onNewNoteInitialized={handleNewNoteInitialized}
          isExpanded={isEditorFrameExpanded}
          canExpand={!isNarrow}
          onBack={isNarrow ? closeNote : undefined}
          onShowList={
            !isNarrow && listPanel.isCollapsed
              ? () => listPanel.expand()
              : undefined
          }
          onToggleExpand={toggleEditorExpanded}
          onCreateTag={() => setTagDialog({ isOpen: true, tag: null })}
          onExportPdf={exportPdf}
        />
      </div>
    </div>
  ) : isTrashView ? (
    <Center axis="both" height="100%" padding={8}>
      <EmptyState
        headingLevel={2}
        title="回收站"
        description="从右侧列表选择一篇笔记进行恢复或永久删除。"
      />
    </Center>
  ) : (
    <Center axis="both" height="100%" padding={8}>
      <EmptyState
        headingLevel={2}
        title={
          search.trim()
            ? "没有匹配的笔记"
            : selectedTagName
              ? "这个标签还没有笔记"
              : "开始记录"
        }
        description={
          search.trim()
            ? "换一个关键词，或清空搜索继续浏览。"
            : selectedTagName
              ? "新建一篇笔记，或从其他笔记里添加这个标签。"
              : "新建一篇笔记，或在左侧选择已有笔记。编辑后点击“保存”即可写入云端。"
        }
        actions={
          (search.trim() || selectedTagName) && (
            <HStack gap={2} wrap="wrap" hAlign="center">
              <Button
                label="清除筛选"
                variant="ghost"
                onClick={clearFilterAndSearch}
              />
            </HStack>
          )
        }
      />
    </Center>
  );

  return (
    <>
      <AppShell
        height="fill"
        contentPadding={0}
        variant="elevated"
        banner={banner}
        topNav={
          <AppTopNav
            accountId={accountId}
            accountName={accountName}
            accountEmail={accountEmail}
            isNarrow={isNarrow}
            isAiOpen={isAiOpen}
            onToggleAi={toggleAiPanel}
            onRefresh={refreshAll}
            onOpenTrash={() => setIsTrashSheetOpen(true)}
            onSignOut={() => void signOutNow()}
          />
        }
        sideNav={
          <AppSideNav
            folders={folders}
            tags={tags}
            accountId={accountId}
            accountName={accountName}
            accountEmail={accountEmail}
            selectedFolderId={
              isAllNotesView ? ALL_NOTES_FOLDER_ID : (activeFolderId ?? "")
            }
            isTrashView={isTrashView}
            selectedTagId={activeTagId}
            folderCounts={stats.folderCounts}
            tagCounts={stats.tagCounts}
            totalNoteCount={stats.total}
            isCollapsed={isSideNavCollapsed}
            onCollapsedChange={setIsSideNavCollapsed}
            onSelectAllNotes={handleSelectAllNotes}
            onSelectFolder={handleSelectFolder}
            onCreateNote={() => {
              setIsMobileNavOpen(false);
              void addNote();
            }}
            onImport={() => {
              setIsMobileNavOpen(false);
              setIsImportDialogOpen(true);
            }}
            isImporting={isImporting}
            onCreateFolder={() => {
              setIsMobileNavOpen(false);
              setFolderDialog({ isOpen: true, folder: null });
            }}
            onRenameFolder={(folder) =>
              setFolderDialog({ isOpen: true, folder })
            }
            onDeleteFolder={setFolderToDelete}
            onFilter={handleFilter}
            onCreateTag={() => {
              setIsMobileNavOpen(false);
              setTagDialog({ isOpen: true, tag: null });
            }}
            onRenameTag={(tag) => setTagDialog({ isOpen: true, tag })}
            onDeleteTag={(tag) => setTagToDelete(tag)}
            onOpenTrash={() => {
              setIsMobileNavOpen(false);
              setIsTrashSheetOpen(true);
            }}
            onSignOut={() => {
              setIsMobileNavOpen(false);
              void signOutNow();
            }}
          />
        }
        mobileNav={{
          breakpoint: "lg",
          isOpen: isMobileNavOpen,
          onOpenChange: setIsMobileNavOpen,
        }}
      >
        {isNarrow ? (
          selectedId ? editor : listPanelNode
        ) : (
          <Layout
            height="fill"
            start={
              <>
                {listPanelNode}
                <ResizeHandle
                  direction="horizontal"
                  hasDivider
                  isAlwaysVisible={false}
                  resizable={listPanel.props}
                  label="调整笔记列表宽度"
                />
              </>
            }
            content={
              <LayoutContent
                ref={editorHostRef}
                label="笔记编辑器"
                padding={0}
                isScrollable={false}
              >
                {editor}
              </LayoutContent>
            }
            end={
              !isCompact && (isAiOpen || isAiPanelMounted) ? (
                <>
                  {isAiOpen ? (
                    <ResizeHandle
                      direction="horizontal"
                      isReversed
                      hasDivider
                      isAlwaysVisible={false}
                      resizable={aiPanel}
                      label="调整 AI 面板宽度"
                    />
                  ) : null}
                  <AiAssistantPanel
                    key={`ai-panel-${aiPanelSession}`}
                    isOpen={isAiOpen}
                    onExitComplete={handleAiExitComplete}
                    onClose={closeAiPanel}
                    noteId={selectedId}
                    activeFolderId={activeFolderId}
                    noteTitle={
                      selectedNote?.title ??
                      notes.find((note) => note.id === selectedId)?.title ??
                      ""
                    }
                    getNoteContext={() => aiNoteRef.current}
                    onBusyChange={setIsAiGenerating}
                    onWritingChange={setIsAiWriting}
                    onOpenNote={openNoteInWorkspace}
                    noteToolPort={aiNoteToolPort}
                    resizable={aiPanel}
                    isResizing={isAiPanelResizing}
                    isNarrow={false}
                  />
                </>
              ) : undefined
            }
          />
        )}
      </AppShell>

      {isCompact ? (
        <AiAssistantPanel
          key={`ai-panel-${aiPanelSession}`}
          isOpen={isAiOpen}
          onClose={closeAiPanel}
          noteId={selectedId}
          activeFolderId={activeFolderId}
          noteTitle={
            selectedNote?.title ??
            notes.find((note) => note.id === selectedId)?.title ??
            ""
          }
          getNoteContext={() => aiNoteRef.current}
          onBusyChange={setIsAiGenerating}
          onWritingChange={setIsAiWriting}
          onOpenNote={openNoteInWorkspace}
          noteToolPort={aiNoteToolPort}
          isNarrow
        />
      ) : null}

      <TrashBinSheet
        isOpen={isTrashSheetOpen}
        onOpenChange={setIsTrashSheetOpen}
        notes={trashedNotes}
        isLoading={isTrashLoading}
        isEmptying={emptyTrashMutation.isPending}
        onEmptyTrash={() => setIsEmptyTrashOpen(true)}
        onRestore={(note) => void restoreTrashedNote(note)}
        onPermanentlyDelete={setNoteToPurge}
      />

      <NotePdfExporter ref={notePdfExporterRef} />

      {leaveEditorAlert.element}

      <TagDialog
        key={
          tagDialog.isOpen
            ? (tagDialog.tag?.id ?? "new-tag")
            : "closed-tag-dialog"
        }
        isOpen={tagDialog.isOpen}
        tag={tagDialog.tag}
        onOpenChange={(open) =>
          setTagDialog((current) => ({
            isOpen: open,
            tag: open ? current.tag : null,
          }))
        }
        onSaved={(message) => {
          toast({ body: message });
        }}
      />

      <FolderDialog
        key={
          folderDialog.isOpen
            ? (folderDialog.folder?.id ?? "new-folder")
            : "closed-folder-dialog"
        }
        isOpen={folderDialog.isOpen}
        folder={folderDialog.folder}
        onOpenChange={(open) =>
          setFolderDialog((current) => ({
            isOpen: open,
            folder: open ? current.folder : null,
          }))
        }
        onSaved={(message, folderId) => {
          toast({ body: message });
          if (!folderDialog.folder) {
            selectFolder(folderId);
            setSearch("");
            navigateTo(folderPath(folderId));
          }
        }}
      />

      <MarkdownImportDialog
        isOpen={isImportDialogOpen}
        isImporting={isImporting}
        onOpenChange={setIsImportDialogOpen}
        onImport={importNoteFiles}
      />

      <NoteRenameDialog
        key={noteToRename?.id ?? "closed-rename-dialog"}
        note={noteToRename}
        onOpenChange={(isOpen) => {
          if (!isOpen) setNoteToRename(null);
        }}
      />

      <ShareDialog
        noteId={noteToShare?.id ?? ""}
        isOpen={noteToShare !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setNoteToShare(null);
        }}
        canManage={noteToShare?.accessRole === "owner"}
      />

      <AlertDialog
        isOpen={noteToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setNoteToDelete(null);
        }}
        title={`将笔记“${noteToDelete?.title.trim() || "无标题"}”移入回收站？`}
        description="笔记会暂时保留在回收站，你可以之后恢复或永久删除。"
        actionLabel="移入回收站"
        cancelLabel="取消"
        isActionLoading={deleteNoteMutation.isPending}
        onAction={() => void confirmDeleteNote()}
      />

      <BatchMoveDialog
        key={isBatchMoveOpen ? "batch-move-open" : "batch-move-closed"}
        isOpen={isBatchMoveOpen}
        onOpenChange={setBatchMoveOpen}
        folders={batchMoveFolders}
        noteCount={batchSelectedNotes.length}
        isSubmitting={moveNotesMutation.isPending}
        onSubmit={(folderId) => void batchMoveSelected(folderId)}
      />

      <AlertDialog
        isOpen={isBatchDeleteOpen}
        onOpenChange={(open) => {
          if (!open) setBatchDeleteOpen(false);
        }}
        title={
          batchSelectedNotes.length === 1
            ? `将笔记“${batchSelectedNotes[0]?.title.trim() || "无标题"}”移入回收站？`
            : `将选中的 ${batchSelectedNotes.length} 篇笔记移入回收站？`
        }
        description="选中的笔记会暂时保留在回收站，你可以之后恢复或永久删除。"
        actionLabel="移入回收站"
        cancelLabel="取消"
        isActionLoading={deleteNotesMutation.isPending}
        onAction={() => void confirmBatchDelete()}
      />

      <AlertDialog
        isOpen={folderToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setFolderToDelete(null);
        }}
        title={`删除文件夹“${folderToDelete?.name ?? ""}”？`}
        description="其中的笔记会移动到默认笔记。此操作无法撤销。"
        actionLabel="删除文件夹"
        cancelLabel="保留文件夹"
        isActionLoading={deleteFolderMutation.isPending}
        onAction={() => void confirmDeleteFolder()}
      />

      <AlertDialog
        isOpen={noteToPurge !== null}
        onOpenChange={(open) => {
          if (!open) setNoteToPurge(null);
        }}
        title={`永久删除笔记“${noteToPurge?.title.trim() || "无标题"}”？`}
        description="笔记内容将无法恢复。"
        actionLabel="永久删除"
        cancelLabel="取消"
        isActionLoading={purgeNoteMutation.isPending}
        onAction={() => void confirmPermanentlyDeleteNote()}
      />

      <AlertDialog
        isOpen={isEmptyTrashOpen}
        onOpenChange={setIsEmptyTrashOpen}
        title="清空回收站？"
        description="回收站中的所有笔记都会永久删除。此操作无法撤销。"
        actionLabel="清空回收站"
        cancelLabel="取消"
        isActionLoading={emptyTrashMutation.isPending}
        onAction={() => void confirmEmptyTrash()}
      />

      <AlertDialog
        isOpen={tagToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setTagToDelete(null);
        }}
        title={`删除标签“${tagToDelete?.name ?? ""}”？`}
        description="标签会从所有笔记上移除，笔记正文不会删除。此操作无法撤销。"
        actionLabel="删除标签"
        cancelLabel="保留标签"
        isActionLoading={deleteTagMutation.isPending}
        onAction={() => void confirmDeleteTag()}
      />
    </>
  );
}

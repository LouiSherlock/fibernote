"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { Spinner } from "@astryxdesign/core/Spinner";
import { useToast } from "@astryxdesign/core/Toast";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { useFolders, useNotesQuery, useNoteStats, useTags } from "@/hooks/use-notes";
import { exportNoteAsMarkdown } from "@/lib/export-note";
import { deleteFolder, moveNoteToFolder } from "@/lib/folder-store";
import { logout } from "@/lib/logout";
import {
  createNote,
  deleteNote,
  emptyTrash,
  permanentlyDeleteNote,
  restoreNote,
} from "@/lib/note-store";
import { startNavigationProgress } from "@/lib/navigation-progress";
import { deleteTag } from "@/lib/tag-store";
import { useUi } from "@/lib/ui-store";
import { refreshWorkspace } from "@/lib/workspace-store";
import type { Folder, Note, Tag } from "@/lib/workspace-types";
import { AppSideNav } from "./app-side-nav";
import { AppTopNav } from "./app-top-nav";
import { FolderDialog } from "./folder-dialog";
import { NoteEditor } from "./note-editor";
import { NotesListPanel } from "./notes-list-panel";
import { TagDialog } from "./tag-dialog";

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : "操作失败，请重试。";
}

function confirmLeaveEditor() {
  if (!useUi.getState().hasUnsavedChanges) return true;
  return window.confirm("当前笔记有未保存的修改，离开后将丢失。确定离开吗？");
}

interface TagDialogState {
  isOpen: boolean;
  tag: Tag | null;
}

interface FolderDialogState {
  isOpen: boolean;
  folder: Folder | null;
}

function folderPath(folderId: string, noteId?: string | null) {
  return noteId
    ? `/file/${folderId}/note/${noteId}`
    : `/file/${folderId}`;
}

function tagPath(tagId: string, noteId?: string | null) {
  return noteId ? `/tag/${tagId}/note/${noteId}` : `/tag/${tagId}`;
}

interface NotesWorkspaceProps {
  accountId: string;
  accountName: string;
  accountEmail: string;
  initialFolderId?: string | null;
  initialNoteId?: string | null;
  initialTagId?: string | null;
  initialTrash?: boolean;
}

export function NotesWorkspace({
  accountId,
  accountName,
  accountEmail,
  initialFolderId = null,
  initialNoteId = null,
  initialTagId = null,
  initialTrash = false,
}: NotesWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const toast = useToast();
  const isNarrow = useMediaQuery("(max-width: 767px)");

  const [accountReady, setAccountReady] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const [search, setSearch] = useState("");
  const [tagDialog, setTagDialog] = useState<TagDialogState>({
    isOpen: false,
    tag: null,
  });
  const [folderDialog, setFolderDialog] = useState<FolderDialogState>({
    isOpen: false,
    folder: null,
  });
  const [folderToDelete, setFolderToDelete] = useState<Folder | null>(null);
  const [isDeletingFolder, setIsDeletingFolder] = useState(false);
  const [tagToDelete, setTagToDelete] = useState<Tag | null>(null);
  const [isDeletingTag, setIsDeletingTag] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<Note | null>(null);
  const [isDeletingNote, setIsDeletingNote] = useState(false);
  const [noteToPurge, setNoteToPurge] = useState<Note | null>(null);
  const [isPurgingNote, setIsPurgingNote] = useState(false);
  const [isEmptyTrashOpen, setIsEmptyTrashOpen] = useState(false);
  const [isEmptyingTrash, setIsEmptyingTrash] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const pendingSelection = useRef<string | null>(null);

  const selectedId = useUi((state) => state.selectedId);
  const selectedFolderId = useUi((state) => state.selectedFolderId);
  const selectedTagId = useUi((state) => state.selectedTagId);
  const isTrashView = useUi((state) => state.isTrashView);
  const errorMessage = useUi((state) => state.errorMessage);
  const select = useUi((state) => state.select);
  const selectFolder = useUi((state) => state.selectFolder);
  const showTrash = useUi((state) => state.showTrash);
  const filterByTag = useUi((state) => state.filterByTag);
  const setError = useUi((state) => state.setError);

  const folders = useFolders();
  const tags = useTags();
  const defaultFolder = folders.find((folder) => folder.isDefault);
  const activeFolderId = folders.some(
    (folder) => folder.id === selectedFolderId,
  )
    ? selectedFolderId
    : (defaultFolder?.id ?? null);
  const activeTagId = tags.some((tag) => tag.id === selectedTagId)
    && !isTrashView
    ? selectedTagId
    : null;
  const { notes, isLoading } = useNotesQuery(
    search,
    activeTagId ? null : activeFolderId,
    activeTagId,
    isTrashView,
  );
  const stats = useNoteStats();

  const selectedTagName =
    tags.find((tag) => tag.id === activeTagId)?.name ?? null;

  useEffect(() => {
    let cancelled = false;
    refreshWorkspace()
      .then(() => {
        if (!cancelled) setAccountReady(true);
      })
      .catch((error: unknown) => {
        if (!cancelled) setError(messageFromError(error));
      });
    return () => {
      cancelled = true;
    };
  }, [loadAttempt, setError]);

  // The URL is the source of truth when the page is opened or refreshed.
  useEffect(() => {
    const ui = useUi.getState();
    if (initialTrash) {
      ui.showTrash();
      ui.select(null);
      return;
    }
    if (initialTagId) {
      ui.filterByTag(initialTagId);
      ui.select(initialNoteId);
      return;
    }
    ui.selectFolder(initialFolderId);
    ui.select(initialNoteId);
  }, [initialFolderId, initialNoteId, initialTagId, initialTrash]);

  // Keep the address bar in sync with the resolved folder/tag/note state so a
  // refresh, bookmark, or browser back button restores the same view.
  useEffect(() => {
    if (!accountReady) return;
    if (isTrashView) {
      if (pathname !== "/trash") router.replace("/trash");
      return;
    }
    if (activeTagId) {
      const next = tagPath(activeTagId, selectedId);
      if (pathname !== next) router.replace(next);
      return;
    }
    if (!activeFolderId) return;
    const next = folderPath(activeFolderId, selectedId);
    if (pathname !== next) router.replace(next);
  }, [
    accountReady,
    activeFolderId,
    activeTagId,
    isTrashView,
    pathname,
    router,
    selectedId,
  ]);

  useEffect(() => {
    if (!accountReady || isTrashView || selectedTagId || !defaultFolder) return;
    if (!folders.some((folder) => folder.id === selectedFolderId)) {
      selectFolder(defaultFolder.id);
    }
  }, [
    accountReady,
    defaultFolder,
    folders,
    isTrashView,
    selectFolder,
    selectedFolderId,
    selectedTagId,
  ]);

  // Desktop keeps a note open automatically; phones stay on the list until the
  // reader chooses one.
  useEffect(() => {
    if (!accountReady || isLoading) return;
    if (isTrashView) {
      if (selectedId) select(null);
      return;
    }
    const selectionExists = notes.some((note) => note.id === selectedId);
    if (pendingSelection.current) {
      if (!notes.some((note) => note.id === pendingSelection.current)) return;
      pendingSelection.current = null;
      return;
    }
    if (isNarrow) {
      if (selectedId && !selectionExists) select(null);
      return;
    }
    if (selectionExists) return;
    select(notes[0]?.id ?? null);
  }, [
    accountReady,
    isLoading,
    isNarrow,
    isTrashView,
    notes,
    select,
    selectedId,
  ]);

  function navigateTo(path: string) {
    if (path === pathname) return;
    startNavigationProgress();
    router.push(path);
  }

  async function addNote() {
    if (!confirmLeaveEditor()) return;
    try {
      const targetFolderId = activeFolderId ?? defaultFolder?.id;
      if (!targetFolderId) throw new Error("正在准备默认空间，请稍后重试。");
      const id = await createNote(targetFolderId);
      // A new note starts empty, so clear the filters that would hide it.
      setSearch("");
      selectFolder(targetFolderId);
      pendingSelection.current = id;
      select(id);
      navigateTo(folderPath(targetFolderId, id));
      setError(null);
      setIsMobileNavOpen(false);
    } catch (error) {
      setError(messageFromError(error));
    }
  }

  function handleFilter(tagId: string | null) {
    if (!confirmLeaveEditor()) return;
    filterByTag(tagId);
    select(null);
    const target = tagId
      ? tagPath(tagId)
      : (activeFolderId ?? defaultFolder?.id);
    if (target) navigateTo(tagId ? target : folderPath(target));
    setIsMobileNavOpen(false);
  }

  function handleSelectFolder(folderId: string) {
    if (!confirmLeaveEditor()) return;
    selectFolder(folderId);
    setSearch("");
    select(null);
    navigateTo(folderPath(folderId));
    setIsMobileNavOpen(false);
  }

  function handleShowTrash() {
    if (!confirmLeaveEditor()) return;
    showTrash();
    setSearch("");
    select(null);
    navigateTo("/trash");
    setIsMobileNavOpen(false);
  }

  function clearFilterAndSearch() {
    setSearch("");
    if (!isTrashView) filterByTag(null);
    if (isNarrow) select(null);
    if (!isTrashView) {
      const folderId = activeFolderId ?? defaultFolder?.id;
      if (folderId) navigateTo(folderPath(folderId));
    }
  }

  function openNote(noteId: string) {
    if (noteId !== selectedId && !confirmLeaveEditor()) return;
    select(noteId);
    if (activeTagId) {
      navigateTo(tagPath(activeTagId, noteId));
    } else if (activeFolderId) {
      navigateTo(folderPath(activeFolderId, noteId));
    }
  }

  function closeNote() {
    if (!confirmLeaveEditor()) return;
    select(null);
    if (activeTagId) {
      navigateTo(tagPath(activeTagId));
    } else if (activeFolderId) {
      navigateTo(folderPath(activeFolderId));
    }
  }

  async function restoreTrashedNote(note: Note) {
    try {
      await restoreNote(note.id);
      toast({ body: `笔记“${note.title.trim() || "无标题"}”已恢复。` });
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "恢复笔记失败，请重试。", type: "error" });
    }
  }

  async function handleMoveNote(note: Note, folderId: string) {
    try {
      await moveNoteToFolder(note.id, folderId);
      if (selectedId === note.id) {
        select(null);
        navigateTo(folderPath(folderId));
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

  async function confirmDeleteTag() {
    if (!tagToDelete) return;
    setIsDeletingTag(true);
    try {
      await deleteTag(tagToDelete.id);
      if (selectedTagId === tagToDelete.id) filterByTag(null);
      toast({ body: `标签“${tagToDelete.name}”已删除。` });
      setTagToDelete(null);
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "删除标签失败，请重试。", type: "error" });
    } finally {
      setIsDeletingTag(false);
    }
  }

  function exportNote(note: Note) {
    try {
      exportNoteAsMarkdown(note);
      toast({ body: "已导出 Markdown 文件。" });
    } catch {
      toast({ body: "导出失败，请重试。", type: "error" });
    }
  }

  async function confirmDeleteNote() {
    if (!noteToDelete) return;
    setIsDeletingNote(true);
    try {
      await deleteNote(noteToDelete.id);
      if (selectedId === noteToDelete.id) select(null);
      toast({
        body: `笔记“${noteToDelete.title.trim() || "无标题"}”已移入回收站。`,
      });
      setNoteToDelete(null);
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "删除笔记失败，请重试。", type: "error" });
    } finally {
      setIsDeletingNote(false);
    }
  }

  async function confirmDeleteFolder() {
    if (!folderToDelete) return;
    setIsDeletingFolder(true);
    try {
      await deleteFolder(folderToDelete.id);
      if (selectedFolderId === folderToDelete.id && defaultFolder) {
        selectFolder(defaultFolder.id);
        navigateTo(folderPath(defaultFolder.id));
      }
      toast({
        body: `文件夹“${folderToDelete.name}”已删除，笔记已移至默认空间。`,
      });
      setFolderToDelete(null);
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "删除文件夹失败，请重试。", type: "error" });
    } finally {
      setIsDeletingFolder(false);
    }
  }

  async function confirmPermanentlyDeleteNote() {
    if (!noteToPurge) return;
    setIsPurgingNote(true);
    try {
      await permanentlyDeleteNote(noteToPurge.id);
      toast({
        body: `笔记“${noteToPurge.title.trim() || "无标题"}”已永久删除。`,
      });
      setNoteToPurge(null);
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "永久删除笔记失败，请重试。", type: "error" });
    } finally {
      setIsPurgingNote(false);
    }
  }

  async function confirmEmptyTrash() {
    setIsEmptyingTrash(true);
    try {
      await emptyTrash();
      setIsEmptyTrashOpen(false);
      toast({ body: "回收站中的笔记已永久删除。" });
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "清空回收站失败，请重试。", type: "error" });
    } finally {
      setIsEmptyingTrash(false);
    }
  }

  async function refreshAll() {
    try {
      await refreshWorkspace();
      setError(null);
      toast({ body: "已从服务器刷新。" });
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "刷新失败，请检查网络。", type: "error" });
    }
  }

  async function signOutNow() {
    if (
      useUi.getState().hasUnsavedChanges &&
      !window.confirm("当前笔记有未保存的修改，退出后将丢失。确定退出吗？")
    ) {
      return;
    }
    setIsSigningOut(true);
    try {
      await logout();
      router.replace("/login");
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "退出登录失败，请重试。", type: "error" });
    } finally {
      setIsSigningOut(false);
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

  if (!accountReady) {
    return (
      <Center axis="both" padding={6} minHeight="100dvh">
        <VStack gap={4} maxWidth="34rem" hAlign="stretch">
          {errorMessage ? (
            <>
              <Banner
                status="error"
                title="无法载入笔记"
                description={errorMessage}
              />
              <HStack gap={2} wrap="wrap">
                <Button
                  label="重新加载"
                  variant="primary"
                  onClick={() => {
                    setError(null);
                    setLoadAttempt((attempt) => attempt + 1);
                  }}
                />
                <Button
                  label="退出登录"
                  variant="secondary"
                  isLoading={isSigningOut}
                  onClick={() => void signOutNow()}
                />
              </HStack>
            </>
          ) : (
            <VStack gap={3} hAlign="center" paddingBlock={8}>
              <Spinner size="lg" label="正在载入笔记" />
              <Heading level={1}>正在载入你的笔记</Heading>
            </VStack>
          )}
        </VStack>
      </Center>
    );
  }

  const currentFolderName = isTrashView
    ? "回收站"
    : selectedTagName
      ? `标签：${selectedTagName}`
      : (folders.find((folder) => folder.id === activeFolderId)?.name ??
        "默认空间");

  const listPanel = (
    <NotesListPanel
      notes={notes}
      isLoading={isLoading}
      search={search}
      selectedId={selectedId}
      folders={folders}
      folderName={currentFolderName}
      isTrashView={isTrashView}
      selectedTagName={selectedTagName}
      isNarrow={isNarrow}
      onSearchChange={setSearch}
      onSelect={openNote}
      onCreate={() => void addNote()}
      onClearFilter={clearFilterAndSearch}
      onExport={exportNote}
      onDelete={(note) => setNoteToDelete(note)}
      onMoveNote={(note, folderId) =>
        void handleMoveNote(note, folderId)
      }
      onRestore={(note) => void restoreTrashedNote(note)}
      onPermanentlyDelete={(note) => setNoteToPurge(note)}
      onEmptyTrash={() => setIsEmptyTrashOpen(true)}
    />
  );

  const editor = selectedId ? (
    <NoteEditor
      key={selectedId}
      id={selectedId}
      accountId={accountId}
      onBack={isNarrow ? closeNote : undefined}
      onCreateTag={() => setTagDialog({ isOpen: true, tag: null })}
    />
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
          <HStack gap={2} wrap="wrap" hAlign="center">
            <Button
              label="新建笔记"
              variant="primary"
              onClick={() => void addNote()}
            />
            {(search.trim() || selectedTagName) && (
              <Button
                label="清除筛选"
                variant="ghost"
                onClick={clearFilterAndSearch}
              />
            )}
          </HStack>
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
            accountName={accountName}
            accountEmail={accountEmail}
            isNarrow={isNarrow}
            onRefresh={() => void refreshAll()}
            onSignOut={() => void signOutNow()}
          />
        }
        sideNav={
          <AppSideNav
            folders={folders}
            tags={tags}
            selectedFolderId={activeFolderId ?? ""}
            isTrashView={isTrashView}
            selectedTagId={activeTagId}
            folderCounts={stats.folderCounts}
            trashCount={stats.trashTotal}
            tagCounts={stats.tagCounts}
            onSelectFolder={handleSelectFolder}
            onShowTrash={handleShowTrash}
            onCreateFolder={() =>
              setFolderDialog({ isOpen: true, folder: null })
            }
            onRenameFolder={(folder) =>
              setFolderDialog({ isOpen: true, folder })
            }
            onDeleteFolder={setFolderToDelete}
            onFilter={handleFilter}
            onCreateTag={() => setTagDialog({ isOpen: true, tag: null })}
            onRenameTag={(tag) => setTagDialog({ isOpen: true, tag })}
            onDeleteTag={(tag) => setTagToDelete(tag)}
          />
        }
        mobileNav={{
          breakpoint: "lg",
          isOpen: isMobileNavOpen,
          onOpenChange: setIsMobileNavOpen,
        }}
      >
        {isNarrow ? (
          selectedId ? editor : listPanel
        ) : (
          <Layout
            height="fill"
            start={listPanel}
            content={
              <LayoutContent
                label="笔记编辑器"
                padding={0}
                isScrollable={false}
              >
                {editor}
              </LayoutContent>
            }
          />
        )}
      </AppShell>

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
          }
        }}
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
        isActionLoading={isDeletingNote}
        onAction={() => void confirmDeleteNote()}
      />

      <AlertDialog
        isOpen={folderToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setFolderToDelete(null);
        }}
        title={`删除文件夹“${folderToDelete?.name ?? ""}”？`}
        description="其中的笔记会移动到默认空间。此操作无法撤销。"
        actionLabel="删除文件夹"
        cancelLabel="保留文件夹"
        isActionLoading={isDeletingFolder}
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
        isActionLoading={isPurgingNote}
        onAction={() => void confirmPermanentlyDeleteNote()}
      />

      <AlertDialog
        isOpen={isEmptyTrashOpen}
        onOpenChange={setIsEmptyTrashOpen}
        title="清空回收站？"
        description="回收站中的所有笔记都会永久删除。此操作无法撤销。"
        actionLabel="清空回收站"
        cancelLabel="取消"
        isActionLoading={isEmptyingTrash}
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
        isActionLoading={isDeletingTag}
        onAction={() => void confirmDeleteTag()}
      />
    </>
  );
}

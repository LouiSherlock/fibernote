"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { AppShell } from "@astryxdesign/core/AppShell";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import {
  Layout,
  LayoutContent,
  LayoutFooter,
} from "@astryxdesign/core/Layout";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { useToast } from "@astryxdesign/core/Toast";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import {
  useFolders,
  useNotesQuery,
  useNoteStats,
  usePendingCount,
  useTags,
} from "@/hooks/use-notes";
import { useSync } from "@/hooks/use-sync";
import { clearDeviceId } from "@/lib/device";
import { exportNoteAsMarkdown } from "@/lib/export-note";
import {
  deleteFolder,
  ensureDefaultFolder,
  moveNoteToFolder,
} from "@/lib/folder-store";
import {
  localDb,
  type LocalFolder,
  type LocalNote,
  type LocalTag,
} from "@/lib/local-db";
import { logout } from "@/lib/logout";
import {
  createNote,
  deleteNote,
  emptyTrash,
  permanentlyDeleteNote,
  restoreNote,
} from "@/lib/note-store";
import { flushPendingSaves } from "@/lib/save-bus";
import { cancelScheduledSync, syncNow } from "@/lib/sync-engine";
import { deleteTag } from "@/lib/tag-store";
import { useSyncStatus, useUi } from "@/lib/ui-store";
import { AppSideNav } from "./app-side-nav";
import { AppTopNav } from "./app-top-nav";
import { FolderDialog } from "./folder-dialog";
import { NoteEditor } from "./note-editor";
import { NotesListPanel } from "./notes-list-panel";
import { TagDialog } from "./tag-dialog";

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : "操作失败，请重试。";
}

interface TagDialogState {
  isOpen: boolean;
  tag: LocalTag | null;
}

interface FolderDialogState {
  isOpen: boolean;
  folder: LocalFolder | null;
}

export function NotesWorkspace({
  accountId,
  accountName,
  accountEmail,
}: {
  accountId: string;
  accountName: string;
  accountEmail: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const isNarrow = useMediaQuery("(max-width: 767px)");

  const [accountReady, setAccountReady] = useState(false);
  const [bindAttempt, setBindAttempt] = useState(0);
  const [ownerConflict, setOwnerConflict] = useState<{ unsynced: number } | null>(
    null,
  );
  const switchResolution = useRef<((confirmed: boolean) => void) | null>(null);

  const [search, setSearch] = useState("");
  const [tagDialog, setTagDialog] = useState<TagDialogState>({
    isOpen: false,
    tag: null,
  });
  const [folderDialog, setFolderDialog] = useState<FolderDialogState>({
    isOpen: false,
    folder: null,
  });
  const [folderToDelete, setFolderToDelete] = useState<LocalFolder | null>(null);
  const [isDeletingFolder, setIsDeletingFolder] = useState(false);
  const [tagToDelete, setTagToDelete] = useState<LocalTag | null>(null);
  const [isDeletingTag, setIsDeletingTag] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<LocalNote | null>(null);
  const [isDeletingNote, setIsDeletingNote] = useState(false);
  const [noteToPurge, setNoteToPurge] = useState<LocalNote | null>(null);
  const [isPurgingNote, setIsPurgingNote] = useState(false);
  const [isEmptyTrashOpen, setIsEmptyTrashOpen] = useState(false);
  const [isEmptyingTrash, setIsEmptyingTrash] = useState(false);
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false);

  const [isSignOutOpen, setIsSignOutOpen] = useState(false);
  const [signOutPending, setSignOutPending] = useState(0);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const pendingSelection = useRef<string | null>(null);

  useSync(accountReady);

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

  const status = useSyncStatus((state) => state.status);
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
    activeFolderId,
    activeTagId,
    isTrashView,
  );
  const stats = useNoteStats();
  const pendingCount = usePendingCount();

  const selectedTagName =
    tags.find((tag) => tag.id === activeTagId)?.name ?? null;

  // Bind this browser profile to exactly one account. If another account left
  // unsynced work behind, ask before clearing it instead of using a blocking
  // native confirm while a server action is running.
  useEffect(() => {
    let cancelled = false;

    async function bindLocalData() {
      try {
        const owner = await localDb.meta.get("ownerId");
        if (owner && owner.value !== accountId) {
          const unsynced = await localDb.outbox.count();
          if (unsynced > 0) {
            const confirmed = await new Promise<boolean>((resolve) => {
              switchResolution.current = resolve;
              setOwnerConflict({ unsynced });
            });
            if (cancelled) return;
            if (!confirmed) {
              setError(
                "账号切换已取消。本机仍保留着上一个账号的数据，请退出登录后重新进入。",
              );
              return;
            }
          }

          await localDb.transaction(
            "rw",
            localDb.notes,
            localDb.tags,
            localDb.folders,
            localDb.outbox,
            localDb.meta,
            async () => {
              cancelScheduledSync();
              await localDb.notes.clear();
              await localDb.tags.clear();
              await localDb.folders.clear();
              await localDb.outbox.clear();
              await localDb.meta.clear();
              await localDb.meta.put({ key: "ownerId", value: accountId });
            },
          );
          clearDeviceId();
          pendingSelection.current = null;
          useUi.getState().reset();
          useSyncStatus.getState().set("idle");
          const defaultFolderId = await ensureDefaultFolder(accountId);
          useUi.getState().selectFolder(defaultFolderId);
          if (!cancelled) setAccountReady(true);
          return;
        }

        const defaultFolderId = await ensureDefaultFolder(accountId);
        if (!useUi.getState().selectedFolderId) {
          useUi.getState().selectFolder(defaultFolderId);
        }
        if (!cancelled) setAccountReady(true);
      } catch (error) {
        if (!cancelled) setError(messageFromError(error));
      }
    }

    void bindLocalData();
    return () => {
      cancelled = true;
      switchResolution.current?.(false);
      switchResolution.current = null;
    };
  }, [accountId, bindAttempt, setError]);

  useEffect(() => {
    if (!accountReady || isTrashView || !defaultFolder) return;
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

  function resolveOwnerConflict(confirmed: boolean) {
    const resolve = switchResolution.current;
    switchResolution.current = null;
    setOwnerConflict(null);
    resolve?.(confirmed);
  }

  async function addNote() {
    try {
      const targetFolderId = activeFolderId ?? defaultFolder?.id;
      if (!targetFolderId) throw new Error("正在准备默认空间，请稍后重试。");
      const id = await createNote(targetFolderId);
      // A new note starts empty, so clear the filters that would hide it.
      setSearch("");
      selectFolder(targetFolderId);
      pendingSelection.current = id;
      select(id);
      setError(null);
      setIsMobileNavOpen(false);
    } catch (error) {
      setError(messageFromError(error));
    }
  }

  function handleFilter(tagId: string | null) {
    filterByTag(tagId);
    if (isNarrow) select(null);
    setIsMobileNavOpen(false);
  }

  function handleSelectFolder(folderId: string) {
    selectFolder(folderId);
    setSearch("");
    if (isNarrow) select(null);
    setIsMobileNavOpen(false);
  }

  function handleShowTrash() {
    showTrash();
    setSearch("");
    select(null);
    setIsMobileNavOpen(false);
  }

  function clearFilterAndSearch() {
    setSearch("");
    if (!isTrashView) filterByTag(null);
    if (isNarrow) select(null);
  }

  async function restoreTrashedNote(note: LocalNote) {
    try {
      await restoreNote(note.id);
      toast({ body: `笔记“${note.title.trim() || "无标题"}”已恢复。` });
      setError(null);
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "恢复笔记失败，请重试。", type: "error" });
    }
  }

  async function handleMoveNote(note: LocalNote, folderId: string) {
    try {
      await moveNoteToFolder(note.id, folderId);
      if (selectedId === note.id) select(null);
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

  function exportNote(note: LocalNote) {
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

  async function handleSync() {
    await flushPendingSaves();
    const result = await syncNow();
    if (result === "idle") {
      toast({ body: "已保存并同步。" });
    } else if (result === "error") {
      toast({ body: "已保存在本机，但同步失败。", type: "error" });
    } else if (result === "offline") {
      toast({ body: "已保存在本机，当前离线。" });
    } else if (result === "syncing") {
      toast({ body: "另一个标签页正在同步，请稍候。" });
    }
  }

  async function signOutNow() {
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

  function requestSignOut() {
    void (async () => {
      const pending = await localDb.outbox.count();
      if (pending > 0) {
        setSignOutPending(pending);
        setIsSignOutOpen(true);
        return;
      }
      await signOutNow();
    })();
  }

  async function syncThenSignOut() {
    setIsSigningOut(true);
    try {
      await flushPendingSaves();
      await syncNow();
      const remaining = await localDb.outbox.count();
      if (remaining > 0) {
        setSignOutPending(remaining);
        toast({
          body: `仍有 ${remaining} 项修改未能同步，请联网后重试。`,
          type: "error",
        });
        return;
      }
      await logout();
      router.replace("/login");
    } catch (error) {
      setError(messageFromError(error));
      toast({ body: "同步或退出失败，请重试。", type: "error" });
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
  ) : status === "error" ? (
    <Banner
      status="warning"
      title="同步失败"
      description="改动仍保存在本机，会在网络恢复或下次同步时重试。"
      endContent={
        <Button
          label="重试"
          variant="secondary"
          size="sm"
          onClick={() => void handleSync()}
        />
      }
    />
  ) : undefined;

  const ownerConflictDialog = (
    <Dialog
      isOpen={ownerConflict !== null}
      onOpenChange={(open) => {
        if (!open) resolveOwnerConflict(false);
      }}
      purpose="required"
      width={460}
    >
      <Layout
        height="auto"
        header={
          <DialogHeader
            title="本机还留有其他账号的数据"
            subtitle="这些修改属于上一个登录的账号，继续前需要先处理。"
            onOpenChange={(open) => {
              if (!open) resolveOwnerConflict(false);
            }}
          />
        }
        content={
          <LayoutContent padding={5} isScrollable={false}>
            <VStack gap={3}>
              <Banner
                status="warning"
                title={`${ownerConflict?.unsynced ?? 0} 项修改尚未同步`}
                description="确认后会清空本机缓存，这些修改将无法恢复。服务器上已有的笔记不会受到影响。"
              />
              <Text type="supporting" size="sm">
                如果你仍需保留这些修改，请取消并回到原账号完成同步。
              </Text>
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter padding={5}>
            <HStack gap={2} hAlign="end" wrap="wrap">
              <Button
                label="取消"
                variant="ghost"
                onClick={() => resolveOwnerConflict(false)}
              />
              <Button
                label="清空并继续"
                variant="destructive"
                onClick={() => resolveOwnerConflict(true)}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );

  const signOutDialog = (
    <Dialog
      isOpen={isSignOutOpen}
      onOpenChange={setIsSignOutOpen}
      purpose="required"
      width={460}
    >
      <Layout
        height="auto"
        header={
          <DialogHeader
            title="还有修改未同步"
            subtitle={`${signOutPending} 项修改还没有上传到云端。`}
            onOpenChange={setIsSignOutOpen}
          />
        }
        content={
          <LayoutContent padding={5} isScrollable={false}>
            <Text type="body">
              立即同步可以保留这些修改；直接退出会清除本机缓存，未上传的内容将无法恢复。
            </Text>
          </LayoutContent>
        }
        footer={
          <LayoutFooter padding={5}>
            <HStack gap={2} hAlign="end" wrap="wrap">
              <Button
                label="取消"
                variant="ghost"
                isDisabled={isSigningOut}
                onClick={() => setIsSignOutOpen(false)}
              />
              <Button
                label="同步并退出"
                variant="secondary"
                isLoading={isSigningOut}
                onClick={() => void syncThenSignOut()}
              />
              <Button
                label="直接退出"
                variant="destructive"
                isDisabled={isSigningOut}
                onClick={() => void signOutNow()}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );

  if (!accountReady) {
    return (
      <>
        <Center axis="both" padding={6} minHeight="100dvh">
          <VStack gap={4} maxWidth="34rem" hAlign="stretch">
            {errorMessage ? (
              <>
                <Banner
                  status="error"
                  title="无法载入这个账号的笔记"
                  description={errorMessage}
                />
                <HStack gap={2} wrap="wrap">
                  <Button
                    label="重新检查"
                    variant="primary"
                    onClick={() => {
                      setError(null);
                      setAccountReady(false);
                      setBindAttempt((attempt) => attempt + 1);
                    }}
                  />
                  <Button
                    label="退出登录"
                    variant="secondary"
                    onClick={requestSignOut}
                  />
                </HStack>
              </>
            ) : (
              <VStack gap={3} hAlign="center" paddingBlock={8}>
                <Spinner size="lg" label="正在准备笔记空间" />
                <Heading level={1}>正在准备你的笔记空间</Heading>
                <Text type="supporting" justify="center">
                  正在隔离本机的账号数据，随后会自动同步云端笔记。
                </Text>
              </VStack>
            )}
          </VStack>
        </Center>
        {ownerConflictDialog}
        {signOutDialog}
      </>
    );
  }

  const currentFolderName =
    folders.find((folder) => folder.id === activeFolderId)?.name ?? "默认空间";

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
      onSelect={select}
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
      onBack={isNarrow ? () => select(null) : undefined}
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
              : "新建一篇笔记，或在左侧选择已有笔记。内容会先保存在本机，联网后再同步。"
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
            status={status}
            pendingCount={pendingCount}
            isNarrow={isNarrow}
            onSync={() => void handleSync()}
            onSignOut={requestSignOut}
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

      {signOutDialog}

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
        description="永久删除会同步到所有设备，笔记内容将无法恢复。"
        actionLabel="永久删除"
        cancelLabel="取消"
        isActionLoading={isPurgingNote}
        onAction={() => void confirmPermanentlyDeleteNote()}
      />

      <AlertDialog
        isOpen={isEmptyTrashOpen}
        onOpenChange={setIsEmptyTrashOpen}
        title="清空回收站？"
        description="回收站中的所有笔记都会永久删除，并同步到所有设备。此操作无法撤销。"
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

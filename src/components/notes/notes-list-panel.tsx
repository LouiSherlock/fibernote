"use client";

import {
  startTransition,
  useDeferredValue,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import {
  Layout,
  LayoutContent,
  LayoutFooter,
  LayoutHeader,
  LayoutPanel,
} from "@astryxdesign/core/Layout";
import type { ResizableRegion } from "@astryxdesign/core/Resizable";
import { List, ListItem } from "@astryxdesign/core/List";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import { NoteTimestamp } from "@/components/common/note-timestamp";
import { QueryErrorState } from "@/components/common/query-error-state";
import { VStack } from "@astryxdesign/core/VStack";
import { FileText, Folder as FolderIcon, Pin } from "lucide-react";
import type { Folder, NoteListItem as Note, Tag } from "@/lib/workspace-types";

const loadNoteMenu = () => import("@/components/notes/note-menu");

let noteMenuPreloaded = false;

function preloadNoteMenu() {
  if (noteMenuPreloaded) return;
  noteMenuPreloaded = true;
  void loadNoteMenu().catch(() => {
    noteMenuPreloaded = false;
  });
}

const NoteMenu = dynamic(loadNoteMenu, {
  ssr: false,
  loading: () => (
    <IconButton
      label="正在加载笔记菜单"
      tooltip="更多"
      size="sm"
      variant="ghost"
      icon={<Icon icon="moreHorizontal" />}
      isLoading
    />
  ),
});

interface NotesListPanelProps {
  notes: Note[];
  isLoading: boolean;
  isSearching?: boolean;
  error?: Error | null;
  isRetrying?: boolean;
  onRetry: () => void;
  search: string;
  selectedId: string | null;
  folders: Folder[];
  tags: Tag[];
  isTrashView: boolean;
  selectedTagName: string | null;
  activeScopeTitle?: string;
  isNarrow: boolean;
  resizable?: ResizableRegion;
  isBatchSelecting: boolean;
  batchSelectedIds: ReadonlySet<string>;
  batchSelectedCount: number;
  onSearchChange: (value: string) => void;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onRename: (note: Note) => void;
  onShare: (note: Note) => void;
  onToggleTag: (note: Note, tag: Tag) => void;
  onCreateTag: () => void;
  isCreating?: boolean;
  onClearFilter: () => void;
  onExport: (note: Note) => void;
  onExportWord: (note: Note) => void;
  onExportPdf: (note: Note) => void;
  onDelete: (note: Note) => void;
  onTogglePin: (note: Note) => void;
  onMoveNote: (note: Note, folderId: string) => void;
  onRestore: (note: Note) => void;
  onPermanentlyDelete: (note: Note) => void;
  onEmptyTrash: () => void;
  onStartBatchOperation: (note: Note) => void;
  onToggleBatchSelect: (note: Note) => void;
  onCancelBatchOperation: () => void;
  canBatchMove: boolean;
  onRequestBatchMove: () => void;
  onRequestBatchDelete: () => void;
}

interface NoteRowProps {
  note: Note;
  isTrashView: boolean;
  isCurrent: boolean;
  isBatchSelecting: boolean;
  isBatchSelected: boolean;
  isMenuOpen: boolean;
  menu: ReactNode;
  onSelect: (id: string) => void;
  onOpenMenu: (noteId: string) => void;
  onToggleBatchSelect: (note: Note) => void;
}

function NoteRow({
  note,
  isTrashView,
  isCurrent,
  isBatchSelecting,
  isBatchSelected,
  isMenuOpen,
  menu,
  onSelect,
  onOpenMenu,
  onToggleBatchSelect,
}: NoteRowProps) {
  const checkboxRef = useRef<HTMLInputElement>(null);
  const title = note.title.trim() || "无标题";
  const isSelectable = isBatchSelecting;

  return (
    <ListItem
      className="note-row"
      data-menu-open={isMenuOpen ? "true" : undefined}
      label={title}
      startContent={
        isSelectable ? (
          <CheckboxInput
            ref={checkboxRef}
            label={`选择笔记：${title}`}
            isLabelHidden
            size="sm"
            value={isBatchSelected}
            onChange={() => onToggleBatchSelect(note)}
          />
        ) : (
          <Icon icon={FileText} size="lg" color="secondary" />
        )
      }
      description={
        <HStack gap={1} vAlign="center">
          {!isTrashView && note.isPinned && (
            <>
              <Icon icon={Pin} size="xsm" color="accent" />
              <Text type="supporting" size="sm" color="accent">
                已置顶 ·
              </Text>
            </>
          )}
          <NoteTimestamp
            value={note.updatedAt}
            format="relative_short"
            dateOnlyAfterWindow
            type="supporting"
            size="sm"
            hasTooltip={false}
          />
        </HStack>
      }
      isSelected={isBatchSelecting ? isBatchSelected : isCurrent}
      align="center"
      interactiveRef={isSelectable ? checkboxRef : undefined}
      onClick={
        isTrashView || isBatchSelecting
          ? undefined
          : () => onSelect(note.id)
      }
      endContent={
        isBatchSelecting ? undefined : (
          <HStack className="note-row-end" hAlign="end" vAlign="center">
            <HStack
              className="note-row-actions"
              gap={1}
              onClick={(event) => event.stopPropagation()}
            >
              {isMenuOpen && menu ? (
                menu
              ) : (
                <IconButton
                  id={`note-menu-trigger-${note.id}`}
                  label={`更多笔记操作：${title}`}
                  tooltip="更多"
                  size="sm"
                  variant="ghost"
                  icon={<Icon icon="moreHorizontal" />}
                  onClick={() => onOpenMenu(note.id)}
                  onPointerEnter={preloadNoteMenu}
                  onFocus={preloadNoteMenu}
                  onTouchStart={preloadNoteMenu}
                />
              )}
            </HStack>
          </HStack>
        )
      }
    />
  );
}

export function NotesListPanel({
  notes,
  isLoading,
  isSearching = false,
  error,
  isRetrying = false,
  onRetry,
  search,
  selectedId,
  folders,
  tags,
  isTrashView,
  selectedTagName,
  activeScopeTitle,
  isNarrow,
  resizable,
  isBatchSelecting,
  batchSelectedIds,
  batchSelectedCount,
  onSearchChange,
  onSelect,
  onCreate,
  onRename,
  onShare,
  onToggleTag,
  onCreateTag,
  isCreating = false,
  onClearFilter,
  onExport,
  onExportWord,
  onExportPdf,
  onDelete,
  onTogglePin,
  onMoveNote,
  onRestore,
  onPermanentlyDelete,
  onEmptyTrash,
  onStartBatchOperation,
  onToggleBatchSelect,
  onCancelBatchOperation,
  canBatchMove,
  onRequestBatchMove,
  onRequestBatchDelete,
}: NotesListPanelProps) {
  const [inputValue, setInputValue] = useState(search);
  const [prevSearch, setPrevSearch] = useState(search);
  const [openMenuNoteId, setOpenMenuNoteId] = useState<string | null>(null);
  const [prevNotes, setPrevNotes] = useState(notes);
  if (search !== prevSearch) {
    setPrevSearch(search);
    setInputValue(search);
  }
  if (notes !== prevNotes) {
    setPrevNotes(notes);
    if (
      openMenuNoteId !== null &&
      !notes.some((note) => note.id === openMenuNoteId)
    ) {
      setOpenMenuNoteId(null);
    }
  }
  if (isBatchSelecting && openMenuNoteId !== null) {
    setOpenMenuNoteId(null);
  }

  const deferredSearch = useDeferredValue(search);
  const deferredNotes = useDeferredValue(notes);
  const hasSearch = deferredSearch.trim().length > 0;
  const isGroupedSearch = hasSearch && !isTrashView;

  const handleSearchChange = (nextValue: string) => {
    setOpenMenuNoteId(null);
    setInputValue(nextValue);
    startTransition(() => {
      onSearchChange(nextValue);
    });
  };

  const handleMenuClose = (noteId: string) => {
    setOpenMenuNoteId(null);
    requestAnimationFrame(() => {
      const active = document.activeElement;
      const hasOpenDialog = Array.from(
        document.querySelectorAll('[role="dialog"], [role="alertdialog"]'),
      ).some(
        (element) =>
          element instanceof HTMLElement && element.offsetParent !== null,
      );
      if (
        (active == null || active === document.body) &&
        !hasOpenDialog
      ) {
        document.getElementById(`note-menu-trigger-${noteId}`)?.focus();
      }
    });
  };

  const groupedNotes = useMemo(() => {
    if (!isGroupedSearch) return [];
    const byFolder = new Map<string, Note[]>();

    for (const note of deferredNotes) {
      const bucket = byFolder.get(note.folderId);
      if (bucket) {
        bucket.push(note);
      } else {
        byFolder.set(note.folderId, [note]);
      }
    }

    return folders
      .map((folder) => ({
        id: folder.id,
        name: folder.name,
        notes: byFolder.get(folder.id) ?? [],
      }))
      .filter((group) => group.notes.length > 0);
  }, [deferredNotes, folders, isGroupedSearch]);

  const renderNoteItem = (note: Note) => {
    const isMenuOpen = openMenuNoteId === note.id;
    return (
      <NoteRow
        key={note.id}
        note={note}
        isTrashView={isTrashView}
        isCurrent={note.id === selectedId}
        isBatchSelecting={isBatchSelecting}
        isBatchSelected={batchSelectedIds.has(note.id)}
        isMenuOpen={isMenuOpen}
        menu={
          isMenuOpen ? (
            <NoteMenu
              note={note}
              isTrashView={isTrashView}
              folders={folders}
              tags={tags}
              onClose={() => handleMenuClose(note.id)}
              onRename={onRename}
              onShare={onShare}
              onToggleTag={onToggleTag}
              onCreateTag={onCreateTag}
              onExport={onExport}
              onExportWord={onExportWord}
              onExportPdf={onExportPdf}
              onDelete={onDelete}
              onTogglePin={onTogglePin}
              onMoveNote={onMoveNote}
              onRestore={onRestore}
              onPermanentlyDelete={onPermanentlyDelete}
              onStartBatchOperation={onStartBatchOperation}
            />
          ) : null
        }
        onOpenMenu={setOpenMenuNoteId}
        onSelect={onSelect}
        onToggleBatchSelect={onToggleBatchSelect}
      />
    );
  };

  const layout = (
    <Layout
      height="fill"
      header={
        <LayoutHeader padding={3} hasDivider>
          <VStack gap={3}>
            {isTrashView ? (
              <HStack hAlign="between" vAlign="center" gap={2}>
                <HStack gap={2} vAlign="center">
                  <Heading level={2}>回收站</Heading>
                  {notes.length > 0 && <Badge label={notes.length} />}
                </HStack>
                {notes.length > 0 && (
                  <Button
                    label="清空回收站"
                    variant="destructive"
                    size="sm"
                    onClick={onEmptyTrash}
                  />
                )}
              </HStack>
            ) : isNarrow && activeScopeTitle ? (
              <HStack hAlign="between" vAlign="center" gap={2}>
                <Heading level={2}>{activeScopeTitle}</Heading>
                {notes.length > 0 && <Badge label={notes.length} />}
              </HStack>
            ) : null}

            <TextInput
              label="搜索笔记"
              isLabelHidden
              type="search"
              enterKeyHint="search"
              value={inputValue}
              onChange={handleSearchChange}
              placeholder="全站搜索标题或正文"
              startIcon="search"
              hasClear
              isLoading={isSearching}
            />

            {selectedTagName && !hasSearch && (
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Text type="supporting" size="sm">
                  正在查看标签
                </Text>
                <Token
                  label={selectedTagName}
                  size="md"
                  style={{
                    paddingInline: "var(--spacing-3)",
                    borderRadius: "var(--radius-full)",
                    fontSize: "var(--font-size-base)",
                    backgroundColor: "var(--color-accent)",
                    color: "var(--color-on-accent)",
                  }}
                />
                <Button
                  label="清除筛选"
                  variant="ghost"
                  size="sm"
                  onClick={onClearFilter}
                />
              </HStack>
            )}
          </VStack>
        </LayoutHeader>
      }
      content={
        <LayoutContent padding={2} label="笔记">
            {isLoading ? (
            <VStack gap={2} padding={2}>
              <Skeleton height={48} radius={2} />
              <Skeleton height={48} radius={2} index={1} />
              <Skeleton height={48} radius={2} index={2} />
            </VStack>
          ) : error ? (
            <VStack padding={2}>
              <QueryErrorState
                isCompact
                headingLevel={3}
                title={isTrashView ? "回收站加载失败" : "笔记列表加载失败"}
                error={error}
                fallbackDescription="无法加载笔记，请检查网络后重试。"
                isRetrying={isRetrying}
                onRetry={onRetry}
              />
            </VStack>
          ) : deferredNotes.length === 0 ? (
            <VStack padding={2}>
              {hasSearch ? (
                <EmptyState
                  isCompact
                  headingLevel={3}
                  title="没有找到相关笔记"
                  description="换个关键词试试，或清空搜索查看全部笔记。"
                  actions={
                    <Button
                      label="清空搜索"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleSearchChange("")}
                    />
                  }
                />
              ) : selectedTagName ? (
                <EmptyState
                  isCompact
                  headingLevel={3}
                  title="这个标签还没有笔记"
                  description="新建一篇笔记，或从其他笔记里添加这个标签。"
                  actions={
                    <HStack gap={2} wrap="wrap" hAlign="center">
                      <Button
                        label="新建笔记"
                        variant="primary"
                        size="sm"
                        isLoading={isCreating}
                        isDisabled={isCreating}
                        onClick={onCreate}
                      />
                      <Button
                        label="查看全部"
                        variant="ghost"
                        size="sm"
                        onClick={onClearFilter}
                      />
                    </HStack>
                  }
                />
              ) : isTrashView ? (
                <EmptyState
                  isCompact
                  headingLevel={3}
                  title="回收站是空的"
                  description="删除的笔记会暂存在这里，你可以恢复或永久删除。"
                />
              ) : (
                <EmptyState
                  isCompact
                  headingLevel={3}
                  title="还没有笔记"
                  description="记录第一条想法，内容会先保存在本机。"
                  actions={
                    <Button
                      label="新建笔记"
                      variant="primary"
                      size="sm"
                      isLoading={isCreating}
                      isDisabled={isCreating}
                      onClick={onCreate}
                    />
                  }
                />
              )}
            </VStack>
          ) : isGroupedSearch ? (
            <VStack gap={2}>
              {groupedNotes.map((group) => (
                <VStack key={group.id} gap={1}>
                  <HStack
                    gap={2}
                    vAlign="center"
                    paddingBlock={1}
                    paddingInline={2}
                  >
                    <Icon icon={FolderIcon} size="sm" color="secondary" />
                    <Text
                      type="supporting"
                      size="sm"
                      weight="medium"
                      maxLines={1}
                    >
                      {group.name}
                    </Text>
                    <Badge label={group.notes.length} />
                  </HStack>
                  <VStack
                    className="search-tree-children"
                    paddingInlineStart={2}
                  >
                    <List>
                      {group.notes.map((note) => renderNoteItem(note))}
                    </List>
                  </VStack>
                </VStack>
              ))}
            </VStack>
          ) : (
            <List>
              {deferredNotes.map((note) => renderNoteItem(note))}
            </List>
          )}
          </LayoutContent>
      }
      footer={
        isBatchSelecting ? (
          <LayoutFooter padding={3} hasDivider>
            <VStack gap={2}>
              <Grid columns={2} gap={2}>
                <Button
                  label="批量移动"
                  variant="secondary"
                  width="100%"
                  isDisabled={batchSelectedCount === 0 || !canBatchMove}
                  onClick={onRequestBatchMove}
                />
                <Button
                  label="批量删除"
                  variant="destructive"
                  width="100%"
                  isDisabled={batchSelectedCount === 0}
                  onClick={onRequestBatchDelete}
                />
              </Grid>
              <Button
                label="取消"
                variant="ghost"
                width="100%"
                onClick={onCancelBatchOperation}
              />
            </VStack>
          </LayoutFooter>
        ) : undefined
      }
    />
  );

  if (isNarrow) return layout;

  if (resizable) {
    return (
      <LayoutPanel
        resizable={resizable}
        hasDivider={false}
        padding={0}
        label="笔记列表"
      >
        {layout}
      </LayoutPanel>
    );
  }

  return (
    <LayoutPanel width={272} hasDivider padding={0} label="笔记列表">
      {layout}
    </LayoutPanel>
  );
}

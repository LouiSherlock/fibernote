"use client";

import {
  startTransition,
  useDeferredValue,
  useMemo,
  useRef,
  useState,
} from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Icon } from "@astryxdesign/core/Icon";
import {
  Layout,
  LayoutContent,
  LayoutFooter,
  LayoutHeader,
  LayoutPanel,
} from "@astryxdesign/core/Layout";
import type { ResizableRegion } from "@astryxdesign/core/Resizable";
import { List, ListItem } from "@astryxdesign/core/List";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Token } from "@astryxdesign/core/Token";
import { NoteTimestamp } from "@/components/common/note-timestamp";
import { VStack } from "@astryxdesign/core/VStack";
import {
  Download,
  FileDown,
  FileText,
  FileType,
  Folder as FolderIcon,
  FolderInput,
  ListChecks,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Share2,
  Tag as TagIcon,
  Tags,
  Trash2,
  Users,
} from "lucide-react";
import type { Folder, NoteListItem as Note, Tag } from "@/lib/workspace-types";

interface NotesListPanelProps {
  notes: Note[];
  isLoading: boolean;
  isSearching?: boolean;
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
  folders: Folder[];
  tags: Tag[];
  onSelect: (id: string) => void;
  onRename: (note: Note) => void;
  onShare: (note: Note) => void;
  onToggleTag: (note: Note, tag: Tag) => void;
  onCreateTag: () => void;
  onExport: (note: Note) => void;
  onExportWord: (note: Note) => void;
  onExportPdf: (note: Note) => void;
  onDelete: (note: Note) => void;
  onTogglePin: (note: Note) => void;
  onMoveNote: (note: Note, folderId: string) => void;
  onRestore: (note: Note) => void;
  onPermanentlyDelete: (note: Note) => void;
  onStartBatchOperation: (note: Note) => void;
  onToggleBatchSelect: (note: Note) => void;
}

function NoteRow({
  note,
  isTrashView,
  isCurrent,
  isBatchSelecting,
  isBatchSelected,
  folders,
  tags,
  onSelect,
  onRename,
  onShare,
  onToggleTag,
  onCreateTag,
  onExport,
  onExportWord,
  onExportPdf,
  onDelete,
  onTogglePin,
  onMoveNote,
  onRestore,
  onPermanentlyDelete,
  onStartBatchOperation,
  onToggleBatchSelect,
}: NoteRowProps) {
  const checkboxRef = useRef<HTMLInputElement>(null);
  const title = note.title.trim() || "无标题";
  const isOwnerNote = !note.accessRole || note.accessRole === "owner";
  const isSelectable = isBatchSelecting && isOwnerNote;
  const tagMenuItems = tags.length > 0
    ? [
        ...tags.map((tag) => ({
          id: tag.id,
          label: tag.name,
          icon: note.tagIds.includes(tag.id) ? (
            <Icon icon="check" color="accent" size="sm" />
          ) : (
            <Icon icon={TagIcon} color="secondary" size="sm" />
          ),
          onClick: () => onToggleTag(note, tag),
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
      ];

  return (
    <ListItem
      className="note-row"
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
          {!isOwnerNote && (
            <Text type="supporting" size="sm">
              共享 ·
            </Text>
          )}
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
              <DropdownMenu
                button={{
                  label: `更多笔记操作：${title}`,
                  tooltip: "更多",
                  size: "sm",
                  variant: "ghost",
                  isIconOnly: true,
                  icon: <Icon icon="moreHorizontal" />,
                }}
                menuMaxHeight={800}
                presentation="adaptive"
                items={
                  isTrashView
                    ? [
                        ...(isOwnerNote
                          ? [
                              {
                                label: "恢复笔记",
                                icon: RotateCcw,
                                onClick: () => onRestore(note),
                              },
                              {
                                label: "永久删除",
                                icon: Trash2,
                                variant: "destructive" as const,
                                onClick: () => onPermanentlyDelete(note),
                              },
                              { type: "divider" as const },
                            ]
                          : []),
                        {
                          label: "导出",
                          icon: Download,
                          items: [
                            {
                              label: "Markdown",
                              icon: Download,
                              onClick: () => onExport(note),
                            },
                            {
                              label: "Word",
                              icon: FileType,
                              onClick: () => onExportWord(note),
                            },
                            {
                              label: "PDF",
                              icon: FileDown,
                              onClick: () => onExportPdf(note),
                            },
                          ],
                        },
                      ]
                    : [
                        ...(isOwnerNote
                          ? [
                              {
                                label: note.isPinned ? "取消置顶" : "置顶",
                                icon: note.isPinned ? PinOff : Pin,
                                onClick: () => onTogglePin(note),
                              },
                              {
                                label: "重命名",
                                icon: Pencil,
                                onClick: () => onRename(note),
                              },
                              {
                                label: "移动到文件夹",
                                icon: FolderInput,
                                items:
                                  folders.filter(
                                    (folder) => folder.id !== note.folderId,
                                  ).length > 0
                                    ? folders
                                        .filter(
                                          (folder) =>
                                            folder.id !== note.folderId,
                                        )
                                        .map((folder) => ({
                                          label: folder.name,
                                          icon: FolderIcon,
                                          onClick: () =>
                                            onMoveNote(note, folder.id),
                                        }))
                                    : [
                                        {
                                          label: "没有其他文件夹",
                                          icon: FolderIcon,
                                          isDisabled: true,
                                        },
                                      ],
                              },
                              {
                                label: "标记标签",
                                icon: Tags,
                                items: tagMenuItems,
                              },
                              { type: "divider" as const },
                            ]
                          : []),
                        {
                          label: "导出",
                          icon: Download,
                          items: [
                            {
                              label: "Markdown",
                              icon: Download,
                              onClick: () => onExport(note),
                            },
                            {
                              label: "Word",
                              icon: FileType,
                              onClick: () => onExportWord(note),
                            },
                            {
                              label: "PDF",
                              icon: FileDown,
                              onClick: () => onExportPdf(note),
                            },
                          ],
                        },
                        { type: "divider" as const },
                        ...(isOwnerNote
                          ? [
                              {
                                label: "分享",
                                icon: Share2,
                                onClick: () => onShare(note),
                              },
                              {
                                label: "移入回收站",
                                icon: Trash2,
                                variant: "destructive" as const,
                                onClick: () => onDelete(note),
                              },
                              { type: "divider" as const },
                              {
                                label: "批量操作",
                                icon: ListChecks,
                                onClick: () => onStartBatchOperation(note),
                              },
                            ]
                          : [
                              {
                                label: "共享笔记",
                                icon: Users,
                                isDisabled: true,
                              },
                            ]),
                      ]
                }
              />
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
  if (search !== prevSearch) {
    setPrevSearch(search);
    setInputValue(search);
  }

  const deferredSearch = useDeferredValue(search);
  const deferredNotes = useDeferredValue(notes);
  const hasSearch = deferredSearch.trim().length > 0;
  const isGroupedSearch = hasSearch && !isTrashView;

  const handleSearchChange = (nextValue: string) => {
    setInputValue(nextValue);
    startTransition(() => {
      onSearchChange(nextValue);
    });
  };

  const groupedNotes = useMemo(() => {
    if (!isGroupedSearch) return [];
    const byFolder = new Map<string, Note[]>();
    const otherNotes: Note[] = [];
    const folderIds = new Set(folders.map((folder) => folder.id));

    for (const note of deferredNotes) {
      if (folderIds.has(note.folderId)) {
        const bucket = byFolder.get(note.folderId);
        if (bucket) {
          bucket.push(note);
        } else {
          byFolder.set(note.folderId, [note]);
        }
      } else {
        otherNotes.push(note);
      }
    }

    const groups = folders
      .map((folder) => ({
        id: folder.id,
        name: folder.name,
        isShared: false,
        notes: byFolder.get(folder.id) ?? [],
      }))
      .filter((group) => group.notes.length > 0);

    if (otherNotes.length > 0) {
      groups.push({
        id: "__shared__",
        name: "共享笔记",
        isShared: true,
        notes: otherNotes,
      });
    }

    return groups;
  }, [deferredNotes, folders, isGroupedSearch]);

  const renderNoteItem = (note: Note) => (
    <NoteRow
      key={note.id}
      note={note}
      isTrashView={isTrashView}
      isCurrent={note.id === selectedId}
      isBatchSelecting={isBatchSelecting}
      isBatchSelected={batchSelectedIds.has(note.id)}
      folders={folders}
      tags={tags}
      onSelect={onSelect}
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
      onToggleBatchSelect={onToggleBatchSelect}
    />
  );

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
                    <Icon
                      icon={group.isShared ? Users : FolderIcon}
                      size="sm"
                      color="secondary"
                    />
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
                    <List density="compact">
                      {group.notes.map((note) => renderNoteItem(note))}
                    </List>
                  </VStack>
                </VStack>
              ))}
            </VStack>
          ) : (
            <List density="compact">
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

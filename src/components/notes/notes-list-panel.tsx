"use client";

import { startTransition, useDeferredValue, useMemo, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { ContextMenu } from "@astryxdesign/core/ContextMenu";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Layout, LayoutContent, LayoutFooter, LayoutHeader, LayoutPanel } from "@astryxdesign/core/Layout";
import type { ResizableRegion } from "@astryxdesign/core/Resizable";
import { List, ListItem } from "@astryxdesign/core/List";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Timestamp } from "@astryxdesign/core/Timestamp";
import { VStack } from "@astryxdesign/core/VStack";
import { FileText, Folder as FolderIcon, Plus, Users } from "lucide-react";
import type { Folder, NoteListItem as Note } from "@/lib/workspace-types";

interface NotesListPanelProps {
  notes: Note[];
  isLoading: boolean;
  isSearching?: boolean;
  search: string;
  selectedId: string | null;
  folders: Folder[];
  isTrashView: boolean;
  selectedTagName: string | null;
  activeScopeTitle?: string;
  isNarrow: boolean;
  resizable?: ResizableRegion;
  onSearchChange: (value: string) => void;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onImport: () => void;
  onRename: (note: Note) => void;
  onShare: (note: Note) => void;
  isCreating?: boolean;
  isImporting?: boolean;
  onClearFilter: () => void;
  onExport: (note: Note) => void;
  onExportPdf: (note: Note) => void;
  onDelete: (note: Note) => void;
  onMoveNote: (note: Note, folderId: string) => void;
  onRestore: (note: Note) => void;
  onPermanentlyDelete: (note: Note) => void;
  onEmptyTrash: () => void;
}

export function NotesListPanel({
  notes,
  isLoading,
  isSearching = false,
  search,
  selectedId,
  folders,
  isTrashView,
  selectedTagName,
  activeScopeTitle,
  isNarrow,
  resizable,
  onSearchChange,
  onSelect,
  onCreate,
  onImport,
  onRename,
  onShare,
  isCreating = false,
  isImporting = false,
  onClearFilter,
  onExport,
  onExportPdf,
  onDelete,
  onMoveNote,
  onRestore,
  onPermanentlyDelete,
  onEmptyTrash,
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
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [contextNote, setContextNote] = useState<Note | null>(null);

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

  const contextItems = contextNote
    ? isTrashView
      ? [
          {
            label: "恢复笔记",
            onClick: () => onRestore(contextNote),
          },
          {
            label: "永久删除",
            variant: "destructive" as const,
            onClick: () => onPermanentlyDelete(contextNote),
          },
          { type: "divider" as const },
          {
            label: "导出 Markdown",
            onClick: () => onExport(contextNote),
          },
          {
            label: "导出 PDF",
            onClick: () => onExportPdf(contextNote),
          },
        ]
      : [
          ...(contextNote.accessRole === "owner"
            ? [
                {
                  label: "删除",
                  variant: "destructive" as const,
                  onClick: () => onDelete(contextNote),
                },
                {
                  label: "重命名",
                  onClick: () => onRename(contextNote),
                },
                {
                  label: "移动到",
                  items:
                    folders.filter(
                      (folder) => folder.id !== contextNote.folderId,
                    ).length > 0
                      ? folders
                          .filter(
                            (folder) => folder.id !== contextNote.folderId,
                          )
                          .map((folder) => ({
                            label: folder.name,
                            onClick: () => onMoveNote(contextNote, folder.id),
                          }))
                      : [{ label: "没有其他文件夹", isDisabled: true }],
                },
              ]
            : []),
          {
            label: "导出 Markdown",
            onClick: () => onExport(contextNote),
          },
          {
            label: "导出 PDF",
            onClick: () => onExportPdf(contextNote),
          },
          ...(contextNote.accessRole === "owner"
            ? [
                {
                  label: "分享",
                  onClick: () => onShare(contextNote),
                },
              ]
            : []),
        ]
    : [
        {
          label: "新建笔记",
          onClick: onCreate,
          isDisabled: isCreating || isTrashView,
        },
        {
          label: "导入 Markdown",
          onClick: onImport,
          isDisabled: isImporting || isTrashView,
        },
      ];

  const renderNoteItem = (note: Note) => {
    const isOwnerNote = !note.accessRole || note.accessRole === "owner";
    return (
      <ListItem
        key={note.id}
        className="note-row"
        data-menu-open={openMenuId === note.id ? "true" : "false"}
        label={note.title.trim() || "无标题"}
        startContent={<Icon icon={FileText} size="sm" color="secondary" />}
        description={
          <HStack gap={1} vAlign="center">
            {!isOwnerNote && (
              <Text type="supporting" size="sm">
                共享 ·
              </Text>
            )}
            <Timestamp
              value={note.updatedAt}
              format="relative_short"
              type="supporting"
              size="sm"
              hasTooltip={false}
            />
          </HStack>
        }
        isSelected={note.id === selectedId}
        align="start"
        onClick={isTrashView ? undefined : () => onSelect(note.id)}
        onContextMenu={() => setContextNote(note)}
        endContent={
          <HStack className="note-row-end" hAlign="end" vAlign="center">
            <HStack
              className="note-row-actions"
              gap={1}
              onClick={(event) => event.stopPropagation()}
            >
              <DropdownMenu
                button={{
                  label: `更多笔记操作：${note.title.trim() || "无标题"}`,
                  size: "sm",
                  variant: "ghost",
                  isIconOnly: true,
                  icon: <Icon icon="moreHorizontal" />,
                }}
                presentation="adaptive"
                onOpenChange={(open) => setOpenMenuId(open ? note.id : null)}
                items={[
                  ...(!isTrashView && isOwnerNote
                    ? [
                        {
                          label: "移动到文件夹",
                          items:
                            folders.filter(
                              (folder) => folder.id !== note.folderId,
                            ).length > 0
                              ? folders
                                  .filter(
                                    (folder) => folder.id !== note.folderId,
                                  )
                                  .map((folder) => ({
                                    label: folder.name,
                                    onClick: () => onMoveNote(note, folder.id),
                                  }))
                              : [
                                  {
                                    label: "没有其他文件夹",
                                    isDisabled: true,
                                  },
                                ],
                        },
                        { type: "divider" as const },
                      ]
                    : []),
                  {
                    label: "导出 Markdown",
                    onClick: () => onExport(note),
                  },
                  {
                    label: "导出 PDF",
                    onClick: () => onExportPdf(note),
                  },
                  ...(isOwnerNote
                    ? [
                        { type: "divider" as const },
                        ...(isTrashView
                          ? [
                              {
                                label: "恢复笔记",
                                onClick: () => onRestore(note),
                              },
                              {
                                label: "永久删除",
                                variant: "destructive" as const,
                                onClick: () => onPermanentlyDelete(note),
                              },
                            ]
                          : [
                              {
                                label: "移入回收站",
                                variant: "destructive" as const,
                                onClick: () => onDelete(note),
                              },
                            ]),
                      ]
                    : [
                        {
                          label: "共享笔记",
                          isDisabled: true,
                        },
                      ]),
                ]}
              />
            </HStack>
          </HStack>
        }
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
                <Badge label={selectedTagName} variant="info" />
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
      footer={
        !isTrashView && (
          <LayoutFooter padding={3}>
            <HStack
              className="floating-action-footer"
              hAlign="end"
              vAlign="center"
            >
              <IconButton
                label="新建笔记"
                tooltip="新建笔记"
                icon={<Icon icon={Plus} color="inherit" />}
                variant="ghost"
                size="lg"
                elevation="low"
                isLoading={isCreating}
                isDisabled={isCreating}
                onClick={onCreate}
              />
            </HStack>
          </LayoutFooter>
        )
      }
      content={
        <ContextMenu
          label={
            contextNote
              ? `笔记操作 ${contextNote.title.trim() || "无标题"}`
              : "笔记区域操作"
          }
          items={contextItems}
          onOpenChange={(isOpen) => {
            if (!isOpen) setContextNote(null);
          }}
        >
          <LayoutContent
            padding={2}
            label="笔记"
            onContextMenu={(event) => {
              if (
                !(event.target instanceof Element) ||
                !event.target.closest(".note-row")
              ) {
                setContextNote(null);
              }
            }}
          >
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
        </ContextMenu>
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

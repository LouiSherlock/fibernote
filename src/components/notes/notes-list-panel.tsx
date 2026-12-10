"use client";

import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import {
  Layout,
  LayoutContent,
  LayoutHeader,
  LayoutPanel,
} from "@astryxdesign/core/Layout";
import { List, ListItem } from "@astryxdesign/core/List";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Timestamp } from "@astryxdesign/core/Timestamp";
import { VStack } from "@astryxdesign/core/VStack";
import type { LocalFolder, LocalNote } from "@/lib/local-db";

function excerpt(note: LocalNote) {
  const plain = note.content
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/[#>*_~`[\]()!-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const value = plain || "空白笔记";
  return value.length > 120 ? `${value.slice(0, 120)}…` : value;
}

interface NotesListPanelProps {
  notes: LocalNote[];
  isLoading: boolean;
  search: string;
  selectedId: string | null;
  folders: LocalFolder[];
  folderName: string;
  isTrashView: boolean;
  selectedTagName: string | null;
  isNarrow: boolean;
  onSearchChange: (value: string) => void;
  onSelect: (id: string) => void;
  onCreate: () => void;
  onClearFilter: () => void;
  onExport: (note: LocalNote) => void;
  onDelete: (note: LocalNote) => void;
  onMoveNote: (note: LocalNote, folderId: string) => void;
  onRestore: (note: LocalNote) => void;
  onPermanentlyDelete: (note: LocalNote) => void;
  onEmptyTrash: () => void;
}

export function NotesListPanel({
  notes,
  isLoading,
  search,
  selectedId,
  folders,
  folderName,
  isTrashView,
  selectedTagName,
  isNarrow,
  onSearchChange,
  onSelect,
  onCreate,
  onClearFilter,
  onExport,
  onDelete,
  onMoveNote,
  onRestore,
  onPermanentlyDelete,
  onEmptyTrash,
}: NotesListPanelProps) {
  const hasSearch = search.trim().length > 0;
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const layout = (
    <Layout
      height="fill"
      header={
        <LayoutHeader padding={4} hasDivider>
          <VStack gap={3}>
            <HStack hAlign="between" vAlign="center" gap={2}>
              <HStack gap={2} vAlign="center">
                <Heading level={2}>
                  {isTrashView ? "回收站" : folderName}
                </Heading>
                {notes.length > 0 && <Badge label={notes.length} />}
              </HStack>
              {isTrashView ? (
                notes.length > 0 && (
                  <Button
                    label="清空回收站"
                    variant="destructive"
                    size="sm"
                    onClick={onEmptyTrash}
                  />
                )
              ) : (
                <Button
                  label="新建"
                  variant="primary"
                  size="sm"
                  onClick={onCreate}
                />
              )}
            </HStack>

            <TextInput
              label="搜索笔记"
              isLabelHidden
              type="search"
              value={search}
              onChange={onSearchChange}
              placeholder="搜索标题或正文"
              startIcon="search"
              hasClear
              isDisabled={isLoading}
            />

            {selectedTagName && (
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
      content={
        <LayoutContent padding={2} label="笔记">
          {isLoading ? (
            <VStack gap={2} padding={2}>
              <Skeleton height={48} radius={2} />
              <Skeleton height={48} radius={2} index={1} />
              <Skeleton height={48} radius={2} index={2} />
            </VStack>
          ) : notes.length === 0 ? (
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
                      onClick={() => onSearchChange("")}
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
                      onClick={onCreate}
                    />
                  }
                />
              )}
            </VStack>
          ) : (
            <List density="compact">
              {notes.map((note) => {
                const isOwnerNote =
                  !note.accessRole || note.accessRole === "owner";
                return (
                <ListItem
                  key={note.id}
                  className={
                    isNarrow ? "note-row note-row-touch" : "note-row"
                  }
                  data-menu-open={
                    openMenuId === note.id ? "true" : "false"
                  }
                  label={note.title.trim() || "无标题"}
                  description={
                    isOwnerNote ? excerpt(note) : `共享 · ${excerpt(note)}`
                  }
                  isSelected={note.id === selectedId}
                  align="start"
                  onClick={isTrashView ? undefined : () => onSelect(note.id)}
                  endContent={
                    <HStack className="note-row-end" gap={1} vAlign="center">
                      <HStack className="note-row-time">
                        <Timestamp
                          value={note.updatedAt}
                          format="relative_short"
                          type="supporting"
                          size="sm"
                        />
                      </HStack>
                      <HStack
                        className="note-row-actions"
                        gap={1}
                        onClick={(event) => event.stopPropagation()}
                      >
                        <MoreMenu
                          label={`更多笔记操作：${note.title.trim() || "无标题"}`}
                          size="sm"
                          variant="ghost"
                          presentation="adaptive"
                          onOpenChange={(open) =>
                            setOpenMenuId(open ? note.id : null)
                          }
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
                                              (folder) =>
                                                folder.id !== note.folderId,
                                            )
                                            .map((folder) => ({
                                              label: folder.name,
                                              onClick: () =>
                                                onMoveNote(note, folder.id),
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
                                          onClick: () =>
                                            onPermanentlyDelete(note),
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
              })}
            </List>
          )}
        </LayoutContent>
      }
    />
  );

  if (isNarrow) return layout;

  return (
    <LayoutPanel width={320} hasDivider padding={0} label="笔记列表">
      {layout}
    </LayoutPanel>
  );
}

"use client";

import { startTransition, useDeferredValue, useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Button } from "@astryxdesign/core/Button";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { HStack } from "@astryxdesign/core/HStack";
import { Heading } from "@astryxdesign/core/Heading";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Timestamp } from "@astryxdesign/core/Timestamp";
import { VStack } from "@astryxdesign/core/VStack";
import { FileText } from "lucide-react";
import type { NoteListItem } from "@/lib/workspace-types";

interface TrashBinSheetProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  notes: NoteListItem[];
  isLoading: boolean;
  isSearching?: boolean;
  search: string;
  onSearchChange: (search: string) => void;
  isEmptying: boolean;
  onEmptyTrash: () => void;
  onRestore: (note: NoteListItem) => void;
  onExport: (note: NoteListItem) => void;
  onExportPdf: (note: NoteListItem) => void;
  onPermanentlyDelete: (note: NoteListItem) => void;
}

export function TrashBinSheet({
  isOpen,
  onOpenChange,
  notes,
  isLoading,
  isSearching = false,
  search,
  onSearchChange,
  isEmptying,
  onEmptyTrash,
  onRestore,
  onExport,
  onExportPdf,
  onPermanentlyDelete,
}: TrashBinSheetProps) {
  const [inputValue, setInputValue] = useState(search);
  const [prevSearch, setPrevSearch] = useState(search);
  if (search !== prevSearch) {
    setPrevSearch(search);
    setInputValue(search);
  }

  const deferredSearch = useDeferredValue(search);
  const deferredNotes = useDeferredValue(notes);
  const hasSearch = deferredSearch.trim().length > 0;

  const handleSearchChange = (nextValue: string) => {
    setInputValue(nextValue);
    startTransition(() => {
      onSearchChange(nextValue);
    });
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      label="回收站"
      height="tall"
      padding={4}
    >
      <VStack gap={3}>
        <HStack hAlign="between" vAlign="center" gap={2}>
          <HStack gap={2} vAlign="center">
            <Heading level={2}>回收站</Heading>
            {notes.length > 0 && (
              <Badge label={notes.length} variant="neutral" />
            )}
          </HStack>
          {notes.length > 0 && (
            <Button
              label="清空回收站"
              variant="destructive"
              size="sm"
              isLoading={isEmptying}
              isDisabled={isEmptying}
              onClick={onEmptyTrash}
            />
          )}
        </HStack>

        <TextInput
          label="搜索回收站"
          isLabelHidden
          type="search"
          enterKeyHint="search"
          value={inputValue}
          onChange={handleSearchChange}
          placeholder="搜索标题或正文"
          startIcon="search"
          hasClear
          isLoading={isSearching}
        />

        {isLoading ? (
          <VStack gap={2}>
            <Skeleton height={48} radius={2} />
            <Skeleton height={48} radius={2} index={1} />
            <Skeleton height={48} radius={2} index={2} />
          </VStack>
        ) : deferredNotes.length === 0 ? (
          <EmptyState
            isCompact
            headingLevel={3}
            title={hasSearch ? "没有找到相关笔记" : "回收站是空的"}
            description={
              hasSearch
                ? "换个关键词试试，或清空搜索查看全部笔记。"
                : "删除的笔记会暂存在这里，你可以恢复或永久删除。"
            }
            actions={
              hasSearch ? (
                <Button
                  label="清空搜索"
                  variant="secondary"
                  size="sm"
                  onClick={() => handleSearchChange("")}
                />
              ) : undefined
            }
          />
        ) : (
          <List density="compact">
            {deferredNotes.map((note) => (
              <ListItem
                key={note.id}
                label={note.title.trim() || "无标题"}
                description={note.preview || "空白笔记"}
                startContent={
                  <Icon icon={FileText} size="sm" color="secondary" />
                }
                align="start"
                endContent={
                  <HStack gap={1} vAlign="center">
                    <Timestamp
                      value={note.updatedAt}
                      format="relative_short"
                      type="supporting"
                      size="sm"
                    />
                    <DropdownMenu
                      button={{
                        label: `更多回收站操作：${note.title.trim() || "无标题"}`,
                        size: "sm",
                        variant: "ghost",
                        isIconOnly: true,
                        icon: <Icon icon="moreHorizontal" />,
                      }}
                      presentation="adaptive"
                      items={[
                        {
                          label: "恢复笔记",
                          onClick: () => onRestore(note),
                        },
                        {
                          label: "导出 Markdown",
                          onClick: () => onExport(note),
                        },
                        {
                          label: "导出 PDF",
                          onClick: () => onExportPdf(note),
                        },
                        { type: "divider" },
                        {
                          label: "永久删除",
                          variant: "destructive",
                          onClick: () => onPermanentlyDelete(note),
                        },
                      ]}
                    />
                  </HStack>
                }
              />
            ))}
          </List>
        )}
      </VStack>
    </BottomSheet>
  );
}

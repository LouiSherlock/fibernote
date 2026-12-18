"use client";

import { useDeferredValue } from "react";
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
import { NoteTimestamp } from "@/components/common/note-timestamp";
import { QueryErrorState } from "@/components/common/query-error-state";
import { VStack } from "@astryxdesign/core/VStack";
import { FileText, RotateCcw, Trash2 } from "lucide-react";
import type { NoteListItem } from "@/lib/workspace-types";

interface TrashBinSheetProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  notes: NoteListItem[];
  isLoading: boolean;
  error?: Error | null;
  isRetrying?: boolean;
  onRetry: () => void;
  isEmptying: boolean;
  onEmptyTrash: () => void;
  onRestore: (note: NoteListItem) => void;
  onPermanentlyDelete: (note: NoteListItem) => void;
}

export function TrashBinSheet({
  isOpen,
  onOpenChange,
  notes,
  isLoading,
  error,
  isRetrying = false,
  onRetry,
  isEmptying,
  onEmptyTrash,
  onRestore,
  onPermanentlyDelete,
}: TrashBinSheetProps) {
  const deferredNotes = useDeferredValue(notes);

  return (
    <BottomSheet
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      label="回收站"
      height="tall"
      padding={4}
    >
      <VStack gap={3}>
        <HStack
          className="trash-sheet-header"
          hAlign="between"
          vAlign="center"
          gap={2}
        >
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

        {isLoading ? (
          <VStack gap={2}>
            <Skeleton height={48} radius={2} />
            <Skeleton height={48} radius={2} index={1} />
            <Skeleton height={48} radius={2} index={2} />
          </VStack>
        ) : error ? (
          <QueryErrorState
            isCompact
            headingLevel={3}
            title="回收站加载失败"
            error={error}
            fallbackDescription="无法加载回收站，请检查网络后重试。"
            isRetrying={isRetrying}
            onRetry={onRetry}
          />
        ) : deferredNotes.length === 0 ? (
          <EmptyState
            isCompact
            headingLevel={3}
            title="回收站是空的"
            description="删除的笔记会暂存在这里，你可以恢复或永久删除。"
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
                    <NoteTimestamp
                      value={note.updatedAt}
                      format="relative_short"
                      type="supporting"
                      size="sm"
                    />
                    <DropdownMenu
                      button={{
                        label: `更多回收站操作：${note.title.trim() || "无标题"}`,
                        tooltip: "更多",
                        size: "sm",
                        variant: "ghost",
                        isIconOnly: true,
                        icon: <Icon icon="moreHorizontal" />,
                      }}
                      menuMaxHeight={800}
                      presentation="adaptive"
                      items={[
                        {
                          label: "恢复笔记",
                          icon: RotateCcw,
                          onClick: () => onRestore(note),
                        },
                        { type: "divider" },
                        {
                          label: "永久删除",
                          icon: Trash2,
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

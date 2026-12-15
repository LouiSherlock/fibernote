"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { AdaptiveDialog } from "@/components/common/adaptive-dialog";
import type { Folder } from "@/lib/workspace-types";

interface BatchMoveDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  folders: Folder[];
  noteCount: number;
  isSubmitting: boolean;
  onSubmit: (folderId: string) => void;
}

export function BatchMoveDialog({
  isOpen,
  onOpenChange,
  folders,
  noteCount,
  isSubmitting,
  onSubmit,
}: BatchMoveDialogProps) {
  const [folderId, setFolderId] = useState<string | undefined>(undefined);

  return (
    <AdaptiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="批量移动到文件夹"
      purpose="form"
      width={440}
      padding={5}
      touchPresentation="bottom-sheet"
      bottomSheetHeight="capped"
      footer={
        <HStack gap={2} hAlign="end" vAlign="center" wrap="wrap">
          <Button
            label="取消"
            variant="ghost"
            isDisabled={isSubmitting}
            onClick={() => onOpenChange(false)}
          />
          <Button
            label="移动"
            variant="primary"
            isLoading={isSubmitting}
            isDisabled={!folderId || isSubmitting || folders.length === 0}
            onClick={() => {
              if (folderId) onSubmit(folderId);
            }}
          />
        </HStack>
      }
    >
      <VStack gap={3}>
        <Text type="supporting" size="sm">
          将选中的 {noteCount} 篇笔记移动到：
        </Text>
        <Selector
          label="目标文件夹"
          placeholder="请选择目标文件夹"
          options={folders.map((folder) => ({
            value: folder.id,
            label: folder.name,
          }))}
          value={folderId}
          onChange={(value) => setFolderId(value)}
          isRequired
          width="100%"
          isDisabled={isSubmitting || folders.length === 0}
          presentation="adaptive"
        />
        {folders.length === 0 ? (
          <Text type="supporting" size="sm">
            没有可移动到的其他文件夹。
          </Text>
        ) : null}
      </VStack>
    </AdaptiveDialog>
  );
}

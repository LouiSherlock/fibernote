"use client";

import { useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import {
  useCreateFolderMutation,
  useRenameFolderMutation,
} from "@/hooks/use-workspace-mutations";
import { useDelayedLoading } from "@/hooks/use-delayed-loading";
import type { Folder } from "@/lib/workspace-types";

interface FolderDialogProps {
  isOpen: boolean;
  folder: Folder | null;
  onOpenChange: (isOpen: boolean) => void;
  onSaved: (message: string, folderId: string) => void;
}

export function FolderDialog({
  isOpen,
  folder,
  onOpenChange,
  onSaved,
}: FolderDialogProps) {
  const [name, setName] = useState(folder?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const createMutation = useCreateFolderMutation();
  const renameMutation = useRenameFolderMutation(folder?.id ?? "new");
  const isSaving = createMutation.isPending || renameMutation.isPending;
  const isSavingLoading = useDelayedLoading(isSaving);
  const savingLock = useRef(false);
  const isEditing = Boolean(folder);

  async function submit() {
    if (savingLock.current || isSaving) return;
    savingLock.current = true;
    setError(null);
    try {
      if (folder) {
        await renameMutation.mutateAsync({ id: folder.id, name });
        onOpenChange(false);
        onSaved("文件夹已重命名。", folder.id);
      } else {
        const created = await createMutation.mutateAsync(name);
        onOpenChange(false);
        onSaved("文件夹已创建。", created.id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "文件夹保存失败，请重试。");
    } finally {
      savingLock.current = false;
    }
  }

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      purpose="form"
      width={440}
    >
      <Layout
        height="auto"
        header={
          <DialogHeader
            title={isEditing ? "重命名文件夹" : "新建文件夹"}
            subtitle={
              isEditing
                ? "文件夹内的笔记会保留原样。"
                : "把笔记按文件夹分类整理。"
            }
            onOpenChange={onOpenChange}
          />
        }
        content={
          <LayoutContent padding={5} isScrollable={false}>
            <VStack gap={2}>
              <TextInput
                label="文件夹名称"
                value={name}
                onChange={(value) => {
                  setName(value);
                  setError(null);
                }}
                placeholder="例如：工作、学习、灵感"
                isRequired
                hasAutoFocus
                isDisabled={isSaving}
                onEnter={() => void submit()}
                status={
                  error ? { type: "error", message: error } : undefined
                }
              />
              <Text type="supporting" size="sm">
                最多 50 个字符，同一账号下不能重名。
              </Text>
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter padding={5}>
            <HStack gap={2} hAlign="end" vAlign="center" wrap="wrap">
              <Button
                label="取消"
                variant="ghost"
                onClick={() => onOpenChange(false)}
                isDisabled={isSaving}
              />
              <Button
                label={isEditing ? "保存名称" : "创建文件夹"}
                variant="primary"
                isLoading={isSavingLoading}
                onClick={() => void submit()}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

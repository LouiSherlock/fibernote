"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import type { LocalFolder } from "@/lib/local-db";
import { createFolder, renameFolder } from "@/lib/folder-store";

interface FolderDialogProps {
  isOpen: boolean;
  folder: LocalFolder | null;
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
  const [isSaving, setIsSaving] = useState(false);
  const isEditing = Boolean(folder);

  async function submit() {
    if (isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      if (folder) {
        await renameFolder(folder.id, name);
        onOpenChange(false);
        onSaved("文件夹已重命名。", folder.id);
      } else {
        const created = await createFolder(name);
        onOpenChange(false);
        onSaved("文件夹已创建。", created.id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "文件夹保存失败，请重试。");
      setIsSaving(false);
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
                : "把笔记按空间分类整理。"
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
                isLoading={isSaving}
                onClick={() => void submit()}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

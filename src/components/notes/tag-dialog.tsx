"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import type { LocalTag } from "@/lib/local-db";
import { createTag, saveTag } from "@/lib/tag-store";

interface TagDialogProps {
  isOpen: boolean;
  tag: LocalTag | null;
  onOpenChange: (isOpen: boolean) => void;
  onSaved: (message: string, tagId: string) => void;
}

export function TagDialog({
  isOpen,
  tag,
  onOpenChange,
  onSaved,
}: TagDialogProps) {
  const [name, setName] = useState(tag?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const isEditing = Boolean(tag);

  async function submit() {
    if (isSaving) return;
    const normalized = name.trim();
    if (!normalized) {
      setError("请输入标签名称。");
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      if (tag) {
        await saveTag({ id: tag.id, name: normalized, color: tag.color });
        onOpenChange(false);
        onSaved("标签已更新。", tag.id);
      } else {
        const id = await createTag(normalized);
        onOpenChange(false);
        onSaved("标签已创建。", id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "标签保存失败，请重试。");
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
            title={isEditing ? "重命名标签" : "新建标签"}
            subtitle={
              isEditing
                ? "新名称会同步到所有设备，已有笔记不受影响。"
                : "用标签把相关笔记收在一起。"
            }
            onOpenChange={onOpenChange}
          />
        }
        content={
          <LayoutContent padding={5} isScrollable={false}>
            <VStack gap={2}>
              <TextInput
                label="标签名称"
                value={name}
                onChange={(value) => {
                  setName(value);
                  setError(null);
                }}
                placeholder="例如：灵感、工作、读书"
                isRequired
                hasAutoFocus
                isDisabled={isSaving}
                onEnter={() => void submit()}
                status={
                  error ? { type: "error", message: error } : undefined
                }
              />
              <Text type="supporting" size="sm">
                最多 50 个字符，重复名称会提示。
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
                label={isEditing ? "保存名称" : "创建标签"}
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

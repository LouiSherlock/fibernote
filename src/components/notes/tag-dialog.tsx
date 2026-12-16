"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { VStack } from "@astryxdesign/core/VStack";
import {
  useCreateTagMutation,
  useSaveTagMutation,
} from "@/hooks/use-workspace-mutations";
import { useDelayedLoading } from "@/hooks/use-delayed-loading";
import type { Tag } from "@/lib/workspace-types";

interface TagDialogProps {
  isOpen: boolean;
  tag: Tag | null;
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
  const createMutation = useCreateTagMutation();
  const saveMutation = useSaveTagMutation(tag?.id ?? "new");
  const isSaving = createMutation.isPending || saveMutation.isPending;
  const isSavingLoading = useDelayedLoading(isSaving);
  const savingLock = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const isEditing = Boolean(tag);

  useEffect(() => {
    if (!isOpen) return;
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [isOpen, tag?.id]);

  async function submit() {
    if (savingLock.current || isSaving) return;
    const normalized = name.trim();
    if (!normalized) {
      setError("请输入标签名称。");
      return;
    }

    savingLock.current = true;
    setError(null);
    try {
      if (tag) {
        await saveMutation.mutateAsync({
          id: tag.id,
          name: normalized,
        });
        onOpenChange(false);
        onSaved("标签已更新。", tag.id);
      } else {
        const id = await createMutation.mutateAsync(normalized);
        onOpenChange(false);
        onSaved("标签已创建。", id);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "标签保存失败，请重试。");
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
            title={isEditing ? "重命名标签" : "新建标签"}
            onOpenChange={onOpenChange}
          />
        }
        content={
          <LayoutContent padding={5} isScrollable={false}>
            <VStack gap={2}>
              <TextInput
                ref={inputRef}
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
                最多 50 个字符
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

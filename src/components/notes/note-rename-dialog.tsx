"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { TextInput } from "@astryxdesign/core/TextInput";
import { useToast } from "@astryxdesign/core/Toast";
import { VStack } from "@astryxdesign/core/VStack";
import { useSaveNoteMutation } from "@/hooks/use-workspace-mutations";
import { patchNote } from "@/lib/workspace-query";
import type { NoteListItem } from "@/lib/workspace-types";

interface NoteRenameDialogProps {
  note: NoteListItem | null;
  onOpenChange: (isOpen: boolean) => void;
}

export function NoteRenameDialog({ note, onOpenChange }: NoteRenameDialogProps) {
  const [title, setTitle] = useState(note?.title ?? "");
  const [error, setError] = useState<string | null>(null);
  const saveMutation = useSaveNoteMutation(note?.id ?? "rename-note");
  const toast = useToast();

  async function saveTitle() {
    if (!note || saveMutation.isPending) return;
    setError(null);
    try {
      const updatedNote = await saveMutation.mutateAsync({
        id: note.id,
        patch: { title: title.slice(0, 500) },
      });
      patchNote(updatedNote);
      toast({ body: "笔记标题已更新。" });
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "重命名失败，请重试。");
    }
  }

  return (
    <Dialog
      isOpen={note !== null}
      onOpenChange={onOpenChange}
      purpose="form"
      width={440}
    >
      <Layout
        height="auto"
        header={
          <DialogHeader
            title="重命名笔记"
            subtitle="修改笔记在列表中显示的标题。"
            onOpenChange={onOpenChange}
          />
        }
        content={
          <LayoutContent padding={5} isScrollable={false}>
            <VStack>
              <TextInput
                label="笔记标题"
                value={title}
                onChange={(value) => {
                  setTitle(value);
                  setError(null);
                }}
                placeholder="无标题笔记"
                isDisabled={saveMutation.isPending}
                onEnter={() => void saveTitle()}
                status={error ? { type: "error", message: error } : undefined}
              />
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
                isDisabled={saveMutation.isPending}
              />
              <Button
                label="保存标题"
                variant="primary"
                isLoading={saveMutation.isPending}
                onClick={() => void saveTitle()}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

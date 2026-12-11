"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { FileInput } from "@astryxdesign/core/FileInput";
import { HStack } from "@astryxdesign/core/HStack";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";

interface MarkdownImportDialogProps {
  isOpen: boolean;
  isImporting: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onImport: (files: File[]) => Promise<void>;
}

export function MarkdownImportDialog({
  isOpen,
  isImporting,
  onOpenChange,
  onImport,
}: MarkdownImportDialogProps) {
  const [files, setFiles] = useState<File[]>([]);

  async function importFiles() {
    if (files.length === 0 || isImporting) return;
    await onImport(files);
    setFiles([]);
    onOpenChange(false);
  }

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      purpose="form"
      width={480}
    >
      <Layout
        height="auto"
        header={
          <DialogHeader
            title="导入 Markdown 笔记"
            subtitle="支持 .md、.markdown 和 .txt 文件。"
            onOpenChange={onOpenChange}
          />
        }
        content={
          <LayoutContent padding={5} isScrollable={false}>
            <VStack gap={3}>
              <FileInput
                label="选择要导入的文件"
                value={files}
                onChange={(selected) =>
                  setFiles(
                    selected === null
                      ? []
                      : Array.isArray(selected)
                        ? selected
                        : [selected],
                  )
                }
                accept=".md,.markdown,.txt"
                isMultiple
                maxFiles={50}
                mode="dropzone"
                isDisabled={isImporting}
                description="每个文件会创建为一篇笔记，文件名将作为标题。"
              />
              {files.length > 0 && (
                <Text type="supporting" size="sm">
                  已选择 {files.length} 个文件
                </Text>
              )}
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
                isDisabled={isImporting}
              />
              <Button
                label="导入笔记"
                variant="primary"
                isLoading={isImporting}
                isDisabled={files.length === 0 || isImporting}
                onClick={() => void importFiles()}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

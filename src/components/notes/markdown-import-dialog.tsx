"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import { FileInput } from "@astryxdesign/core/FileInput";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Layout, LayoutContent, LayoutFooter } from "@astryxdesign/core/Layout";
import { StackItem } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { FileText, X } from "lucide-react";

const MAX_IMPORT_FILES = 50;
const MAX_IMPORT_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_IMPORT_EXTENSIONS = [".md", ".markdown", ".txt", ".docx"];
const FILE_LIST_TRANSITION = {
  duration: 0.2,
  ease: [0.4, 0, 0.2, 1] as const,
};

interface MarkdownImportDialogProps {
  isOpen: boolean;
  isImporting: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onImport: (files: File[]) => Promise<boolean | void>;
}

function fileKey(file: File) {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MarkdownImportDialog({
  isOpen,
  isImporting,
  onOpenChange,
  onImport,
}: MarkdownImportDialogProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  function addFiles(selected: File | File[] | null) {
    if (!selected) return;
    const incoming = Array.isArray(selected) ? selected : [selected];
    if (incoming.length === 0) return;

    const existing = new Set(files.map(fileKey));
    const next = [...files];
    const rejectedNames: string[] = [];
    for (const file of incoming) {
      const lowerName = file.name.toLowerCase();
      const supported = ALLOWED_IMPORT_EXTENSIONS.some((ext) =>
        lowerName.endsWith(ext),
      );
      if (!supported || file.size === 0 || file.size > MAX_IMPORT_FILE_BYTES) {
        rejectedNames.push(file.name);
        continue;
      }
      const key = fileKey(file);
      if (existing.has(key)) continue;
      existing.add(key);
      next.push(file);
    }

    if (next.length > MAX_IMPORT_FILES) {
      setSelectionError(`最多选择 ${MAX_IMPORT_FILES} 个文件，超出部分已忽略。`);
      setFiles(next.slice(0, MAX_IMPORT_FILES));
      return;
    }
    setSelectionError(
      rejectedNames.length > 0
        ? `以下文件格式不支持、为空或超过 10MB，已跳过：${rejectedNames.join("、")}`
        : null,
    );
    setFiles(next);
  }

  function removeFile(key: string) {
    setFiles((current) => current.filter((file) => fileKey(file) !== key));
    setSelectionError(null);
  }

  function clearFiles() {
    setFiles([]);
    setSelectionError(null);
  }

  function handleOpenChange(isOpen: boolean) {
    if (!isOpen) clearFiles();
    onOpenChange(isOpen);
  }

  async function importFiles() {
    if (files.length === 0 || isImporting) return;
    const allSucceeded = await onImport(files);
    if (allSucceeded !== false) {
      clearFiles();
      onOpenChange(false);
      return;
    }
    setSelectionError(
      "部分或全部文件未导入成功，请查看页面顶部的具体原因，移除失败文件后可重试。",
    );
  }

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
      purpose="form"
      width={480}
    >
      <Layout
        height="auto"
        header={
          <DialogHeader
            title="导入笔记"
            subtitle="支持 Markdown、TXT 与 Word（.docx）文件。"
            onOpenChange={handleOpenChange}
          />
        }
        content={
          <LayoutContent padding={5} isScrollable={false}>
            <VStack gap={3}>
              <FileInput
                label="选择要导入的文件"
                value={null}
                onChange={addFiles}
                accept=".md,.markdown,.txt,.docx"
                isMultiple
                maxFiles={MAX_IMPORT_FILES}
                mode="dropzone"
                isDisabled={isImporting}
                placeholder="点击选择或拖拽文件到此处"
                description="每个文件会创建为一篇笔记，文件名将作为标题。"
                status={
                  selectionError
                    ? { type: "error", message: selectionError }
                    : undefined
                }
              />
              <AnimatePresence initial={false}>
                {files.length > 0 ? (
                  <motion.div
                    key="selected-files"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={FILE_LIST_TRANSITION}
                    style={{ overflow: "hidden", width: "100%" }}
                  >
                    <Card variant="muted" padding={3}>
                      <VStack gap={2}>
                        <HStack hAlign="between" vAlign="center" gap={2}>
                          <Text type="label" size="sm">
                            已选择 {files.length} 个文件
                          </Text>
                          <Button
                            label="清空"
                            variant="ghost"
                            size="sm"
                            isDisabled={isImporting}
                            onClick={clearFiles}
                          />
                        </HStack>
                        <VStack
                          gap={1}
                          isScrollable
                          style={{ maxHeight: "30vh" }}
                        >
                          <AnimatePresence initial={false}>
                            {files.map((file) => (
                              <motion.div
                                key={fileKey(file)}
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                transition={FILE_LIST_TRANSITION}
                                style={{ overflow: "hidden" }}
                              >
                                <HStack
                                  gap={2}
                                  vAlign="center"
                                  width="100%"
                                >
                                  <Icon
                                    icon={FileText}
                                    size="md"
                                    color="secondary"
                                  />
                                  <StackItem size="fill">
                                    <VStack gap={0} className="min-w-0">
                                      <Text
                                        type="label"
                                        size="sm"
                                        weight="medium"
                                        maxLines={1}
                                      >
                                        {file.name}
                                      </Text>
                                      <Text
                                        type="supporting"
                                        size="2xs"
                                        color="secondary"
                                        maxLines={1}
                                      >
                                        {formatFileSize(file.size)}
                                      </Text>
                                    </VStack>
                                  </StackItem>
                                  <IconButton
                                    label={`移除 ${file.name}`}
                                    tooltip="移除"
                                    variant="ghost"
                                    size="sm"
                                    icon={<Icon icon={X} />}
                                    isDisabled={isImporting}
                                    onClick={() => removeFile(fileKey(file))}
                                  />
                                </HStack>
                              </motion.div>
                            ))}
                          </AnimatePresence>
                        </VStack>
                      </VStack>
                    </Card>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter padding={5}>
            <HStack gap={2} hAlign="end" vAlign="center" wrap="wrap">
              <Button
                label="取消"
                variant="ghost"
                onClick={() => handleOpenChange(false)}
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

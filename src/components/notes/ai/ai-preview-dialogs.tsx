"use client";

import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Markdown } from "@astryxdesign/core/Markdown";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { AdaptiveDialog } from "@/components/common/adaptive-dialog";
import type { AiAttachment, AiImageAttachment } from "@/lib/ai/types";

interface AiPreviewDialogsProps {
  previewAttachment: AiAttachment | null;
  onPreviewAttachmentChange: (attachment: AiAttachment | null) => void;
  previewImage: AiImageAttachment | null;
  onPreviewImageChange: (image: AiImageAttachment | null) => void;
}

export function AiPreviewDialogs({
  previewAttachment,
  onPreviewAttachmentChange,
  previewImage,
  onPreviewImageChange,
}: AiPreviewDialogsProps) {
  return (
    <>
      <AdaptiveDialog
        isOpen={previewAttachment !== null}
        onOpenChange={(open) => {
          if (!open) onPreviewAttachmentChange(null);
        }}
        title={previewAttachment?.name ?? "附件"}
        purpose="info"
        width={720}
        padding={5}
        maxHeight="80dvh"
        touchPresentation="bottom-sheet"
        bottomSheetHeight="tall"
        footer={
          <HStack gap={2} hAlign="end">
            <Button
              label="关闭"
              variant="secondary"
              onClick={() => onPreviewAttachmentChange(null)}
            />
          </HStack>
        }
      >
        {previewAttachment ? (
          <VStack gap={2}>
            <Text type="supporting" size="sm" color="secondary">
              已转换为 Markdown ·{" "}
              {previewAttachment.chars.toLocaleString("zh-CN")} 字
              {previewAttachment.truncated ? "（已截断）" : ""}
            </Text>
            <Markdown density="compact">{previewAttachment.content}</Markdown>
          </VStack>
        ) : null}
      </AdaptiveDialog>

      <AdaptiveDialog
        isOpen={previewImage !== null}
        onOpenChange={(open) => {
          if (!open) onPreviewImageChange(null);
        }}
        title={previewImage?.name ?? "图片"}
        purpose="info"
        width={720}
        padding={5}
        maxHeight="80dvh"
        touchPresentation="bottom-sheet"
        bottomSheetHeight="tall"
        footer={
          <HStack gap={2} hAlign="end">
            <Button
              label="关闭"
              variant="secondary"
              onClick={() => onPreviewImageChange(null)}
            />
          </HStack>
        }
      >
        {previewImage ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed URL from object storage
          <img
            src={previewImage.url}
            alt={previewImage.name}
            className="ai-image-preview"
          />
        ) : null}
      </AdaptiveDialog>
    </>
  );
}

"use client";

import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { StackItem } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { rtlStyles } from "@astryxdesign/core/utils";
import { ChevronRight, FileText } from "lucide-react";
import type { AiAttachment } from "@/lib/ai/types";

export function AttachmentReferenceCard({
  attachment,
  onOpen,
}: {
  attachment: AiAttachment;
  onOpen: () => void;
}) {
  return (
    <ClickableCard
      label={`查看附件：${attachment.name}`}
      variant="muted"
      padding={3}
      maxWidth={360}
      onClick={onOpen}
    >
      <HStack gap={3} vAlign="center" width="100%">
        <Icon icon={FileText} size="md" color="secondary" />
        <StackItem size="fill">
          <VStack gap={0} className="min-w-0">
            <Text type="label" weight="semibold" maxLines={1}>
              {attachment.name}
            </Text>
            <Text type="supporting" size="sm" color="secondary" maxLines={1}>
              文档 · {attachment.chars.toLocaleString("zh-CN")} 字
            </Text>
          </VStack>
        </StackItem>
        <Icon
          icon={ChevronRight}
          size="sm"
          color="secondary"
          xstyle={rtlStyles.mirror}
        />
      </HStack>
    </ClickableCard>
  );
}

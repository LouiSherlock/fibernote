"use client";

import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { History, Plus, Sparkles } from "lucide-react";
import { shortTitle } from "./ai-chat-utils";

interface AiAssistantHeaderProps {
  hasNote: boolean;
  isNoteAttached: boolean;
  noteTitle: string;
  isBusy: boolean;
  onOpenHistory: () => void;
  onNewConversation: () => void;
  onClose: () => void;
}

export function AiAssistantHeader({
  hasNote,
  isNoteAttached,
  noteTitle,
  isBusy,
  onOpenHistory,
  onNewConversation,
  onClose,
}: AiAssistantHeaderProps) {
  return (
    <HStack
      hAlign="between"
      vAlign="center"
      gap={2}
      paddingBlock={3}
      paddingInline={4}
    >
      <HStack gap={2} vAlign="center" className="min-w-0">
        <Icon icon={Sparkles} color="accent" />
        <VStack gap={0} className="min-w-0">
          <Heading level={2}>AI 助手</Heading>
          <Text
            type="supporting"
            size="2xs"
            color="secondary"
            maxLines={1}
          >
            {hasNote
              ? isNoteAttached
                ? `已连接当前笔记：${shortTitle(noteTitle)}`
                : "未附加当前笔记"
              : "未选择笔记"}
          </Text>
        </VStack>
      </HStack>

      <HStack gap={1} vAlign="center" className="shrink-0">
        <IconButton
          label="会话历史"
          tooltip="会话历史"
          icon={<Icon icon={History} />}
          variant="ghost"
          size="sm"
          isDisabled={isBusy}
          onClick={onOpenHistory}
        />
        <IconButton
          label="新对话"
          tooltip="新对话"
          icon={<Icon icon={Plus} />}
          variant="ghost"
          size="sm"
          isDisabled={isBusy}
          onClick={onNewConversation}
        />
        <IconButton
          label="关闭 AI 助手"
          tooltip="关闭"
          icon={<Icon icon="close" />}
          variant="ghost"
          size="sm"
          onClick={onClose}
        />
      </HStack>
    </HStack>
  );
}

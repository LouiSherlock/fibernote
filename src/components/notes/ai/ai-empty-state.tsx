"use client";

import { Button } from "@astryxdesign/core/Button";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { Sparkles } from "lucide-react";

const SUGGESTIONS = [
  "这篇笔记讲了什么？",
  "帮我总结一下要点",
  "有哪些可以改进的地方？",
  "帮我续写下一段",
];

interface AiEmptyStateProps {
  hasNote: boolean;
  isNoteAttached: boolean;
  isConfigured: boolean;
  isStreaming: boolean;
  onSubmit: (suggestion: string) => void;
}

export function AiEmptyState({
  hasNote,
  isNoteAttached,
  isConfigured,
  isStreaming,
  onSubmit,
}: AiEmptyStateProps) {
  return (
    <VStack gap={4} hAlign="center" vAlign="center" padding={6}>
      <Icon icon={Sparkles} size="lg" color="accent" />
      <VStack gap={1} hAlign="center">
        <Heading level={3}>有什么可以帮你？</Heading>
        <Text type="supporting" size="sm" color="secondary">
          {hasNote && isNoteAttached
            ? "我会把当前笔记作为上下文，也可以直接问我其他问题。"
            : hasNote
              ? "当前笔记尚未附加；点输入框上方的「附加当前笔记」把它加入上下文。"
              : "选择一篇笔记后，可以把它附加为上下文。"}
        </Text>
      </VStack>
      {hasNote && isNoteAttached ? (
        <HStack gap={2} wrap="wrap" hAlign="center">
          {SUGGESTIONS.map((suggestion) => (
            <Button
              key={suggestion}
              label={suggestion}
              variant="secondary"
              size="sm"
              isDisabled={!isConfigured || isStreaming}
              onClick={() => onSubmit(suggestion)}
            />
          ))}
        </HStack>
      ) : null}
    </VStack>
  );
}

"use client";

import {
  ChatMessage,
  ChatMessageBubble,
  ChatMessageList,
  ChatToolCalls,
} from "@astryxdesign/core/Chat";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Markdown } from "@astryxdesign/core/Markdown";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { Check, Copy, FileText } from "lucide-react";
import type { FibernoteUIMessage } from "@/lib/ai/note-tools";
import type {
  AiAttachment,
  AiAttachedNote,
  AiImageAttachment,
} from "@/lib/ai/types";
import { AttachmentReferenceCard } from "./ai-attachment-reference";
import {
  deletedNoteIdsInMessages,
  formatToolDuration,
  messageText,
  shortTitle,
  toolStatuses,
  type ToolTiming,
} from "./ai-chat-utils";

interface AiMessageListProps {
  messages: FibernoteUIMessage[];
  showsPendingAssistant: boolean;
  isStreaming: boolean;
  lastMessage: FibernoteUIMessage | undefined;
  toolTimings: Map<string, ToolTiming>;
  toolClock: number;
  messageImages: Record<string, AiImageAttachment[]>;
  messageAttachments: Record<string, AiAttachment[]>;
  messageNotes: Record<string, AiAttachedNote[]>;
  copiedId: string | null;
  onCopyMessage: (message: FibernoteUIMessage) => void;
  onOpenToolNote: (noteId: string, folderId?: string) => void;
  onPreviewImage: (image: AiImageAttachment) => void;
  onPreviewAttachment: (attachment: AiAttachment) => void;
}

export function AiMessageList({
  messages,
  showsPendingAssistant,
  isStreaming,
  lastMessage,
  toolTimings,
  toolClock,
  messageImages,
  messageAttachments,
  messageNotes,
  copiedId,
  onCopyMessage,
  onOpenToolNote,
  onPreviewImage,
  onPreviewAttachment,
}: AiMessageListProps) {
  if (messages.length === 0 && !showsPendingAssistant) return null;

  const deletedNoteIds = deletedNoteIdsInMessages(messages);

  return (
    <ChatMessageList>
      {messages.map((message) => {
        const text = messageText(message);
        const tools = toolStatuses(
          message,
          toolTimings,
          toolClock,
          deletedNoteIds,
        );
        const isStreamingMessage =
          isStreaming && message.id === lastMessage?.id;
        const sentAttachments = messageAttachments[message.id] ?? [];
        const sentImages = messageImages[message.id] ?? [];
        const sentNotes = messageNotes[message.id] ?? [];

        // Aborted/failed turns can leave an empty assistant placeholder in
        // state or history; never render it as a permanent "thinking" bubble.
        if (
          message.role === "assistant" &&
          !isStreamingMessage &&
          !text &&
          tools.length === 0 &&
          sentAttachments.length === 0 &&
          sentImages.length === 0 &&
          sentNotes.length === 0
        ) {
          return null;
        }

        return (
          <ChatMessage
            key={message.id}
            sender={message.role === "user" ? "user" : "assistant"}
            metadata={
              message.role === "assistant" &&
              text &&
              !isStreamingMessage ? (
                <IconButton
                  className="ai-answer-copy"
                  label="复制回答"
                  tooltip={copiedId === message.id ? "已复制" : "复制回答"}
                  icon={
                    <Icon icon={copiedId === message.id ? Check : Copy} />
                  }
                  variant="ghost"
                  size="sm"
                  onClick={() => onCopyMessage(message)}
                />
              ) : undefined
            }
          >
            {sentImages.length > 0 ||
            sentAttachments.length > 0 ||
            sentNotes.length > 0 ? (
              <ChatMessageBubble
                variant="ghost"
                width="100%"
                className="ai-attachment-bubble"
              >
                <VStack gap={1.5} width="100%" hAlign="end">
                  {sentNotes.length > 0 ? (
                    <HStack gap={1} wrap="wrap" hAlign="end">
                      {sentNotes.map((note) => (
                        <Token
                          key={note.id}
                          label={shortTitle(note.title)}
                          icon={<Icon icon={FileText} size="sm" />}
                          size="sm"
                          onClick={() => onOpenToolNote(note.id)}
                        />
                      ))}
                    </HStack>
                  ) : null}
                  {sentImages.length > 0 ? (
                    <HStack gap={1.5} wrap="wrap" hAlign="end">
                      {sentImages.map((image) => (
                        <Thumbnail
                          key={image.id}
                          src={image.url}
                          alt={image.name}
                          label={image.name}
                          onClick={() => onPreviewImage(image)}
                        />
                      ))}
                    </HStack>
                  ) : null}
                  {sentAttachments.map((attachment) => (
                    <AttachmentReferenceCard
                      key={attachment.id}
                      attachment={attachment}
                      onOpen={() => onPreviewAttachment(attachment)}
                    />
                  ))}
                </VStack>
              </ChatMessageBubble>
            ) : null}

            <ChatMessageBubble
              variant={message.role === "user" ? "filled" : "ghost"}
              width={message.role === "user" ? undefined : "100%"}
              className={
                message.role === "user" ? undefined : "ai-answer-bubble"
              }
            >
              <VStack gap={2} width="100%">
                {tools.length > 0 ? (
                  <ChatToolCalls
                    defaultIsExpanded
                    calls={tools.map((tool) => ({
                      key: tool.key,
                      name: tool.name,
                      status: tool.isError
                        ? "error"
                        : tool.isPending
                          ? "running"
                          : "complete",
                      target: tool.label,
                      duration:
                        tool.durationMs != null
                          ? formatToolDuration(tool.durationMs)
                          : undefined,
                      errorMessage: tool.isError ? tool.label : undefined,
                      stats: tool.noteId ? (
                        <Button
                          label="打开"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            onOpenToolNote(tool.noteId!, tool.folderId)
                          }
                        />
                      ) : undefined,
                    }))}
                  />
                ) : null}

                {text ? (
                  <Markdown density="compact">{text}</Markdown>
                ) : tools.length === 0 ? (
                  <Markdown density="compact">
                    {message.role === "user" ? "" : "正在思考…"}
                  </Markdown>
                ) : null}
              </VStack>
            </ChatMessageBubble>
          </ChatMessage>
        );
      })}
      {showsPendingAssistant ? (
        <ChatMessage sender="assistant">
          <ChatMessageBubble
            variant="ghost"
            width="100%"
            className="ai-answer-bubble"
          >
            <Markdown density="compact">正在思考…</Markdown>
          </ChatMessageBubble>
        </ChatMessage>
      ) : null}
    </ChatMessageList>
  );
}

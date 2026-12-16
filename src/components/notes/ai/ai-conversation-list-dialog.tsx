"use client";

import { useState } from "react";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { List, ListItem } from "@astryxdesign/core/List";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { MessageSquareText, Trash2 } from "lucide-react";
import { AdaptiveDialog } from "@/components/common/adaptive-dialog";
import { NoteTimestamp } from "@/components/common/note-timestamp";
import type { AiConversationSummary } from "@/lib/ai/types";

interface AiConversationListDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  conversations: AiConversationSummary[];
  activeConversationId: string | null;
  isLoading: boolean;
  isBusy: boolean;
  deletingConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => Promise<boolean>;
  onClearConversations: () => Promise<boolean>;
}

export function AiConversationListDialog({
  isOpen,
  onOpenChange,
  conversations,
  activeConversationId,
  isLoading,
  isBusy,
  deletingConversationId,
  onSelectConversation,
  onDeleteConversation,
  onClearConversations,
}: AiConversationListDialogProps) {
  const [conversationToDelete, setConversationToDelete] =
    useState<AiConversationSummary | null>(null);
  const [isClearAllOpen, setIsClearAllOpen] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);

  const deletingCurrent =
    conversationToDelete !== null &&
    deletingConversationId === conversationToDelete.id;

  return (
    <>
      <AdaptiveDialog
        isOpen={isOpen}
        onOpenChange={onOpenChange}
        title="会话历史"
        purpose="info"
        width={520}
        padding={5}
        touchPresentation="bottom-sheet"
        bottomSheetHeight="capped"
        footer={
          conversations.length > 0 ? (
            <HStack hAlign="end">
              <Button
                label="清空全部"
                variant="destructive"
                size="sm"
                isDisabled={
                  isBusy ||
                  deletingConversationId !== null ||
                  isClearingAll
                }
                onClick={() => setIsClearAllOpen(true)}
              />
            </HStack>
          ) : undefined
        }
      >
        <VStack gap={2}>
          {isLoading ? (
            <HStack gap={2} vAlign="center" padding={2}>
              <Spinner size="sm" aria-label="正在加载会话列表" />
              <Text type="supporting" size="sm">
                正在加载会话列表…
              </Text>
            </HStack>
          ) : conversations.length === 0 ? (
            <Text type="supporting" size="sm">
              还没有历史会话。开始对话后会自动保存到这里。
            </Text>
          ) : (
            <List density="compact">
              {conversations.map((conversation) => {
                const title = conversation.title.trim() || "未命名会话";
                return (
                  <ListItem
                    key={conversation.id}
                    label={title}
                    isSelected={conversation.id === activeConversationId}
                    isDisabled={isBusy || deletingConversationId !== null}
                    startContent={
                      <Icon icon={MessageSquareText} size="sm" color="secondary" />
                    }
                    description={
                      <NoteTimestamp
                        value={conversation.updatedAt}
                        format="relative_short"
                        dateOnlyAfterWindow
                        type="supporting"
                        size="sm"
                      />
                    }
                    endContent={
                      <HStack
                        gap={1}
                        onClick={(event) => event.stopPropagation()}
                      >
                        <IconButton
                          label={`删除会话：${title}`}
                          tooltip="删除会话"
                          icon={<Icon icon={Trash2} />}
                          variant="ghost"
                          size="sm"
                          isDisabled={isBusy || deletingConversationId !== null}
                          onClick={() => setConversationToDelete(conversation)}
                        />
                      </HStack>
                    }
                    onClick={() => onSelectConversation(conversation.id)}
                  />
                );
              })}
            </List>
          )}
        </VStack>
      </AdaptiveDialog>

      <AlertDialog
        isOpen={conversationToDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deletingCurrent) setConversationToDelete(null);
        }}
        title="删除会话？"
        description={`会话“${
          conversationToDelete?.title.trim() || "未命名会话"
        }”的所有消息和附件会被删除，且无法恢复。`}
        actionLabel="删除会话"
        cancelLabel="取消"
        actionVariant="destructive"
        isActionLoading={deletingCurrent}
        onAction={() => {
          if (!conversationToDelete) return;
          void onDeleteConversation(conversationToDelete.id).then((deleted) => {
            if (deleted) setConversationToDelete(null);
          });
        }}
      />

      <AlertDialog
        isOpen={isClearAllOpen}
        onOpenChange={(open) => {
          if (!open && !isClearingAll) setIsClearAllOpen(false);
        }}
        title="清空全部会话？"
        description="所有历史会话、消息和附件都会被删除，且无法恢复。当前对话也会被重置。"
        actionLabel="清空全部"
        cancelLabel="取消"
        actionVariant="destructive"
        isActionLoading={isClearingAll}
        onAction={() => {
          setIsClearingAll(true);
          void onClearConversations()
            .then((cleared) => {
              if (cleared) setIsClearAllOpen(false);
            })
            .finally(() => setIsClearingAll(false));
        }}
      />
    </>
  );
}

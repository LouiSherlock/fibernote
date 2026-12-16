"use client";

import { useRef } from "react";
import { Button } from "@astryxdesign/core/Button";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import {
  ChatComposer,
  ChatComposerDrawer,
  ChatComposerInput,
  ChatSendButton,
  useChatComposerContext,
} from "@astryxdesign/core/Chat";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { Token } from "@astryxdesign/core/Token";
import { FileText, Files, LoaderCircle, Paperclip } from "lucide-react";
import { MAX_ATTACHMENTS } from "@/lib/ai/attachment-utils";
import { MAX_IMAGES } from "@/lib/ai/image-utils";
import type {
  AiAttachment,
  AiAttachedNote,
  AiImageAttachment,
  AiMode,
} from "@/lib/ai/types";
import { MODE_OPTIONS, shortTitle } from "./ai-chat-utils";

function UploadAwareSendButton({
  isUploading,
  isBusy,
}: {
  isUploading: boolean;
  isBusy: boolean;
}) {
  const context = useChatComposerContext();
  return (
    <ChatSendButton
      isDisabled={isUploading || isBusy || !(context?.canSend ?? false)}
    />
  );
}

interface AiComposerProps {
  draft: string;
  onDraftChange: (value: string) => void;
  onSubmit: (value: string) => void;
  onStop: () => void;
  isStreaming: boolean;
  isConfigured: boolean;
  isUploading: boolean;
  isUploadingImage: boolean;
  isAgentBusy: boolean;
  images: AiImageAttachment[];
  attachments: AiAttachment[];
  onRemoveImage: (id: string) => void;
  onRemoveAttachment: (id: string) => void;
  onPreviewImage: (image: AiImageAttachment) => void;
  onAddImageFiles: (files: File[] | null) => void;
  onAddAttachmentFiles: (files: File[] | null) => void;
  hasNote: boolean;
  isNoteAttached: boolean;
  displayNoteTitle: string;
  onAttachNote: () => void;
  onDetachNote: () => void;
  otherNotes: AiAttachedNote[];
  onOpenOtherNotes: () => void;
  onRemoveOtherNote: (id: string) => void;
  errorMessage?: string;
  models: string[];
  selectedModel: string;
  onModelChange: (value: string) => void;
  mode: AiMode;
  onModeChange: (value: AiMode) => void;
}

export function AiComposer({
  draft,
  onDraftChange,
  onSubmit,
  onStop,
  isStreaming,
  isConfigured,
  isUploading,
  isUploadingImage,
  isAgentBusy,
  images,
  attachments,
  onRemoveImage,
  onRemoveAttachment,
  onPreviewImage,
  onAddImageFiles,
  onAddAttachmentFiles,
  hasNote,
  isNoteAttached,
  displayNoteTitle,
  onAttachNote,
  onDetachNote,
  otherNotes,
  onOpenOtherNotes,
  onRemoveOtherNote,
  errorMessage,
  models,
  selectedModel,
  onModelChange,
  mode,
  onModeChange,
}: AiComposerProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <ChatComposer
      value={draft}
      onChange={onDraftChange}
      onSubmit={onSubmit}
      onStop={onStop}
      isStopShown={isStreaming}
      isDisabled={!isConfigured}
      sendButton={
        <UploadAwareSendButton
          isUploading={isUploading || isUploadingImage}
          isBusy={isAgentBusy}
        />
      }
      input={<ChatComposerInput className="ai-composer-input" />}
      drawer={
        images.length > 0 ||
        attachments.length > 0 ||
        otherNotes.length > 0 ? (
          <ChatComposerDrawer>
            {otherNotes.map((note) => (
              <Token
                key={note.id}
                label={shortTitle(note.title)}
                icon={<Icon icon={Files} size="sm" />}
                size="sm"
                onRemove={() => onRemoveOtherNote(note.id)}
              />
            ))}
            {images.map((image) => (
              <Thumbnail
                key={image.id}
                src={image.url || undefined}
                alt={image.name}
                label={image.name}
                isLoading={image.isUploading}
                onClick={
                  image.url ? () => onPreviewImage(image) : undefined
                }
                onRemove={() => onRemoveImage(image.id)}
              />
            ))}
            {attachments.map((attachment) => (
              <Token
                key={attachment.id}
                label={
                  attachment.name.length > 24
                    ? `${attachment.name.slice(0, 24)}…`
                    : attachment.name
                }
                icon={<Icon icon={FileText} size="sm" />}
                size="sm"
                onRemove={() => onRemoveAttachment(attachment.id)}
              />
            ))}
          </ChatComposerDrawer>
        ) : undefined
      }
      placeholder={
        mode === "edit"
          ? hasNote && isNoteAttached
            ? "告诉我要怎么修改当前笔记…"
            : "告诉我你想写什么…"
          : hasNote && isNoteAttached
            ? "问我关于当前笔记的任何问题…"
            : "问我任何问题…"
      }
      headerActions={
        <>
          <input
            ref={fileInputRef}
            type="file"
            hidden
            multiple
            accept=".md,.markdown,.txt,.docx,.png,.jpg,.jpeg,.webp"
            onChange={(event) => {
              const files = event.target.files
                ? Array.from(event.target.files)
                : [];
              event.target.value = "";
              const isImage = (file: File) =>
                file.type.startsWith("image/") ||
                /\.(png|jpe?g|webp)$/i.test(file.name);
              onAddImageFiles(files.filter(isImage));
              onAddAttachmentFiles(files.filter((file) => !isImage(file)));
            }}
          />
          {hasNote && isNoteAttached ? (
            <Token
              label={shortTitle(displayNoteTitle)}
              icon={<Icon icon={FileText} size="sm" />}
              size="sm"
              onRemove={onDetachNote}
            />
          ) : hasNote ? (
            <Button
              label="附加当前笔记"
              variant="ghost"
              size="sm"
              icon={<Icon icon={FileText} size="sm" />}
              onClick={onAttachNote}
            />
          ) : null}
          <DropdownMenu
            button={{
              label: "附加笔记或附件",
              tooltip: "附加",
              variant: "ghost",
              size: "sm",
              isIconOnly: true,
              icon: (
                <Icon
                  icon={
                    isUploading || isUploadingImage
                      ? LoaderCircle
                      : Paperclip
                  }
                />
              ),
            }}
            presentation="adaptive"
            items={[
              {
                label:
                  otherNotes.length > 0
                    ? `附加其它笔记（${otherNotes.length}）`
                    : "附加其它笔记",
                icon: Files,
                isDisabled: isStreaming,
                onClick: onOpenOtherNotes,
              },
              {
                label: "添加附件",
                icon: Paperclip,
                isDisabled:
                  isStreaming ||
                  isUploading ||
                  isUploadingImage ||
                  (attachments.length >= MAX_ATTACHMENTS &&
                    images.length >= MAX_IMAGES),
                onClick: () => fileInputRef.current?.click(),
              },
            ]}
          />
        </>
      }
      status={
        errorMessage
          ? { type: "error", message: errorMessage }
          : undefined
      }
      footerActions={
        <HStack gap={2} vAlign="center" wrap="wrap">
          {models.length > 1 ? (
            <Selector
              label="模型"
              isLabelHidden
              size="sm"
              value={selectedModel}
              onChange={onModelChange}
              options={models}
              isDisabled={isAgentBusy}
            />
          ) : selectedModel ? (
            <Text type="supporting" size="sm">
              {selectedModel}
            </Text>
          ) : null}
          <Selector
            label="模式"
            isLabelHidden
            size="sm"
            value={mode}
            onChange={(value) => onModeChange(value === "ask" ? "ask" : "edit")}
            options={MODE_OPTIONS}
            isDisabled={isAgentBusy}
          />
        </HStack>
      }
    />
  );
}

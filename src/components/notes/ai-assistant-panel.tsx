"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useQuery } from "@tanstack/react-query";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Button } from "@astryxdesign/core/Button";
import {
  ChatComposer,
  ChatLayout,
  ChatMessage,
  ChatMessageBubble,
  ChatMessageList,
} from "@astryxdesign/core/Chat";
import { Divider } from "@astryxdesign/core/Divider";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { LayoutPanel } from "@astryxdesign/core/Layout";
import { Markdown } from "@astryxdesign/core/Markdown";
import { Selector } from "@astryxdesign/core/Selector";
import { Text } from "@astryxdesign/core/Text";
import { useToast } from "@astryxdesign/core/Toast";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import {
  Bot,
  Check,
  Copy,
  FileText,
  Plus,
  Sparkles,
} from "lucide-react";
import { apiRequest } from "@/lib/api-client";
import type { AiModelsResponse, AiNoteContext } from "@/lib/ai/types";

const MODEL_STORAGE_KEY = "fibernote.ai.model";

const SUGGESTIONS = [
  "这篇笔记讲了什么？",
  "帮我总结一下要点",
  "有哪些可以改进的地方？",
  "帮我续写下一段",
];

interface AiAssistantPanelProps {
  isOpen: boolean;
  isNarrow?: boolean;
  onClose: () => void;
  noteId: string | null;
  getNoteContext: () => AiNoteContext | null;
}

interface AiAssistantContentProps {
  onClose: () => void;
  noteId: string | null;
  getNoteContext: () => AiNoteContext | null;
}

async function aiFetch(input: RequestInfo | URL, init?: RequestInit) {
  const response = await fetch(input, init);
  if (response.status === 401) {
    window.dispatchEvent(new Event("cloud-notes:unauthorized"));
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(data?.error ?? "AI 请求失败，请稍后重试。");
  }
  return response;
}

function messageText(message: UIMessage) {
  return message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("");
}

function shortTitle(title: string | null | undefined) {
  const value = title?.trim() || "无标题笔记";
  return value.length > 28 ? `${value.slice(0, 28)}…` : value;
}

function readStoredModel() {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(MODEL_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function AiAssistantPanel({
  isOpen,
  isNarrow = false,
  onClose,
  noteId,
  getNoteContext,
}: AiAssistantPanelProps) {
  if (isNarrow) {
    return (
      <BottomSheet
        isOpen={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        label="AI 助手"
        height="tall"
        padding={0}
        purpose="form"
      >
        <AiAssistantContent
          onClose={onClose}
          noteId={noteId}
          getNoteContext={getNoteContext}
        />
      </BottomSheet>
    );
  }

  if (!isOpen) return null;

  return (
    <LayoutPanel
      width="min(800px, 42vw)"
      padding={0}
      hasDivider
      label="AI 助手"
      role="complementary"
      isScrollable={false}
      className="ai-panel"
    >
      <AiAssistantContent
        onClose={onClose}
        noteId={noteId}
        getNoteContext={getNoteContext}
      />
    </LayoutPanel>
  );
}

function AiAssistantContent({
  onClose,
  noteId,
  getNoteContext,
}: AiAssistantContentProps) {
  const transport = useMemo(
    () => new DefaultChatTransport({ api: "/api/ai/chat", fetch: aiFetch }),
    [],
  );
  const {
    messages,
    sendMessage,
    setMessages,
    status,
    stop,
    error,
  } = useChat({ transport });

  const [draft, setDraft] = useState("");
  const [model, setModel] = useState(readStoredModel);
  const [isNoteAttached, setIsNoteAttached] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const previousNoteId = useRef(noteId);
  const copyTimer = useRef<number | null>(null);
  const toast = useToast();

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const modelsQuery = useQuery({
    queryKey: ["ai", "models"],
    queryFn: () => apiRequest<AiModelsResponse>("/api/ai/models"),
    staleTime: 5 * 60_000,
  });
  const models = useMemo(
    () => modelsQuery.data?.models ?? [],
    [modelsQuery.data?.models],
  );
  const isConfigured = modelsQuery.data?.isConfigured ?? true;
  const selectedModel =
    model && models.includes(model)
      ? model
      : (modelsQuery.data?.defaultModel ?? models[0] ?? "");

  useEffect(() => {
    if (!model) return;
    try {
      window.localStorage.setItem(MODEL_STORAGE_KEY, model);
    } catch {
      // Private browsing may disable storage; the selection still works.
    }
  }, [model]);

  useEffect(() => {
    if (previousNoteId.current === noteId) return;
    previousNoteId.current = noteId;
    stop();
    setMessages([]);
    setIsNoteAttached(true);
  }, [noteId, setMessages, stop]);

  const isStreaming = status === "submitted" || status === "streaming";
  const lastMessage = messages[messages.length - 1];
  const showsPendingAssistant =
    isStreaming && lastMessage?.role !== "assistant";
  const noteContext = getNoteContext();
  const hasNote = Boolean(noteId && noteContext);
  const assistantAvatar = <Icon icon={Bot} size="lg" color="accent" />;

  function submit(value: string) {
    const text = value.trim();
    if (!text || isStreaming || !isConfigured) return;
    setDraft("");

    const context = isNoteAttached ? getNoteContext() : null;
    void sendMessage(
      { text },
      {
        body: {
          noteId: context?.id,
          note: context ?? undefined,
          model: selectedModel || undefined,
        },
      },
    );
  }

  async function copyMessage(message: UIMessage) {
    const text = messageText(message).trim();
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(message.id);
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopiedId(null), 1600);
      toast({ body: "已复制回答。" });
    } catch {
      toast({ body: "复制失败，请检查浏览器权限。", type: "error" });
    }
  }

  const composer = (
    <ChatComposer
      value={draft}
      onChange={setDraft}
      onSubmit={submit}
      onStop={stop}
      isStopShown={isStreaming}
      isDisabled={!isConfigured}
      placeholder={
        hasNote
          ? "问我关于当前笔记的任何问题…"
          : "问我任何问题…"
      }
      headerActions={
        hasNote && isNoteAttached ? (
          <Token
            label={`笔记：${shortTitle(noteContext?.title)}`}
            icon={<Icon icon={FileText} size="sm" />}
            size="sm"
            onRemove={() => setIsNoteAttached(false)}
          />
        ) : hasNote ? (
          <Button
            label="附加当前笔记"
            variant="ghost"
            size="sm"
            icon={<Icon icon={FileText} size="sm" />}
            onClick={() => setIsNoteAttached(true)}
          />
        ) : null
      }
      status={
        error?.message
          ? { type: "error", message: error.message }
          : undefined
      }
      footerActions={
        models.length > 1 ? (
          <Selector
            label="模型"
            isLabelHidden
            size="sm"
            value={selectedModel}
            onChange={setModel}
            options={models}
            isDisabled={isStreaming}
          />
        ) : selectedModel ? (
          <Text type="supporting" size="sm">
            {selectedModel}
          </Text>
        ) : null
      }
    />
  );

  const emptyState = (
    <VStack gap={4} hAlign="center" vAlign="center" padding={6}>
      <Icon icon={Sparkles} size="lg" color="accent" />
      <VStack gap={1} hAlign="center">
        <Heading level={3}>有什么可以帮你？</Heading>
        <Text type="supporting" size="sm" color="secondary">
          {hasNote
            ? "我会把当前笔记作为上下文，也可以直接问我其他问题。"
            : "选择一篇笔记后，我会把它作为上下文。"}
        </Text>
      </VStack>
      {hasNote ? (
        <HStack gap={2} wrap="wrap" hAlign="center">
          {SUGGESTIONS.map((suggestion) => (
            <Button
              key={suggestion}
              label={suggestion}
              variant="secondary"
              size="sm"
              isDisabled={!isConfigured || isStreaming}
              onClick={() => submit(suggestion)}
            />
          ))}
        </HStack>
      ) : null}
    </VStack>
  );

  return (
    <VStack height="100%" minHeight={0} gap={0}>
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
              {hasNote ? "已连接当前笔记" : "未选择笔记"}
            </Text>
          </VStack>
        </HStack>

        <HStack gap={1} vAlign="center" className="shrink-0">
          <IconButton
            label="新对话"
            tooltip="新对话"
            icon={<Icon icon={Plus} />}
            variant="ghost"
            size="sm"
            isDisabled={!messages.length || isStreaming}
            onClick={() => {
              stop();
              setMessages([]);
            }}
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

      <Divider />

      <ChatLayout
        className="ai-chat"
        density="compact"
        composer={composer}
        emptyState={emptyState}
      >
        {messages.length > 0 || showsPendingAssistant ? (
          <ChatMessageList>
            {messages.map((message) => (
            <ChatMessage
              key={message.id}
              sender={message.role === "user" ? "user" : "assistant"}
              avatar={
                message.role === "user" ? null : assistantAvatar
              }
            >
              <ChatMessageBubble
                variant="filled"
                metadata={
                  message.role === "assistant" &&
                  !(isStreaming && message.id === lastMessage?.id) ? (
                    <IconButton
                      label="复制回答"
                      tooltip={
                        copiedId === message.id ? "已复制" : "复制回答"
                      }
                      icon={
                        <Icon
                          icon={copiedId === message.id ? Check : Copy}
                        />
                      }
                      variant="ghost"
                      size="sm"
                      onClick={() => void copyMessage(message)}
                    />
                  ) : undefined
                }
              >
                <Markdown density="compact">
                  {messageText(message) ||
                    (message.role === "user" ? "" : "正在思考…")}
                </Markdown>
              </ChatMessageBubble>
            </ChatMessage>
          ))}
          {showsPendingAssistant ? (
            <ChatMessage sender="assistant" avatar={assistantAvatar}>
              <ChatMessageBubble variant="filled">
                <Markdown density="compact">正在思考…</Markdown>
              </ChatMessageBubble>
            </ChatMessage>
          ) : null}
        </ChatMessageList>
        ) : null}
      </ChatLayout>
    </VStack>
  );
}

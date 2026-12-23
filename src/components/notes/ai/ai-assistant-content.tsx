"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { lastAssistantMessageIsCompleteWithToolCalls } from "ai";
import { useQuery } from "@tanstack/react-query";
import { ChatLayout } from "@astryxdesign/core/Chat";
import { Divider } from "@astryxdesign/core/Divider";
import { VStack } from "@astryxdesign/core/VStack";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/api-client";
import {
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENT_CHARS,
  MAX_ATTACHMENTS,
} from "@/lib/ai/attachment-utils";
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  detectImageMediaType,
} from "@/lib/ai/image-utils";
import {
  isNoteToolName,
  type FibernoteUIMessage,
  type NoteToolName,
} from "@/lib/ai/note-tools";
import {
  failPendingToolParts,
  hasPendingAssistantToolParts,
  isPendingToolPart,
  settleAbortedMessageParts,
  settleConversationToolParts,
} from "@/lib/ai/conversation-persistence";
import {
  createNoteToolRuntime,
  type NoteToolTurnContext,
} from "@/lib/ai/note-tool-runtime";
import type {
  AiAttachment,
  AiConversationSnapshot,
  AiImageAttachment,
  AiMode,
  AiAttachedNote,
  AiModelsResponse,
} from "@/lib/ai/types";
import { AiAssistantHeader } from "./ai-assistant-header";
import { AiComposer } from "./ai-composer";
import { AiConversationListDialog } from "./ai-conversation-list-dialog";
import { AiNotePickerDialog } from "./ai-note-picker-dialog";
import { AiEmptyState } from "./ai-empty-state";
import { AiMessageList } from "./ai-message-list";
import { AiPreviewDialogs } from "./ai-preview-dialogs";
import {
  FibernoteChatTransport,
  type TurnRequestBody,
} from "./ai-chat-transport";
import {
  MODE_STORAGE_KEY,
  MODEL_STORAGE_KEY,
  TOOL_CALL_TIMEOUT_MS,
  hasCompletedNoteToolInLastTurn,
  hasPendingCurrentNoteWrite,
  mergeAttachments,
  messageText,
  omitKey,
  readStoredMode,
  readStoredModel,
  toolNameOf,
  type ToolPartLike,
  type ToolTiming,
  uploadAttachmentFile,
  uploadImageFile,
} from "./ai-chat-utils";
import type { AiAssistantContentProps } from "./ai-types";
import { useAiConversationHistory } from "@/hooks/use-ai-conversation-history";

export function AiAssistantContent({
  onClose,
  noteId,
  activeFolderId,
  noteTitle,
  getNoteContext,
  onBusyChange,
  onWritingChange,
  onOpenNote,
  noteToolPort,
}: AiAssistantContentProps) {
  const toast = useToast();
  const noteToolPortRef = useRef(noteToolPort);
  useEffect(() => {
    noteToolPortRef.current = noteToolPort;
  }, [noteToolPort]);
  const [runtime] = useState(() => createNoteToolRuntime());
  const [transport] = useState(() => new FibernoteChatTransport());
  const turnContextRef = useRef<NoteToolTurnContext | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const turnGenerationRef = useRef(0);
  const cancelledAssistantIdsRef = useRef<Set<string>>(new Set());

  const {
    messages,
    sendMessage,
    setMessages,
    status,
    stop,
    error,
    clearError,
    addToolOutput,
  } = useChat<FibernoteUIMessage>({
    transport,
    sendAutomaticallyWhen: (options) => {
      const last = options.messages.at(-1);
      if (last && cancelledAssistantIdsRef.current.has(last.id)) return false;
      return lastAssistantMessageIsCompleteWithToolCalls(options);
    },
    onToolCall: ({ toolCall }) => {
      const context = turnContextRef.current;
      if (!context) return;
      const generation = turnGenerationRef.current;
      const isStillCurrentTurn = () =>
        generation === turnGenerationRef.current &&
        turnContextRef.current?.turnId === context.turnId &&
        !context.signal?.aborted;

      void runtime
        .run(
          {
            toolCallId: toolCall.toolCallId,
            toolName: toolCall.toolName,
            input: toolCall.input,
          },
          context,
          noteToolPortRef.current,
        )
        .then((output) => {
          if (!isStillCurrentTurn()) return;
          if (isNoteToolName(toolCall.toolName)) {
            if (toolCall.toolName === "create_note") {
              const title =
                typeof (output as { title?: unknown }).title === "string"
                  ? (output as { title: string }).title
                  : "无标题";
              toast({ body: `已创建笔记《${title}》。` });
            } else if (toolCall.toolName === "delete_note") {
              const deleted = output as {
                noteId?: unknown;
                title?: unknown;
              };
              if (typeof deleted.noteId === "string") {
                setAttachedNotes((previous) =>
                  previous.filter((note) => note.id !== deleted.noteId),
                );
              }
              const title =
                typeof deleted.title === "string" && deleted.title.trim()
                  ? deleted.title.trim()
                  : "无标题";
              toast({ body: `笔记《${title}》已移入回收站。` });
            } else if (toolCall.toolName === "restore_note") {
              const restored = output as {
                scope?: unknown;
                restored?: unknown;
                notes?: unknown;
              };
              const notes = Array.isArray(restored.notes)
                ? restored.notes
                : [];
              const count =
                typeof restored.restored === "number"
                  ? restored.restored
                  : notes.length;
              if (restored.scope === "all") {
                toast({
                  body:
                    count > 0
                      ? `已恢复 ${count} 篇回收站笔记。`
                      : "回收站没有可恢复的笔记。",
                });
              } else if (count > 1) {
                toast({ body: `已恢复 ${count} 篇回收站笔记。` });
              } else {
                const first = notes[0];
                const title =
                  first &&
                  typeof first === "object" &&
                  "title" in first &&
                  typeof first.title === "string" &&
                  first.title.trim()
                    ? first.title.trim()
                    : "无标题";
                toast({ body: `笔记《${title}》已恢复。` });
              }
            } else if (
              toolCall.toolName === "append_to_current_note" ||
              toolCall.toolName === "replace_current_note"
            ) {
              toast({ body: "已写入笔记草稿，记得保存。" });
            }
          }
          void addToolOutput({
            tool: toolCall.toolName as NoteToolName,
            toolCallId: toolCall.toolCallId,
            output,
          });
        })
        .catch((toolError) => {
          if (!isStillCurrentTurn()) return;
          const errorText =
            toolError instanceof Error && toolError.message
              ? toolError.message
              : "工具执行失败。";
          void addToolOutput({
            state: "output-error",
            tool: toolCall.toolName as NoteToolName,
            toolCallId: toolCall.toolCallId,
            errorText,
          });
        });
    },
  });

  const messagesRef = useRef(messages);
  const isBusyRef = useRef(false);
  const hasSubmittedRef = useRef(false);
  const hasStreamedRef = useRef(false);
  const onBusyChangeRef = useRef(onBusyChange);
  const onWritingChangeRef = useRef(onWritingChange);

  // Aborts network/stream work, cancels queued tools, and settles every pending
  // tool part locally to output-error without triggering auto-continuation.
  const abortActiveTurnWork = useCallback(
    (reasonText: string) => {
      const context = turnContextRef.current;
      if (context) runtime.cancelTurn(context.turnId);
      turnContextRef.current = null;
      turnGenerationRef.current += 1;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;

      for (const message of messagesRef.current) {
        if (
          message.role === "assistant" &&
          message.parts.some((part) => isPendingToolPart(part))
        ) {
          cancelledAssistantIdsRef.current.add(message.id);
        }
      }

      setMessages((currentMessages) =>
        currentMessages
          .map((message) => ({
            ...message,
            parts: settleAbortedMessageParts(
              failPendingToolParts(message.parts, reasonText),
            ),
          }))
          .filter(
            (message) =>
              message.role !== "assistant" || message.parts.length > 0,
          ),
      );
      runtime.reset();
      void stop()
        .finally(() => {
          // The SDK may insert an empty assistant message while aborting a
          // request before its first chunk; drop that placeholder once settled.
          setMessages((currentMessages) =>
            currentMessages.filter(
              (message) =>
                message.role !== "assistant" || message.parts.length > 0,
            ),
          );
        })
        .catch(() => undefined);
      isBusyRef.current = false;
      hasSubmittedRef.current = false;
      hasStreamedRef.current = false;
      onBusyChangeRef.current?.(false);
    },
    [runtime, setMessages, stop],
  );

  const stopChat = useCallback(() => {
    abortActiveTurnWork("工具调用已停止。");
  }, [abortActiveTurnWork]);

  const [draft, setDraft] = useState("");
  const [model, setModel] = useState(readStoredModel);
  const [mode, setMode] = useState<AiMode>(readStoredMode);
  const [attachedNotes, setAttachedNotes] = useState<AiAttachedNote[]>([]);
  const isNoteAttached = Boolean(
    noteId && attachedNotes.some((note) => note.id === noteId),
  );
  const otherNotes = useMemo(
    () => attachedNotes.filter((note) => note.id !== noteId),
    [attachedNotes, noteId],
  );
  const [isNotePickerOpen, setIsNotePickerOpen] = useState(false);
  const [attachments, setAttachments] = useState<AiAttachment[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [images, setImages] = useState<AiImageAttachment[]>([]);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [messageImages, setMessageImages] = useState<
    Record<string, AiImageAttachment[]>
  >({});
  const [previewImage, setPreviewImage] = useState<AiImageAttachment | null>(
    null,
  );
  const [messageAttachments, setMessageAttachments] = useState<
    Record<string, AiAttachment[]>
  >({});
  const [messageNotes, setMessageNotes] = useState<
    Record<string, AiAttachedNote[]>
  >({});
  const [previewAttachment, setPreviewAttachment] =
    useState<AiAttachment | null>(null);
  const pendingAttachmentsRef = useRef<AiAttachment[] | null>(null);
  const pendingNotesRef = useRef<AiAttachedNote[] | null>(null);
  // Attachments already sent stay in the conversation context but leave the
  // composer, so the drawer only shows what the next message will add.
  const sentAttachmentsRef = useRef<AiAttachment[]>([]);
  const pendingImagesRef = useRef<AiImageAttachment[] | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimer = useRef<number | null>(null);
  const handledErrorRef = useRef<Error | null>(null);
  const [toolTimings] = useState(() => new Map<string, ToolTiming>());
  const toolTimeoutStopRef = useRef(false);
  const [toolClock, setToolClock] = useState(() => Date.now());
  const isWritingRef = useRef(false);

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
    try {
      window.localStorage.setItem(MODE_STORAGE_KEY, mode);
    } catch {
      // Private browsing may disable storage; the selection still works.
    }
  }, [mode]);

  // Switching notes detaches the previous current note while keeping other
  // attached notes; returning to it later stays detached until reattached.
  const previousNoteIdRef = useRef<string | null>(noteId ?? null);
  useEffect(() => {
    const nextNoteId = noteId ?? null;
    const previousNoteId = previousNoteIdRef.current;
    if (previousNoteId === nextNoteId) return;
    previousNoteIdRef.current = nextNoteId;
    if (!previousNoteId) return;
    const timer = window.setTimeout(() => {
      setAttachedNotes((previous) =>
        previous.filter((note) => note.id !== previousNoteId),
      );
    }, 0);
    return () => window.clearTimeout(timer);
  }, [noteId]);

  const resetConversationContent = useCallback(() => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (turnContextRef.current) runtime.cancelTurn(turnContextRef.current.turnId);
    turnContextRef.current = null;
    turnGenerationRef.current += 1;
    cancelledAssistantIdsRef.current.clear();
    setAttachedNotes([]);
    setIsNotePickerOpen(false);
    setMessages([]);
    setAttachments([]);
    setMessageAttachments({});
    setMessageNotes({});
    setPreviewAttachment(null);
    setImages([]);
    setMessageImages({});
    setPreviewImage(null);
    pendingAttachmentsRef.current = null;
    pendingNotesRef.current = null;
    sentAttachmentsRef.current = [];
    pendingImagesRef.current = null;
    runtime.reset();
    transport.setRequestBody(null);
    toolTimings.clear();
    hasSubmittedRef.current = false;
    hasStreamedRef.current = false;
    isBusyRef.current = false;
    toolTimeoutStopRef.current = false;
    onBusyChangeRef.current?.(false);
  }, [
    runtime,
    setMessages,
    toolTimings,
    transport,
  ]);

  const restoreConversationContent = useCallback(
    (conversation: AiConversationSnapshot) => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      if (turnContextRef.current) runtime.cancelTurn(turnContextRef.current.turnId);
      turnContextRef.current = null;
      turnGenerationRef.current += 1;
      cancelledAssistantIdsRef.current.clear();
      // A persisted waiting_for_tool/input-available call will never re-run in
      // the browser; settle it as an error so opening history never deadlocks.
      setMessages(
        settleConversationToolParts(
          conversation.messages,
          "上次会话未完成的工具调用已中断。",
        ),
      );
      setMessageAttachments(conversation.messageAttachments ?? {});
      setMessageImages(conversation.messageImages ?? {});
      setMessageNotes(conversation.messageNotes ?? {});
      setAttachedNotes([]);
      setAttachments([]);
      setImages([]);
      setPreviewAttachment(null);
      setPreviewImage(null);
      sentAttachmentsRef.current = conversation.messages.reduce<AiAttachment[]>(
        (acc, message) =>
          mergeAttachments(
            acc,
            conversation.messageAttachments?.[message.id] ?? [],
          ),
        [],
      );
      pendingAttachmentsRef.current = null;
      pendingNotesRef.current = null;
      pendingImagesRef.current = null;
      runtime.reset();
      transport.setRequestBody(null);
      toolTimings.clear();
      hasSubmittedRef.current = false;
      hasStreamedRef.current = false;
      isBusyRef.current = false;
      toolTimeoutStopRef.current = false;
      onBusyChangeRef.current?.(false);
    },
    [runtime, setMessages, toolTimings, transport],
  );

  useEffect(() => {
    onBusyChangeRef.current = onBusyChange;
    onWritingChangeRef.current = onWritingChange;
  });

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  // Tool calls have no duration in the UI message stream, so time them from
  // the first render that shows the call until its output lands.
  useEffect(() => {
    const now = Date.now();
    for (const message of messages) {
      message.parts.forEach((raw, index) => {
        const part = raw as unknown as ToolPartLike;
        if (!toolNameOf(part)) return;

        const key = part.toolCallId ?? `${message.id}-${index}`;
        const timing = toolTimings.get(key);
        if (!timing) {
          toolTimings.set(key, { start: now });
          return;
        }

        const isDone =
          part.state === "output-available" || part.state === "output-error";
        if (isDone && timing.end == null) timing.end = now;
      });
    }
  }, [messages, toolTimings]);

  // Bind the attachment list captured at send time to the user message the
  // chat hook just appended, so its cards belong to that turn only.
  useEffect(() => {
    const pending = pendingAttachmentsRef.current;
    if (!pending) return;
    const lastUserMessage = [...messages].reverse().find((message) => {
      return message.role === "user";
    });
    if (!lastUserMessage) return;

    pendingAttachmentsRef.current = null;
    setMessageAttachments((previous) =>
      previous[lastUserMessage.id]
        ? previous
        : { ...previous, [lastUserMessage.id]: pending },
    );
    // The sent files leave the composer but stay in the conversation context,
    // so follow-up questions still see the converted Markdown.
    sentAttachmentsRef.current = mergeAttachments(
      sentAttachmentsRef.current,
      pending,
    );
    setAttachments([]);
  }, [messages]);

  // Same binding for images: the thumbnails stay on that user turn, the keys
  // stay in the conversation context for follow-up questions.
  useEffect(() => {
    const pending = pendingImagesRef.current;
    if (!pending) return;
    const lastUserMessage = [...messages].reverse().find((message) => {
      return message.role === "user";
    });
    if (!lastUserMessage) return;

    pendingImagesRef.current = null;
    setMessageImages((previous) =>
      previous[lastUserMessage.id]
        ? previous
        : { ...previous, [lastUserMessage.id]: pending },
    );
    setImages([]);
  }, [messages]);

  // Keep the notes attached for this turn on its user message so the
  // reference survives history reloads alongside images and file attachments.
  useEffect(() => {
    const pending = pendingNotesRef.current;
    if (!pending || pending.length === 0) return;
    const lastUserMessage = [...messages].reverse().find((message) => {
      return message.role === "user";
    });
    if (!lastUserMessage) return;

    pendingNotesRef.current = null;
    setMessageNotes((previous) =>
      previous[lastUserMessage.id]
        ? previous
        : { ...previous, [lastUserMessage.id]: pending },
    );
  }, [messages]);

  const isStreaming = status === "submitted" || status === "streaming";
  const hasPendingTool = hasPendingAssistantToolParts(messages);
  const isGenerating = isStreaming || hasPendingTool;
  const isWritingCurrentNote =
    isGenerating && hasPendingCurrentNoteWrite(messages);
  const {
    historyState,
    historyError,
    conversations,
    activeConversationId,
    ensureConversationId,
    isConversationListOpen,
    setIsConversationListOpen,
    hasLoadedConversationList,
    deletingConversationId,
    isClearingConversations,
    openConversationHistory,
    startNewConversation,
    selectConversation,
    deleteConversation,
    clearConversations,
  } = useAiConversationHistory({
    isGenerating,
    stop: stopChat,
    resetChat: resetConversationContent,
    restoreChat: restoreConversationContent,
  });
  const isAgentBusy =
    isGenerating || historyState !== "ready" || deletingConversationId !== null;

  // Keep pending tool durations moving so a long tool call never looks frozen,
  // even if the stream ended without completing the call.
  useEffect(() => {
    if (!isGenerating) return;
    const timer = window.setInterval(() => setToolClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [isGenerating]);

  const hasTimedOutTool = messages.some((message) =>
    message.parts.some((raw, index) => {
      const part = raw as unknown as ToolPartLike;
      if (!toolNameOf(part)) return false;
      if (part.state === "output-available" || part.state === "output-error") {
        return false;
      }
      const key = part.toolCallId ?? `${message.id}-${index}`;
      const timing = toolTimings.get(key);
      return Boolean(
        timing && toolClock - timing.start >= TOOL_CALL_TIMEOUT_MS,
      );
    }),
  );

  useEffect(() => {
    if (!hasTimedOutTool || toolTimeoutStopRef.current) return;
    toolTimeoutStopRef.current = true;
    abortActiveTurnWork("工具调用超时，已结束等待。");
    toast({
      body: "工具调用超时，已停止本次生成，你可以修改后继续提问。",
      type: "error",
    });
  }, [hasTimedOutTool, abortActiveTurnWork, toast]);

  const lastMessage = messages[messages.length - 1];
  const showsPendingAssistant =
    isStreaming && lastMessage?.role !== "assistant";
  const noteContext = getNoteContext();
  const displayNoteTitle =
    noteTitle?.trim() || noteContext?.title?.trim() || "";
  const hasNote = Boolean(noteId && (noteContext || displayNoteTitle));

  useEffect(() => {
    if (isGenerating) {
      hasStreamedRef.current = true;
      if (!isBusyRef.current) {
        isBusyRef.current = true;
        onBusyChange?.(true);
      }
      return;
    }
    if (!hasSubmittedRef.current) return;
    if (!hasStreamedRef.current && !error) return;
    hasSubmittedRef.current = false;
    hasStreamedRef.current = false;
    isBusyRef.current = false;
    onBusyChange?.(false);
  }, [error, isGenerating, onBusyChange]);

  useEffect(() => {
    if (isWritingCurrentNote === isWritingRef.current) return;
    isWritingRef.current = isWritingCurrentNote;
    onWritingChangeRef.current?.(isWritingCurrentNote);
  }, [isWritingCurrentNote]);

  useEffect(
    () => () => {
      if (!isWritingRef.current) return;
      isWritingRef.current = false;
      onWritingChangeRef.current?.(false);
    },
    [],
  );

  const rollbackLastMessage = useCallback(() => {
    const lastUserIndex = messages
      .map((message) => message.role)
      .lastIndexOf("user");
    if (lastUserIndex < 0) return;

    const userMessage = messages[lastUserIndex];
    const failedAssistant = messages
      .slice(lastUserIndex + 1)
      .find((message) => message.role === "assistant");
    const text = messageText(userMessage).trim();
    const failedImages = messageImages[userMessage.id] ?? [];
    const failedAttachments = messageAttachments[userMessage.id] ?? [];

    // Also remove the turn already persisted by beginAiChatTurn so reloading
    // history does not resurrect a message the UI rolled back.
    if (activeConversationId) {
      void apiRequest(`/api/ai/conversations/${activeConversationId}/rollback`, {
        method: "POST",
        body: {
          userMessageId: userMessage.id,
          ...(failedAssistant ? { assistantMessageId: failedAssistant.id } : {}),
        },
      }).catch((rollbackError: unknown) => {
        console.error("Failed to roll back AI turn on server:", rollbackError);
      });
    }

    pendingImagesRef.current = null;
    pendingAttachmentsRef.current = null;
    sentAttachmentsRef.current = sentAttachmentsRef.current.filter(
      (attachment) =>
        !failedAttachments.some((failed) => failed.id === attachment.id),
    );

    setMessages(messages.slice(0, lastUserIndex));
    setMessageImages((previous) => omitKey(previous, userMessage.id));
    setMessageAttachments((previous) => omitKey(previous, userMessage.id));
    setMessageNotes((previous) => omitKey(previous, userMessage.id));
    pendingNotesRef.current = null;

    if (text) {
      setDraft((previous) => (previous.trim() ? previous : text));
    }
    if (failedImages.length > 0) {
      setImages((previous) => [...failedImages, ...previous]);
    }
    if (failedAttachments.length > 0) {
      setAttachments((previous) => [...failedAttachments, ...previous]);
    }
  }, [
    activeConversationId,
    messages,
    messageImages,
    messageAttachments,
    setMessages,
    setDraft,
  ]);

  // A failed request leaves the user turn (and any partial reply) in the
  // transcript; put the text and attachments back into the composer instead.
  useEffect(() => {
    if (!error) {
      handledErrorRef.current = null;
      return;
    }
    if (handledErrorRef.current === error) return;
    handledErrorRef.current = error;

    // A provider connection can drop after a note tool already returned its
    // content. Keep that successful turn instead of rolling it back and
    // reporting the whole request as failed.
    if (hasCompletedNoteToolInLastTurn(messages)) {
      clearError();
      toast({
        body: "笔记操作已执行，但后续回复连接中断。",
        type: "error",
      });
      return;
    }

    // Synchronize the failed turn back into the composer once the hook reports
    // an error; defer to a microtask so state updates batch outside the effect.
    // Keep the failure visible as a toast after clearing the hook error state.
    const failureMessage = error.message || "AI 请求失败，请稍后重试。";
    queueMicrotask(() => {
      rollbackLastMessage();
      toast({ body: failureMessage, type: "error" });
      clearError();
    });
  }, [clearError, error, messages, rollbackLastMessage, toast]);

  useEffect(
    () => () => {
      // Cancel any tool queue and network requests when the panel unmounts so
      // late callbacks cannot write to another note or start ghost turns.
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      if (turnContextRef.current) runtime.cancelTurn(turnContextRef.current.turnId);
      turnContextRef.current = null;
      turnGenerationRef.current += 1;
      runtime.reset();
      if (isBusyRef.current) {
        isBusyRef.current = false;
        onBusyChangeRef.current?.(false);
      }
    },
    [runtime],
  );

  function submit(value: string) {
    const text = value.trim();
    if (!text || isAgentBusy || !isConfigured) return;
    if (images.some((image) => image.isUploading)) {
      toast({ body: "图片还在上传中，请稍候。", type: "error" });
      return;
    }
    setDraft("");
    toolTimeoutStopRef.current = false;
    setToolClock(Date.now());
    hasSubmittedRef.current = true;
    hasStreamedRef.current = false;
    isBusyRef.current = true;
    onBusyChange?.(true);

    const liveContext = getNoteContext();
    // Notes are optional request context; conversations are saved independently.
    const targetNoteId = noteId ?? null;
    const isCurrentNoteAttached = Boolean(
      targetNoteId && attachedNotes.some((note) => note.id === targetNoteId),
    );
    // Normalize the current note and extra notes into one metadata list. The
    // model fetches contents through read_note instead of receiving them here.
    const attachedNotesPayload = Array.from(
      new Map<string, AiAttachedNote>(
        attachedNotes.map((note) => [
          note.id,
          {
            id: note.id,
            title:
              note.id === targetNoteId
                ? displayNoteTitle.trim() || note.title
                : note.title,
          },
        ]),
      ).values(),
    );
    const hasAttachedNotes = attachedNotesPayload.length > 0;
    const requestAttachments = mergeAttachments(
      sentAttachmentsRef.current,
      attachments,
    );
    const conversationId = ensureConversationId();
    const assistantMessageId = crypto.randomUUID();
    if (attachedNotesPayload.length > 0) {
      pendingNotesRef.current = attachedNotesPayload.map((note) => ({
        ...note,
      }));
    } else {
      pendingNotesRef.current = null;
    }
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    turnGenerationRef.current += 1;
    turnContextRef.current = {
      turnId: crypto.randomUUID(),
      noteId: isCurrentNoteAttached ? targetNoteId : null,
      noteFolderId: liveContext?.folderId ?? null,
      activeFolderId: activeFolderId ?? null,
      userText: text,
      signal: abortController.signal,
      allowedReadNoteIds: attachedNotesPayload.map((note) => note.id),
      discoveredNoteIds: new Set<string>(),
      allowLiveDraft: isCurrentNoteAttached,
    };
    const body: TurnRequestBody = {
      conversationId,
      assistantMessageId,
      attachedNotes: hasAttachedNotes ? attachedNotesPayload : undefined,
      folderId:
        mode !== "ask" ? (activeFolderId ?? undefined) : undefined,
      attachments: requestAttachments.length
        ? requestAttachments.map((attachment) => ({
            name: attachment.name,
            content: attachment.content,
          }))
        : undefined,
      messageAttachments: attachments.length > 0 ? attachments : undefined,
      messageImages:
        images.length > 0
          ? images.map(
              ({ id, name, key, mediaType, size }) => ({
                id,
                name,
                key,
                mediaType,
                size,
              }),
            )
          : undefined,
      model: selectedModel || undefined,
      mode,
    };
    transport.setRequestBody(body);
    if (attachments.length > 0) {
      pendingAttachmentsRef.current = attachments;
    }
    if (images.length > 0) {
      pendingImagesRef.current = images;
    }

    const files = images.map((image) => ({
      type: "file" as const,
      mediaType: image.mediaType,
      filename: image.name,
      url: image.url,
    }));

    void sendMessage(
      { text, ...(files.length > 0 ? { files } : {}) },
      { body },
    ).catch(() => {
      pendingAttachmentsRef.current = null;
      pendingNotesRef.current = null;
      pendingImagesRef.current = null;
      transport.setRequestBody(null);
      turnContextRef.current = null;
      hasSubmittedRef.current = false;
      hasStreamedRef.current = false;
      isBusyRef.current = false;
      onBusyChange?.(false);
    });
  }

  async function addAttachmentFiles(files: File[] | null) {
    if (!files?.length) return;

    const uploadGeneration = turnGenerationRef.current;
    const slots = Math.max(0, MAX_ATTACHMENTS - attachments.length);
    if (slots === 0) {
      toast({
        body: `最多添加 ${MAX_ATTACHMENTS} 个附件。`,
        type: "error",
      });
      return;
    }

    const accepted = files.slice(0, slots);
    if (files.length > slots) {
      toast({
        body: `最多添加 ${MAX_ATTACHMENTS} 个附件，其余文件已忽略。`,
        type: "error",
      });
    }

    setIsUploading(true);
    try {
      for (const file of accepted) {
        if (file.size > MAX_ATTACHMENT_BYTES) {
          toast({
            body: `《${file.name}》超过 10MB，已跳过。`,
            type: "error",
          });
          continue;
        }

        const result = await uploadAttachmentFile(file);
        // Drop results that belong to a conversation the user already left.
        if (uploadGeneration !== turnGenerationRef.current) return;
        setAttachments((previous) => [
          ...previous,
          {
            id: crypto.randomUUID(),
            name: result.name,
            content: result.markdown,
            chars: result.chars,
            truncated: result.truncated,
          },
        ]);
        if (result.truncated) {
          toast({
            body: `《${result.name}》较长，已截取前 ${MAX_ATTACHMENT_CHARS.toLocaleString("zh-CN")} 个字符。`,
          });
        }
      }
    } catch (error) {
      toast({
        body:
          error instanceof Error ? error.message : "附件解析失败，请重试。",
        type: "error",
      });
    } finally {
      setIsUploading(false);
    }
  }

  async function addImageFiles(files: File[] | null) {
    if (!files?.length) return;

    const used = images.length;
    const slots = Math.max(0, MAX_IMAGES - used);
    if (slots === 0) {
      toast({
        body: `最多添加 ${MAX_IMAGES} 张图片。`,
        type: "error",
      });
      return;
    }

    const accepted = files.slice(0, slots);
    if (files.length > slots) {
      toast({
        body: `最多添加 ${MAX_IMAGES} 张图片，其余文件已忽略。`,
        type: "error",
      });
    }

    setIsUploadingImage(true);
    try {
      for (const file of accepted) {
        if (file.size > MAX_IMAGE_BYTES) {
          toast({
            body: `《${file.name}》超过 10MB，已跳过。`,
            type: "error",
          });
          continue;
        }
        const mediaType = detectImageMediaType(file.name, file.type);
        if (!mediaType) {
          toast({
            body: `《${file.name}》不是支持的图片格式（PNG / JPEG / WebP）。`,
            type: "error",
          });
          continue;
        }

        const id = crypto.randomUUID();
        setImages((previous) => [
          ...previous,
          {
            id,
            name: file.name,
            key: "",
            url: "",
            mediaType,
            size: file.size,
            isUploading: true,
          },
        ]);

        try {
          const result = await uploadImageFile(file);
          setImages((previous) =>
            previous.map((image) =>
              image.id === id
                ? {
                    ...image,
                    name: result.name,
                    key: result.key,
                    url: result.url,
                    mediaType: result.mediaType,
                    size: result.size,
                    isUploading: false,
                  }
                : image,
            ),
          );
        } catch (error) {
          setImages((previous) =>
            previous.filter((image) => image.id !== id),
          );
          throw error;
        }
      }
    } catch (error) {
      toast({
        body:
          error instanceof Error ? error.message : "图片上传失败，请重试。",
        type: "error",
      });
    } finally {
      setIsUploadingImage(false);
    }
  }

  function removeImage(id: string) {
    setImages((previous) => previous.filter((image) => image.id !== id));
  }

  function removeAttachment(id: string) {
    setAttachments((previous) =>
      previous.filter((attachment) => attachment.id !== id),
    );
  }

  async function copyMessage(message: FibernoteUIMessage) {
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

  function openToolNote(targetNoteId: string, folderId?: string) {
    onOpenNote?.(targetNoteId, folderId);
  }

  const displayError = error?.message ?? historyError ?? undefined;
  const hasChatContent = messages.length > 0 || showsPendingAssistant;

  return (
    <>
      <VStack
        height="100%"
        minHeight={0}
        gap={0}
        className="ai-panel-content"
      >
        <AiAssistantHeader
          hasNote={hasNote}
          isNoteAttached={isNoteAttached}
          noteTitle={displayNoteTitle}
          isBusy={isGenerating}
          onOpenHistory={() => void openConversationHistory()}
          onNewConversation={startNewConversation}
          onClose={onClose}
        />

        <Divider />

        <ChatLayout
          className="ai-chat"
          density="compact"
          composer={
            <AiComposer
              draft={draft}
              onDraftChange={setDraft}
              onSubmit={(value) => void submit(value)}
              onStop={stopChat}
              isStreaming={isStreaming}
              isConfigured={isConfigured}
              isUploading={isUploading}
              isUploadingImage={isUploadingImage}
              isAgentBusy={isAgentBusy}
              images={images}
              attachments={attachments}
              onRemoveImage={removeImage}
              onRemoveAttachment={removeAttachment}
              onPreviewImage={setPreviewImage}
              onAddImageFiles={(files) => void addImageFiles(files)}
              onAddAttachmentFiles={(files) => void addAttachmentFiles(files)}
              hasNote={hasNote}
              isNoteAttached={isNoteAttached}
              displayNoteTitle={displayNoteTitle}
              onAttachNote={() => {
                if (!noteId) return;
                setAttachedNotes((previous) =>
                  previous.some((note) => note.id === noteId)
                    ? previous
                    : [...previous, { id: noteId, title: displayNoteTitle }],
                );
              }}
              onDetachNote={() =>
                setAttachedNotes((previous) =>
                  previous.filter((note) => note.id !== noteId),
                )
              }
              otherNotes={otherNotes}
              onOpenOtherNotes={() => setIsNotePickerOpen(true)}
              onRemoveOtherNote={(noteIdToRemove) =>
                setAttachedNotes((previous) =>
                  previous.filter((note) => note.id !== noteIdToRemove),
                )
              }
              errorMessage={displayError}
              models={models}
              selectedModel={selectedModel}
              onModelChange={setModel}
              mode={mode}
              onModeChange={setMode}
            />
          }
          emptyState={
            <AiEmptyState
              hasNote={hasNote}
              isNoteAttached={isNoteAttached}
              isConfigured={isConfigured}
              isStreaming={isStreaming || isAgentBusy}
              isLoading={historyState === "loading"}
              onSubmit={(suggestion) => void submit(suggestion)}
            />
          }
        >
          {hasChatContent ? (
            <AiMessageList
              messages={messages}
              showsPendingAssistant={showsPendingAssistant}
              isStreaming={isStreaming}
              lastMessage={lastMessage}
              toolTimings={toolTimings}
              toolClock={toolClock}
              messageImages={messageImages}
              messageAttachments={messageAttachments}
              messageNotes={messageNotes}
              copiedId={copiedId}
              onCopyMessage={(message) => void copyMessage(message)}
              onOpenToolNote={openToolNote}
              onPreviewImage={setPreviewImage}
              onPreviewAttachment={setPreviewAttachment}
            />
          ) : null}
        </ChatLayout>

        <AiPreviewDialogs
          previewAttachment={previewAttachment}
          onPreviewAttachmentChange={setPreviewAttachment}
          previewImage={previewImage}
          onPreviewImageChange={setPreviewImage}
        />
      </VStack>

      <AiConversationListDialog
        isOpen={isConversationListOpen}
        onOpenChange={setIsConversationListOpen}
        conversations={conversations}
        activeConversationId={activeConversationId}
        isLoading={!hasLoadedConversationList}
        isBusy={
          isGenerating ||
          deletingConversationId !== null ||
          isClearingConversations
        }
        deletingConversationId={deletingConversationId}
        onSelectConversation={(id) => void selectConversation(id)}
        onDeleteConversation={deleteConversation}
        onClearConversations={clearConversations}
      />

      {isNotePickerOpen ? (
        <AiNotePickerDialog
          isOpen={isNotePickerOpen}
          onOpenChange={(open) => {
            if (!open) setIsNotePickerOpen(false);
          }}
          currentNoteId={noteId}
          initialSelectedIds={otherNotes.map((note) => note.id)}
          onConfirm={(notes) => {
            setAttachedNotes((previous) => {
              const currentNote = noteId
                ? previous.find((note) => note.id === noteId)
                : undefined;
              return currentNote ? [currentNote, ...notes] : notes;
            });
            setIsNotePickerOpen(false);
          }}
        />
      ) : null}
    </>
  );
}

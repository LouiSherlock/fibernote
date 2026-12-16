"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { lastAssistantMessageIsCompleteWithToolCalls } from "ai";
import { useQuery } from "@tanstack/react-query";
import { AlertDialog } from "@astryxdesign/core/AlertDialog";
import { ChatLayout } from "@astryxdesign/core/Chat";
import { Divider } from "@astryxdesign/core/Divider";
import { VStack } from "@astryxdesign/core/VStack";
import { useToast } from "@/hooks/use-toast";
import { ApiError, apiRequest } from "@/lib/api-client";
import {
  buildAiConversationSaveRequest,
  clearCurrentAiConversation,
  fetchCurrentAiConversation,
  saveCurrentAiConversation,
} from "@/lib/ai/conversation-client";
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
  createNoteToolRuntime,
  type NoteToolTurnContext,
} from "@/lib/ai/note-tool-runtime";
import type {
  AiAttachment,
  AiImageAttachment,
  AiMode,
  AiModelsResponse,
  SaveAiConversationRequest,
} from "@/lib/ai/types";
import { AiAssistantHeader } from "./ai-assistant-header";
import { AiComposer } from "./ai-composer";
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

type ConversationHistoryState = "loading" | "ready" | "error";

interface PendingConversationSave {
  noteId: string;
  conversationId: string | null;
  body: SaveAiConversationRequest;
}

export function AiAssistantContent({
  onClose,
  noteId,
  activeFolderId,
  noteTitle,
  getNoteContext,
  onBusyChange,
  onOpenNote,
  noteToolPort,
  preserveSessionRef: externalPreserveSessionRef,
}: AiAssistantContentProps) {
  const toast = useToast();
  const localPreserveSessionRef = useRef(false);
  const preserveSessionRef =
    externalPreserveSessionRef ?? localPreserveSessionRef;
  const getNoteContextRef = useRef(getNoteContext);
  const noteToolPortRef = useRef(noteToolPort);
  useEffect(() => {
    getNoteContextRef.current = getNoteContext;
  }, [getNoteContext]);
  useEffect(() => {
    noteToolPortRef.current = noteToolPort;
  }, [noteToolPort]);
  const [runtime] = useState(() => createNoteToolRuntime());
  const [transport] = useState(() => new FibernoteChatTransport());
  const turnContextRef = useRef<NoteToolTurnContext | null>(null);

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
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
    onToolCall: ({ toolCall }) => {
      const context = turnContextRef.current;
      if (!context) return;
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
          if (isNoteToolName(toolCall.toolName)) {
            if (toolCall.toolName === "create_note") {
              const title =
                typeof (output as { title?: unknown }).title === "string"
                  ? (output as { title: string }).title
                  : "无标题";
              toast({ body: `已创建笔记《${title}》。` });
            } else if (toolCall.toolName === "open_note") {
              // The workspace preserves the live conversation when opening a
              // note; the binding effect attaches it if it was unbound.
            } else {
              // The automatic follow-up request reuses this body object, so
              // refresh the attached draft before it is serialized.
              const live = getNoteContextRef.current();
              if (live) {
                transport.updateAttachedNote({
                  title: live.title,
                  content: live.content,
                });
              }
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

  const [draft, setDraft] = useState("");
  const [model, setModel] = useState(readStoredModel);
  const [mode, setMode] = useState<AiMode>(readStoredMode);
  const [isNoteAttached, setIsNoteAttached] = useState(false);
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
  const [previewAttachment, setPreviewAttachment] =
    useState<AiAttachment | null>(null);
  const pendingAttachmentsRef = useRef<AiAttachment[] | null>(null);
  // Attachments already sent stay in the conversation context but leave the
  // composer, so the drawer only shows what the next message will add.
  const sentAttachmentsRef = useRef<AiAttachment[]>([]);
  const pendingImagesRef = useRef<AiImageAttachment[] | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimer = useRef<number | null>(null);
  const isBusyRef = useRef(false);
  const handledErrorRef = useRef<string | null>(null);
  const hasSubmittedRef = useRef(false);
  const hasStreamedRef = useRef(false);
  const [toolTimings] = useState(() => new Map<string, ToolTiming>());
  const toolTimeoutStopRef = useRef(false);
  const [toolClock, setToolClock] = useState(() => Date.now());
  const [historyState, setHistoryState] = useState<ConversationHistoryState>(
    () => (noteId ? "loading" : "ready"),
  );
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [isNewConversationDialogOpen, setIsNewConversationDialogOpen] =
    useState(false);
  const [isClearingConversation, setIsClearingConversation] = useState(false);

  const loadedNoteRef = useRef<string | null | undefined>(undefined);
  const loadAbortedRef = useRef(false);
  const conversationIdRef = useRef<string | null>(null);
  const conversationNoteIdRef = useRef<string | null>(null);
  const historyStateRef = useRef(historyState);
  const snapshotRef = useRef<{
    messages: FibernoteUIMessage[];
    messageAttachments: Record<string, AiAttachment[]>;
    messageImages: Record<string, AiImageAttachment[]>;
  }>({ messages: [], messageAttachments: {}, messageImages: {} });
  const pendingSaveRef = useRef<PendingConversationSave | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const saveDrainRef = useRef<Promise<void> | null>(null);
  const ignoreSavesRef = useRef(false);
  const skipSaveRef = useRef(false);
  const queueSaveRef = useRef<() => void>(() => {});
  const setChatMessagesRef = useRef(setMessages);
  const onBusyChangeRef = useRef(onBusyChange);
  const resetConversationStateRef = useRef<() => void>(() => {});

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  useEffect(() => {
    historyStateRef.current = historyState;
  }, [historyState]);

  useEffect(() => {
    snapshotRef.current = { messages, messageAttachments, messageImages };
  }, [messages, messageAttachments, messageImages]);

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

  const resetConversationState = useCallback(() => {
    stop();
    setMessages([]);
    setIsNoteAttached(false);
    setAttachments([]);
    setMessageAttachments({});
    setPreviewAttachment(null);
    setImages([]);
    setMessageImages({});
    setPreviewImage(null);
    pendingAttachmentsRef.current = null;
    sentAttachmentsRef.current = [];
    pendingImagesRef.current = null;
    runtime.reset();
    transport.setRequestBody(null);
    turnContextRef.current = null;
    toolTimings.clear();
    hasSubmittedRef.current = false;
    hasStreamedRef.current = false;
    isBusyRef.current = false;
    toolTimeoutStopRef.current = false;
    onBusyChange?.(false);
    conversationIdRef.current = null;
    conversationNoteIdRef.current = null;
    skipSaveRef.current = false;
  }, [
    onBusyChange,
    runtime,
    setMessages,
    stop,
    toolTimings,
    transport,
  ]);

  const drainSaveQueue = useCallback(() => {
    if (saveDrainRef.current) return saveDrainRef.current;

    const drain = (async () => {
      while (pendingSaveRef.current) {
        const pending = pendingSaveRef.current;
        pendingSaveRef.current = null;
        if (ignoreSavesRef.current) continue;

        const conversationId =
          conversationNoteIdRef.current === pending.noteId
            ? conversationIdRef.current
            : pending.conversationId;
        try {
          const result = await saveCurrentAiConversation(pending.noteId, {
            ...pending.body,
            conversationId,
          });
          if (conversationNoteIdRef.current === pending.noteId) {
            conversationIdRef.current = result.conversation.id;
          }
        } catch (saveError) {
          if (
            saveError instanceof ApiError &&
            saveError.code === "conversation_not_found"
          ) {
            if (conversationNoteIdRef.current === pending.noteId) {
              conversationIdRef.current = null;
              pendingSaveRef.current = { ...pending, conversationId: null };
              continue;
            }
          }
          if (!(saveError instanceof ApiError && saveError.status === 401)) {
            toast({ body: "AI 会话历史保存失败。", type: "error" });
          }
        }
      }
    })();

    saveDrainRef.current = drain;
    const clearDrain = () => {
      if (saveDrainRef.current === drain) saveDrainRef.current = null;
    };
    void drain.then(clearDrain, clearDrain);
    return drain;
  }, [toast]);

  const queueConversationSave = useCallback(() => {
    if (ignoreSavesRef.current) return;
    if (historyStateRef.current !== "ready") return;
    const targetNoteId = conversationNoteIdRef.current;
    if (!targetNoteId) return;
    const snapshot = snapshotRef.current;
    if (snapshot.messages.length === 0) return;

    pendingSaveRef.current = {
      noteId: targetNoteId,
      conversationId: conversationIdRef.current,
      body: buildAiConversationSaveRequest({
        conversationId: conversationIdRef.current,
        messages: snapshot.messages,
        messageAttachments: snapshot.messageAttachments,
        messageImages: snapshot.messageImages,
      }),
    };
    void drainSaveQueue();
  }, [drainSaveQueue]);

  useEffect(() => {
    queueSaveRef.current = queueConversationSave;
  }, [queueConversationSave]);

  useEffect(() => {
    setChatMessagesRef.current = setMessages;
    onBusyChangeRef.current = onBusyChange;
    resetConversationStateRef.current = resetConversationState;
  });

  // Flush a pending debounce when the panel unmounts or the page is hidden.
  useEffect(() => {
    const flush = () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      queueSaveRef.current();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      flush();
    };
  }, []);

  // Load the current conversation whenever the selected note changes. Opening a
  // note through a tool keeps the live conversation bound to its original note.
  // eslint-disable-next-line react-hooks/immutability
  useEffect(() => {
    const isSameNote = loadedNoteRef.current === noteId;
    // Development StrictMode aborts and re-runs effects; restart that load
    // instead of treating the second run as an already-loaded note.
    if (isSameNote && !loadAbortedRef.current) return;
    const isRestart = isSameNote;
    const hadPrevious = !isSameNote && loadedNoteRef.current !== undefined;
    loadedNoteRef.current = noteId;
    loadAbortedRef.current = false;

    if (
      !isRestart &&
      hadPrevious &&
      (preserveSessionRef.current || conversationNoteIdRef.current === noteId)
    ) {
      preserveSessionRef.current = false;
      // Opening a note from a tool result keeps the conversation. Selecting
      // the note that an unbound conversation was just attached to should
      // also keep it instead of reloading and racing its first save.
      setIsNoteAttached(false);
      transport.setRequestBody(null);
      hasSubmittedRef.current = false;
      hasStreamedRef.current = false;
      isBusyRef.current = false;
      onBusyChangeRef.current?.(false);
      return;
    }

    if (!isRestart && hadPrevious) {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      queueSaveRef.current();
      resetConversationStateRef.current();
    }

    setHistoryError(null);
    if (!noteId) {
      conversationIdRef.current = null;
      conversationNoteIdRef.current = null;
      const timer = window.setTimeout(() => setHistoryState("ready"), 0);
      return () => {
        loadAbortedRef.current = true;
        window.clearTimeout(timer);
      };
    }

    const loadingTimer = window.setTimeout(
      () => setHistoryState("loading"),
      0,
    );
    const controller = new AbortController();
    let cancelled = false;

    void fetchCurrentAiConversation(noteId, controller.signal)
      .then((response) => {
        window.clearTimeout(loadingTimer);
        if (cancelled) return;
        const conversation = response.conversation;
        conversationNoteIdRef.current = noteId;
        conversationIdRef.current = conversation?.id ?? null;

        if (conversation) {
          setChatMessagesRef.current(conversation.messages);
          setMessageAttachments(conversation.messageAttachments ?? {});
          setMessageImages(conversation.messageImages ?? {});
          sentAttachmentsRef.current = conversation.messages.reduce<
            AiAttachment[]
          >(
            (acc, message) =>
              mergeAttachments(
                acc,
                conversation.messageAttachments?.[message.id] ?? [],
              ),
            [],
          );
          skipSaveRef.current = conversation.messages.length > 0;
        } else {
          sentAttachmentsRef.current = [];
          skipSaveRef.current = false;
        }

        pendingAttachmentsRef.current = null;
        pendingImagesRef.current = null;
        runtime.reset();
        transport.setRequestBody(null);
        turnContextRef.current = null;
        toolTimings.clear();
        hasSubmittedRef.current = false;
        hasStreamedRef.current = false;
        isBusyRef.current = false;
        onBusyChangeRef.current?.(false);
        setHistoryState("ready");
      })
      .catch((loadError) => {
        window.clearTimeout(loadingTimer);
        if (cancelled) return;
        if (
          loadError instanceof DOMException &&
          loadError.name === "AbortError"
        ) {
          return;
        }
        setHistoryError(
          loadError instanceof Error && loadError.message
            ? loadError.message
            : "AI 对话历史加载失败。",
        );
        setHistoryState("error");
      });

    return () => {
      cancelled = true;
      loadAbortedRef.current = true;
      window.clearTimeout(loadingTimer);
      controller.abort();
    };
  }, [noteId, preserveSessionRef, runtime, transport, toolTimings]);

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

  const isStreaming = status === "submitted" || status === "streaming";
  const hasPendingTool = messages.some((message) =>
    message.parts.some((raw) => {
      const part = raw as unknown as ToolPartLike;
      return (
        toolNameOf(part) !== "" &&
        part.state !== "output-available" &&
        part.state !== "output-error"
      );
    }),
  );
  const isGenerating = isStreaming || hasPendingTool;
  const isAgentBusy =
    isGenerating || historyState !== "ready" || isClearingConversation;

  // A chat started without a selected note becomes bound as soon as a note
  // tool creates or opens a note, so its history has a place to live.
  useEffect(() => {
    if (conversationNoteIdRef.current || historyState !== "ready") return;
    let boundNoteId: string | null = null;
    for (const message of messages) {
      if (message.role !== "assistant") continue;
      for (const raw of message.parts) {
        const part = raw as unknown as ToolPartLike;
        const name = toolNameOf(part);
        if (
          (name !== "create_note" && name !== "open_note") ||
          part.state !== "output-available" ||
          !part.output ||
          typeof part.output !== "object"
        ) {
          continue;
        }
        const candidate = (part.output as { noteId?: unknown }).noteId;
        if (typeof candidate === "string") boundNoteId = candidate;
      }
    }
    if (!boundNoteId) return;
    if (noteId && boundNoteId !== noteId) return;
    conversationNoteIdRef.current = boundNoteId;
    conversationIdRef.current = null;
    skipSaveRef.current = false;
  }, [historyState, messages, noteId]);

  // Persist after the turn settles, debouncing the message and attachment
  // updates that arrive together at the end of a stream/tool continuation.
  useEffect(() => {
    if (historyState !== "ready") return;
    if (isGenerating || isClearingConversation) return;
    if (!conversationNoteIdRef.current || messages.length === 0) return;
    if (skipSaveRef.current) {
      skipSaveRef.current = false;
      return;
    }

    if (saveTimerRef.current !== null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      queueSaveRef.current();
    }, 400);
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [
    historyState,
    isClearingConversation,
    isGenerating,
    messageAttachments,
    messageImages,
    messages,
  ]);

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
    if (isStreaming) stop();
    toast({
      body: isStreaming
        ? "工具调用超时，已停止本次生成，请重试。"
        : "工具调用未完成，请重试。",
      type: "error",
    });
  }, [hasTimedOutTool, isStreaming, stop, toast]);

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

  const rollbackLastMessage = useCallback(() => {
    const lastUserIndex = messages
      .map((message) => message.role)
      .lastIndexOf("user");
    if (lastUserIndex < 0) return;

    const userMessage = messages[lastUserIndex];
    const text = messageText(userMessage).trim();
    const failedImages = messageImages[userMessage.id] ?? [];
    const failedAttachments = messageAttachments[userMessage.id] ?? [];

    pendingImagesRef.current = null;
    pendingAttachmentsRef.current = null;
    sentAttachmentsRef.current = sentAttachmentsRef.current.filter(
      (attachment) =>
        !failedAttachments.some((failed) => failed.id === attachment.id),
    );

    setMessages(messages.slice(0, lastUserIndex));
    setMessageImages((previous) => omitKey(previous, userMessage.id));
    setMessageAttachments((previous) => omitKey(previous, userMessage.id));

    if (text) {
      setDraft((previous) => (previous.trim() ? previous : text));
    }
    if (failedImages.length > 0) {
      setImages((previous) => [...failedImages, ...previous]);
    }
    if (failedAttachments.length > 0) {
      setAttachments((previous) => [...failedAttachments, ...previous]);
    }
  }, [messages, messageImages, messageAttachments, setMessages]);

  // A failed request leaves the user turn (and any partial reply) in the
  // transcript; put the text and attachments back into the composer instead.
  useEffect(() => {
    if (!error) {
      handledErrorRef.current = null;
      return;
    }
    if (handledErrorRef.current === error.message) return;
    handledErrorRef.current = error.message;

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
    // an error; this intentionally rolls back messages after render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    rollbackLastMessage();
  }, [clearError, error, messages, rollbackLastMessage, toast]);

  useEffect(
    () => () => {
      if (isBusyRef.current) {
        isBusyRef.current = false;
        onBusyChange?.(false);
      }
    },
    [onBusyChange],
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
    const attachedContext = isNoteAttached ? liveContext : null;
    // No selected note means the conversation is unbound and temporary until
    // a note tool creates or opens one and binds it explicitly.
    const targetNoteId = noteId ?? null;
    const requestAttachments = mergeAttachments(
      sentAttachmentsRef.current,
      attachments,
    );
    turnContextRef.current = {
      turnId: crypto.randomUUID(),
      noteId: targetNoteId,
      noteFolderId: liveContext?.folderId ?? null,
      activeFolderId: activeFolderId ?? null,
      userText: text,
    };
    const body: TurnRequestBody = {
      noteId: targetNoteId ?? undefined,
      folderId: activeFolderId ?? undefined,
      note: attachedContext
        ? { title: attachedContext.title, content: attachedContext.content }
        : undefined,
      attachments: requestAttachments.length
        ? requestAttachments.map((attachment) => ({
            name: attachment.name,
            content: attachment.content,
          }))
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

  async function confirmNewConversation() {
    if (isClearingConversation || isGenerating) return;
    const targetNoteId = conversationNoteIdRef.current ?? noteId ?? null;

    setIsClearingConversation(true);
    ignoreSavesRef.current = true;
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingSaveRef.current = null;
    stop();

    try {
      if (saveDrainRef.current) await saveDrainRef.current;
      if (targetNoteId) await clearCurrentAiConversation(targetNoteId);
    } catch (clearError) {
      ignoreSavesRef.current = false;
      setIsClearingConversation(false);
      toast({
        body:
          clearError instanceof Error && clearError.message
            ? clearError.message
            : "清空会话失败，请重试。",
        type: "error",
      });
      return;
    }

    resetConversationState();
    conversationNoteIdRef.current = noteId ?? null;
    ignoreSavesRef.current = false;
    setIsNewConversationDialogOpen(false);
    setIsClearingConversation(false);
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
          hasMessages={messages.length > 0}
          isBusy={isAgentBusy}
          onNewConversation={() => setIsNewConversationDialogOpen(true)}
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
              onStop={stop}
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
              onAttachNote={() => setIsNoteAttached(true)}
              onDetachNote={() => setIsNoteAttached(false)}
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

      <AlertDialog
        isOpen={isNewConversationDialogOpen}
        onOpenChange={(open) => {
          if (!open && !isClearingConversation) {
            setIsNewConversationDialogOpen(false);
          }
        }}
        title="开始新会话？"
        description="新会话将删除当前会话的所有消息和附件，且无法恢复。"
        actionLabel="清空并开始新会话"
        cancelLabel="取消"
        actionVariant="destructive"
        isActionLoading={isClearingConversation}
        onAction={() => void confirmNewConversation()}
      />
    </>
  );
}

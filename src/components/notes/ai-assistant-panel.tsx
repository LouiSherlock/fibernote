"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import { useChat } from "@ai-sdk/react";
import {
  DefaultChatTransport,
  isTextUIPart,
  lastAssistantMessageIsCompleteWithToolCalls,
} from "ai";
import { useQuery } from "@tanstack/react-query";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Button } from "@astryxdesign/core/Button";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import {
  ChatComposer,
  ChatComposerDrawer,
  ChatComposerInput,
  ChatLayout,
  ChatMessage,
  ChatMessageBubble,
  ChatMessageList,
  ChatSendButton,
  ChatToolCalls,
  useChatComposerContext,
} from "@astryxdesign/core/Chat";
import { Divider } from "@astryxdesign/core/Divider";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { LayoutPanel } from "@astryxdesign/core/Layout";
import { Markdown } from "@astryxdesign/core/Markdown";
import { Selector } from "@astryxdesign/core/Selector";
import { StackItem } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { Thumbnail } from "@astryxdesign/core/Thumbnail";
import { useToast } from "@/hooks/use-toast";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { rtlStyles } from "@astryxdesign/core/utils";
import {
  Check,
  ChevronRight,
  Copy,
  FileText,
  LoaderCircle,
  Paperclip,
  Plus,
  Sparkles,
} from "lucide-react";
import { AdaptiveDialog } from "@/components/common/adaptive-dialog";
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
  noteToolPresentation,
  type FibernoteUIMessage,
  type NoteToolName,
} from "@/lib/ai/note-tools";
import {
  createNoteToolRuntime,
  type NoteToolPort,
  type NoteToolTurnContext,
} from "@/lib/ai/note-tool-runtime";
import type {
  AiAttachment,
  AiAttachmentResponse,
  AiImageAttachment,
  AiImageUploadResponse,
  AiMode,
  AiModelsResponse,
  AiNoteContext,
} from "@/lib/ai/types";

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
  activeFolderId?: string | null;
  noteTitle?: string;
  getNoteContext: () => AiNoteContext | null;
  onBusyChange?: (busy: boolean) => void;
  onOpenNote?: (noteId: string, folderId?: string) => void;
  noteToolPort: NoteToolPort;
  preserveSessionRef?: MutableRefObject<boolean>;
}

interface AiAssistantContentProps {
  onClose: () => void;
  noteId: string | null;
  activeFolderId?: string | null;
  noteTitle?: string;
  getNoteContext: () => AiNoteContext | null;
  onBusyChange?: (busy: boolean) => void;
  onOpenNote?: (noteId: string, folderId?: string) => void;
  noteToolPort: NoteToolPort;
  preserveSessionRef?: MutableRefObject<boolean>;
}

interface TurnRequestBody {
  noteId?: string;
  folderId?: string;
  note?: { title: string; content: string };
  attachments?: { name: string; content: string }[];
  model?: string;
  mode: AiMode;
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

/**
 * Automatic tool continuation does not reuse sendMessage's body, so every
 * request reads the current turn config (note, model, mode, attachments).
 */
class FibernoteChatTransport extends DefaultChatTransport<FibernoteUIMessage> {
  private requestBody: TurnRequestBody | null = null;

  constructor() {
    super({
      api: "/api/ai/chat",
      fetch: aiFetch,
      prepareSendMessagesRequest: ({ messages }) => ({
        body: {
          ...(this.requestBody ?? {}),
          messages,
        },
      }),
    });
  }

  setRequestBody(body: TurnRequestBody | null) {
    this.requestBody = body;
  }

  updateAttachedNote(note: { title: string; content: string }) {
    if (this.requestBody?.note) {
      this.requestBody.note = {
        title: note.title,
        content: note.content,
      };
    }
  }
}

async function uploadAttachmentFile(file: File): Promise<AiAttachmentResponse> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/ai/attachments", { method: "POST", body });
  if (response.status === 401) {
    window.dispatchEvent(new Event("cloud-notes:unauthorized"));
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(data?.error ?? "附件解析失败，请重试。");
  }
  return (await response.json()) as AiAttachmentResponse;
}

async function uploadImageFile(file: File): Promise<AiImageUploadResponse> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetch("/api/ai/images", { method: "POST", body });
  if (response.status === 401) {
    window.dispatchEvent(new Event("cloud-notes:unauthorized"));
  }
  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(data?.error ?? "图片上传失败，请重试。");
  }
  return (await response.json()) as AiImageUploadResponse;
}

function AttachmentReferenceCard({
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

function mergeAttachments(base: AiAttachment[], extra: AiAttachment[]) {
  const seen = new Set<string>();
  const merged: AiAttachment[] = [];
  for (const attachment of [...base, ...extra]) {
    if (seen.has(attachment.id)) continue;
    seen.add(attachment.id);
    merged.push(attachment);
  }
  // The request schema accepts at most MAX_ATTACHMENTS; older files fall out
  // of the context window first.
  return merged.slice(-MAX_ATTACHMENTS);
}

function omitKey<T>(record: Record<string, T>, key: string) {
  const next = { ...record };
  delete next[key];
  return next;
}

/**
 * Keeps the composer's normal canSend behavior but also blocks send while an
 * attachment upload is still running. The stop state stays clickable.
 */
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
      isDisabled={
        isUploading || isBusy || !(context?.canSend ?? false)
      }
    />
  );
}

function messageText(message: FibernoteUIMessage) {
  return message.parts
    .filter(isTextUIPart)
    .map((part) => part.text)
    .join("");
}

interface ToolPartLike {
  type: string;
  state?: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
  toolName?: string;
  toolCallId?: string;
}

interface ToolTiming {
  start: number;
  end?: number;
}

interface ToolStatusRow {
  key: string;
  name: string;
  label: string;
  noteId?: string;
  folderId?: string;
  isError?: boolean;
  isPending?: boolean;
  durationMs?: number;
}

// The chat route has a 60 second budget. A tool call that never leaves its
// input/tool state would otherwise spin forever with no feedback.
const TOOL_CALL_TIMEOUT_MS = 60_000;
const TOOL_SLOW_HINT_MS = 10_000;

function toolNameOf(part: ToolPartLike) {
  if (part.type === "dynamic-tool") return part.toolName ?? "";
  if (part.type.startsWith("tool-")) return part.type.slice("tool-".length);
  return "";
}

function formatToolDuration(durationMs: number) {
  return durationMs < 1000
    ? `${Math.max(1, Math.round(durationMs))}ms`
    : `${(durationMs / 1000).toFixed(1)}s`;
}

function toolStatuses(
  message: FibernoteUIMessage,
  timings: Map<string, ToolTiming>,
  now: number,
): ToolStatusRow[] {
  const rows: ToolStatusRow[] = [];

  message.parts.forEach((raw, index) => {
    const part = raw as unknown as ToolPartLike;
    const name = toolNameOf(part);
    if (!name) return;

    const key = part.toolCallId ?? `${message.id}-${index}`;
    const timing = timings.get(key);
    const elapsedMs = timing ? Math.max(0, now - timing.start) : 0;
    const durationMs =
      timing?.end != null ? Math.max(0, timing.end - timing.start) : undefined;
    const isTimedOut =
      timing?.end == null && elapsedMs >= TOOL_CALL_TIMEOUT_MS;
    const presentation = isNoteToolName(name)
      ? noteToolPresentation[name]
      : null;
    const push = (
      row: Omit<ToolStatusRow, "key" | "name" | "durationMs">,
    ) =>
      rows.push({
        key,
        name: presentation?.label ?? name,
        durationMs,
        ...row,
      });
    const pendingLabel = (fallback: string) =>
      elapsedMs >= TOOL_SLOW_HINT_MS
        ? `${fallback}（已等待 ${formatToolDuration(elapsedMs)}）`
        : fallback;

    if (isTimedOut) {
      push({ label: "工具调用超时，请重试", isError: true });
      return;
    }

    if (part.state === "output-error") {
      push({
        label: part.errorText || presentation?.errorFallback || "调用失败",
        isError: true,
      });
      return;
    }

    if (part.state !== "output-available") {
      push({
        label: pendingLabel(presentation?.pending ?? "调用中…"),
        isPending: true,
      });
      return;
    }

    if (!presentation) {
      push({ label: "已完成" });
      return;
    }

    const output =
      part.output && typeof part.output === "object"
        ? (part.output as Record<string, unknown>)
        : null;
    push({
      label: presentation.successLabel(output),
      noteId:
        typeof output?.noteId === "string" ? output.noteId : undefined,
      folderId:
        typeof output?.folderId === "string" ? output.folderId : undefined,
    });
  });

  return rows;
}

function hasCompletedNoteToolInLastTurn(messages: FibernoteUIMessage[]) {
  const lastUserIndex = messages
    .map((message) => message.role)
    .lastIndexOf("user");
  if (lastUserIndex < 0) return false;

  return messages.slice(lastUserIndex + 1).some(
    (message) =>
      message.role === "assistant" &&
      message.parts.some((raw) => {
        const part = raw as unknown as ToolPartLike;
        if (!isNoteToolName(toolNameOf(part))) return false;
        return (
          part.state === "output-available" || part.state === "output-error"
        );
      }),
  );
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

const MODE_STORAGE_KEY = "fibernote.ai.mode";

const MODE_OPTIONS: { value: AiMode; label: string }[] = [
  { value: "ask", label: "询问" },
  { value: "edit", label: "编辑" },
];

function readStoredMode(): AiMode {
  if (typeof window === "undefined") return "edit";
  try {
    return window.localStorage.getItem(MODE_STORAGE_KEY) === "ask"
      ? "ask"
      : "edit";
  } catch {
    return "edit";
  }
}

export function AiAssistantPanel({
  isOpen,
  isNarrow = false,
  onClose,
  noteId,
  activeFolderId,
  noteTitle,
  getNoteContext,
  onBusyChange,
  onOpenNote,
  noteToolPort,
  preserveSessionRef,
}: AiAssistantPanelProps) {
  const contentProps = {
    onClose,
    noteId,
    activeFolderId,
    noteTitle,
    getNoteContext,
    onBusyChange,
    onOpenNote,
    noteToolPort,
    preserveSessionRef,
  };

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
        <AiAssistantContent {...contentProps} />
      </BottomSheet>
    );
  }

  if (!isOpen) return null;

  return (
    <LayoutPanel
      width="min(680px, 36vw)"
      padding={0}
      hasDivider
      label="AI 助手"
      role="complementary"
      isScrollable={false}
      className="ai-panel"
    >
      <AiAssistantContent {...contentProps} />
    </LayoutPanel>
  );
}

function AiAssistantContent({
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
  const [previewAttachment, setPreviewAttachment] = useState<AiAttachment | null>(
    null,
  );
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingAttachmentsRef = useRef<AiAttachment[] | null>(null);
  // Attachments already sent stay in the conversation context but leave the
  // composer, so the drawer only shows what the next message will add.
  const sentAttachmentsRef = useRef<AiAttachment[]>([]);
  const pendingImagesRef = useRef<AiImageAttachment[] | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const previousNoteId = useRef(noteId);
  const copyTimer = useRef<number | null>(null);
  const isBusyRef = useRef(false);
  const handledErrorRef = useRef<string | null>(null);
  const hasSubmittedRef = useRef(false);
  const hasStreamedRef = useRef(false);
  const [toolTimings] = useState(() => new Map<string, ToolTiming>());
  const toolTimeoutStopRef = useRef(false);
  const [toolClock, setToolClock] = useState(() => Date.now());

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

  // One-shot signal from the workspace when a tool opens a note.
  // eslint-disable-next-line react-hooks/immutability
  useEffect(() => {
    if (previousNoteId.current === noteId) return;
    previousNoteId.current = noteId;

    if (preserveSessionRef.current) {
      preserveSessionRef.current = false;
      // Opening a note from a tool result keeps the conversation. Only the
      // attached-note context is dropped, because it pointed at another note.
      setIsNoteAttached(false);
      transport.setRequestBody(null);
      hasSubmittedRef.current = false;
      hasStreamedRef.current = false;
      isBusyRef.current = false;
      onBusyChange?.(false);
      return;
    }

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
    onBusyChange?.(false);
  }, [
    noteId,
    preserveSessionRef,
    runtime,
    setMessages,
    stop,
    transport,
    onBusyChange,
    images,
    messageImages,
    toolTimings,
  ]);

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
  const isAgentBusy = isStreaming || hasPendingTool;

  // Keep pending tool durations moving so a long tool call never looks frozen,
  // even if the stream ended without completing the call.
  useEffect(() => {
    if (!isStreaming && !hasPendingTool) return;
    const timer = window.setInterval(() => setToolClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasPendingTool, isStreaming]);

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
    if (isAgentBusy) {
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
  }, [isAgentBusy, error, onBusyChange]);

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
  }, [
    clearError,
    error,
    messages,
    rollbackLastMessage,
    toast,
  ]);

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
    const targetNoteId = noteId ?? liveContext?.id ?? null;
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
        body: error instanceof Error ? error.message : "附件解析失败，请重试。",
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
        body: error instanceof Error ? error.message : "图片上传失败，请重试。",
        type: "error",
      });
    } finally {
      setIsUploadingImage(false);
    }
  }

  function removeImage(id: string) {
    setImages((previous) => previous.filter((image) => image.id !== id));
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

  const composer = (
    <ChatComposer
      value={draft}
      onChange={setDraft}
      onSubmit={(value) => void submit(value)}
      onStop={stop}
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
        images.length > 0 || attachments.length > 0 ? (
          <ChatComposerDrawer>
            {images.map((image) => (
              <Thumbnail
                key={image.id}
                src={image.url || undefined}
                alt={image.name}
                label={image.name}
                isLoading={image.isUploading}
                onClick={
                  image.url ? () => setPreviewImage(image) : undefined
                }
                onRemove={() => removeImage(image.id)}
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
                onRemove={() =>
                  setAttachments((previous) =>
                    previous.filter((item) => item.id !== attachment.id),
                  )
                }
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
              void addImageFiles(files.filter(isImage));
              void addAttachmentFiles(files.filter((file) => !isImage(file)));
            }}
          />
          {hasNote && isNoteAttached ? (
            <Token
              label={shortTitle(displayNoteTitle)}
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
          ) : null}
          <IconButton
            label="添加附件"
            tooltip="添加附件"
            icon={
              <Icon icon={isUploading ? LoaderCircle : Paperclip} />
            }
            variant="ghost"
            size="sm"
            isDisabled={
              isStreaming ||
              isUploading ||
              isUploadingImage ||
              (attachments.length >= MAX_ATTACHMENTS &&
                images.length >= MAX_IMAGES)
            }
            onClick={() => fileInputRef.current?.click()}
          />
        </>
      }
      status={
        error?.message
          ? { type: "error", message: error.message }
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
              onChange={setModel}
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
            onChange={(value) => setMode(value === "ask" ? "ask" : "edit")}
            options={MODE_OPTIONS}
            isDisabled={isAgentBusy}
          />
        </HStack>
      }
    />
  );

  const emptyState = (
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
              onClick={() => void submit(suggestion)}
            />
          ))}
        </HStack>
      ) : null}
    </VStack>
  );

  return (
    <VStack
      height="100%"
      minHeight={0}
      gap={0}
      className="ai-panel-content"
    >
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
                  ? "已连接当前笔记"
                  : "未附加当前笔记"
                : "未选择笔记"}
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
            isDisabled={!messages.length || isAgentBusy}
            onClick={() => {
              stop();
              setMessages([]);
              setAttachments([]);
              setMessageAttachments({});
              setPreviewAttachment(null);
              pendingAttachmentsRef.current = null;
              sentAttachmentsRef.current = [];
              runtime.reset();
              transport.setRequestBody(null);
              turnContextRef.current = null;
              toolTimings.clear();
              hasSubmittedRef.current = false;
              hasStreamedRef.current = false;
              isBusyRef.current = false;
              onBusyChange?.(false);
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
            {messages.map((message) => {
              const text = messageText(message);
              const tools = toolStatuses(
                message,
                toolTimings,
                toolClock,
              );
              const isStreamingMessage =
                isStreaming && message.id === lastMessage?.id;
              const sentAttachments = messageAttachments[message.id] ?? [];
              const sentImages = messageImages[message.id] ?? [];

              return (
                <ChatMessage
                  key={message.id}
                  sender={message.role === "user" ? "user" : "assistant"}
                  metadata={
                    message.role === "assistant" &&
                    text &&
                    !isStreamingMessage ? (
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
                  {sentImages.length > 0 || sentAttachments.length > 0 ? (
                    <ChatMessageBubble
                      variant="ghost"
                      width="100%"
                      className="ai-attachment-bubble"
                    >
                      <VStack gap={1.5} width="100%" hAlign="end">
                        {sentImages.length > 0 ? (
                          <HStack gap={1.5} wrap="wrap" hAlign="end">
                            {sentImages.map((image) => (
                              <Thumbnail
                                key={image.id}
                                src={image.url}
                                alt={image.name}
                                label={image.name}
                                onClick={() => setPreviewImage(image)}
                              />
                            ))}
                          </HStack>
                        ) : null}
                        {sentAttachments.map((attachment) => (
                          <AttachmentReferenceCard
                            key={attachment.id}
                            attachment={attachment}
                            onOpen={() => setPreviewAttachment(attachment)}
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
                            errorMessage: tool.isError
                              ? tool.label
                              : undefined,
                            stats:
                              tool.noteId && onOpenNote ? (
                                <Button
                                  label="打开"
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => {
                                    // Opening a note from a tool result must not
                                    // wipe the conversation; flag the change so
                                    // the note-switch reset skips the messages.
                                    if (tool.noteId !== noteId) {
                                      preserveSessionRef.current = true;
                                    }
                                    onOpenNote(tool.noteId!, tool.folderId);
                                  }}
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
        ) : null}
      </ChatLayout>

      <AdaptiveDialog
        isOpen={previewAttachment !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewAttachment(null);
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
              onClick={() => setPreviewAttachment(null)}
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
          if (!open) setPreviewImage(null);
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
              onClick={() => setPreviewImage(null)}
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
    </VStack>
  );
}

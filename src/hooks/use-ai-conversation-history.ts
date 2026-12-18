"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { ApiError } from "@/lib/api-client";
import {
  buildAiConversationSaveRequest,
  clearAiConversations,
  createAiConversation,
  deleteAiConversation,
  fetchAiConversation,
  listAiConversations,
  saveAiConversation,
} from "@/lib/ai/conversation-client";
import type {
  AiAttachment,
  AiAttachedNote,
  AiConversationSnapshot,
  AiConversationSummary,
  AiImageAttachment,
  SaveAiConversationRequest,
} from "@/lib/ai/types";
import type { FibernoteUIMessage } from "@/lib/ai/note-tools";
import { mergeConversationSummaries } from "@/components/notes/ai/ai-chat-utils";

type ConversationHistoryState = "loading" | "ready" | "error";

interface PendingConversationSave {
  token: number;
  conversationId: string | null;
  body: SaveAiConversationRequest;
}

interface ConversationSnapshot {
  messages: FibernoteUIMessage[];
  messageAttachments: Record<string, AiAttachment[]>;
  messageImages: Record<string, AiImageAttachment[]>;
  messageNotes: Record<string, AiAttachedNote[]>;
}

interface UseAiConversationHistoryOptions extends ConversationSnapshot {
  isGenerating: boolean;
  stop: () => void;
  resetChat: () => void;
  restoreChat: (conversation: AiConversationSnapshot) => void;
}

export function useAiConversationHistory({
  messages,
  messageAttachments,
  messageImages,
  messageNotes,
  isGenerating,
  stop,
  resetChat,
  restoreChat,
}: UseAiConversationHistoryOptions) {
  const toast = useToast();
  const [historyState, setHistoryState] =
    useState<ConversationHistoryState>("ready");
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [conversations, setConversations] = useState<AiConversationSummary[]>(
    [],
  );
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [isConversationListOpen, setIsConversationListOpen] = useState(false);
  const [hasLoadedConversationList, setHasLoadedConversationList] =
    useState(false);
  const [deletingConversationId, setDeletingConversationId] = useState<
    string | null
  >(null);
  const [isClearingConversations, setIsClearingConversations] = useState(false);

  const loadSeqRef = useRef(0);
  const conversationsRevisionRef = useRef(0);
  const activeConversationTokenRef = useRef(0);
  const conversationIdRef = useRef<string | null>(null);
  const historyStateRef = useRef(historyState);
  const snapshotRef = useRef<ConversationSnapshot>({
    messages: [],
    messageAttachments: {},
    messageImages: {},
    messageNotes: {},
  });
  const pendingSaveRef = useRef<PendingConversationSave | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const saveDrainRef = useRef<Promise<void> | null>(null);
  const ignoreSavesRef = useRef(false);
  const skipSaveRef = useRef(false);
  const queueSaveRef = useRef<() => void>(() => {});

  useEffect(() => {
    historyStateRef.current = historyState;
  }, [historyState]);

  useEffect(() => {
    snapshotRef.current = {
      messages,
      messageAttachments,
      messageImages,
      messageNotes,
    };
  }, [messages, messageAttachments, messageImages, messageNotes]);

  const applyConversationSummary = useCallback(
    (summary: AiConversationSummary) => {
      conversationsRevisionRef.current += 1;
      setConversations((previous) => {
        const next = previous.filter((item) => item.id !== summary.id);
        next.push(summary);
        next.sort((a, b) => {
          const updatedDiff = b.updatedAt.localeCompare(a.updatedAt);
          return updatedDiff !== 0
            ? updatedDiff
            : b.createdAt.localeCompare(a.createdAt);
        });
        return next;
      });
    },
    [],
  );

  const applyConversationSnapshot = useCallback(
    (conversation: AiConversationSnapshot) => {
      activeConversationTokenRef.current += 1;
      conversationIdRef.current = conversation.id;
      setActiveConversationId(conversation.id);
      restoreChat(conversation);
      skipSaveRef.current = conversation.messages.length > 0;
    },
    [restoreChat],
  );

  const resetConversationState = useCallback(() => {
    stop();
    activeConversationTokenRef.current += 1;
    loadSeqRef.current += 1;
    conversationIdRef.current = null;
    setActiveConversationId(null);
    resetChat();
    skipSaveRef.current = false;
  }, [resetChat, stop]);

  const cancelSaveTimer = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
  }, []);

  const drainSaveQueue = useCallback(() => {
    if (saveDrainRef.current) return saveDrainRef.current;

    const drain = (async () => {
      while (pendingSaveRef.current) {
        const pending = pendingSaveRef.current;
        pendingSaveRef.current = null;
        if (ignoreSavesRef.current) continue;

        const tokenMatches =
          activeConversationTokenRef.current === pending.token;
        const conversationId = tokenMatches
          ? conversationIdRef.current
          : pending.conversationId;
        try {
          const result = conversationId
            ? await saveAiConversation(conversationId, pending.body)
            : await createAiConversation(pending.body);
          applyConversationSummary(result.conversation);
          if (activeConversationTokenRef.current === pending.token) {
            conversationIdRef.current = result.conversation.id;
            setActiveConversationId(result.conversation.id);
          }
        } catch (saveError) {
          if (
            saveError instanceof ApiError &&
            saveError.code === "conversation_not_found"
          ) {
            if (activeConversationTokenRef.current === pending.token) {
              conversationIdRef.current = null;
              setActiveConversationId(null);
              pendingSaveRef.current = { ...pending, conversationId: null };
              continue;
            }
            continue;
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
  }, [applyConversationSummary, toast]);

  const queueConversationSave = useCallback(() => {
    if (ignoreSavesRef.current) return;
    if (historyStateRef.current !== "ready") return;
    const snapshot = snapshotRef.current;
    if (snapshot.messages.length === 0) return;

    pendingSaveRef.current = {
      token: activeConversationTokenRef.current,
      conversationId: conversationIdRef.current,
      body: buildAiConversationSaveRequest({
        messages: snapshot.messages,
        messageAttachments: snapshot.messageAttachments,
        messageImages: snapshot.messageImages,
        messageNotes: snapshot.messageNotes,
      }),
    };
    void drainSaveQueue();
  }, [drainSaveQueue]);

  useEffect(() => {
    queueSaveRef.current = queueConversationSave;
  }, [queueConversationSave]);

  useEffect(() => {
    const flush = () => {
      cancelSaveTimer();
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
  }, [cancelSaveTimer]);

  // Keep the new composer usable while previous conversation summaries load.
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    const startRevision = conversationsRevisionRef.current;

    void listAiConversations(controller.signal)
      .then((list) => {
        if (cancelled) return;
        setConversations((previous) =>
          conversationsRevisionRef.current === startRevision
            ? list.conversations
            : mergeConversationSummaries(previous, list.conversations),
        );
        setHasLoadedConversationList(true);
      })
      .catch(() => {
        if (cancelled) return;
        setHasLoadedConversationList(true);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (historyState !== "ready") return;
    if (isGenerating || deletingConversationId !== null) return;
    if (messages.length === 0) return;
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
    deletingConversationId,
    historyState,
    isGenerating,
    messageAttachments,
    messageImages,
    messageNotes,
    messages,
  ]);

  const refreshConversationList = useCallback(async () => {
    try {
      const list = await listAiConversations();
      setConversations(list.conversations);
    } catch {
      // Keep the current list visible when a background refresh fails.
    } finally {
      setHasLoadedConversationList(true);
    }
  }, []);

  const openConversationHistory = useCallback(async () => {
    if (isGenerating) return;
    setIsConversationListOpen(true);
    cancelSaveTimer();
    if (historyStateRef.current === "ready") queueSaveRef.current();
    if (saveDrainRef.current) await saveDrainRef.current;
    await refreshConversationList();
  }, [cancelSaveTimer, isGenerating, refreshConversationList]);

  const startNewConversation = useCallback(() => {
    if (isGenerating) return;
    cancelSaveTimer();
    queueSaveRef.current();
    resetConversationState();
    setHistoryState("ready");
    setHistoryError(null);
    setIsConversationListOpen(false);
  }, [cancelSaveTimer, isGenerating, resetConversationState]);

  const selectConversation = useCallback(
    async (id: string) => {
      if (isGenerating || deletingConversationId !== null) return;
      setIsConversationListOpen(false);
      if (
        id === conversationIdRef.current &&
        historyStateRef.current === "ready"
      ) {
        return;
      }
      cancelSaveTimer();
      queueSaveRef.current();
      resetConversationState();
      const seq = loadSeqRef.current;
      setHistoryState("loading");
      setHistoryError(null);
      try {
        const detail = await fetchAiConversation(id);
        if (loadSeqRef.current !== seq) return;
        applyConversationSnapshot(detail.conversation);
        setHistoryState("ready");
      } catch (loadError) {
        if (loadSeqRef.current !== seq) return;
        if (
          loadError instanceof DOMException &&
          loadError.name === "AbortError"
        ) {
          return;
        }
        setHistoryError(
          loadError instanceof Error && loadError.message
            ? loadError.message
            : "AI 对话加载失败。",
        );
        setHistoryState("error");
      }
    },
    [
      applyConversationSnapshot,
      cancelSaveTimer,
      deletingConversationId,
      isGenerating,
      resetConversationState,
    ],
  );

  const deleteConversation = useCallback(
    async (id: string) => {
      if (isGenerating || deletingConversationId !== null) return false;
      const isActive = conversationIdRef.current === id;
      setDeletingConversationId(id);
      try {
        if (isActive) {
          ignoreSavesRef.current = true;
          cancelSaveTimer();
          pendingSaveRef.current = null;
          stop();
          if (saveDrainRef.current) await saveDrainRef.current;
        }
        await deleteAiConversation(id);
        conversationsRevisionRef.current += 1;
        setConversations((previous) =>
          previous.filter((item) => item.id !== id),
        );
        if (isActive) {
          resetConversationState();
          ignoreSavesRef.current = false;
          setHistoryState("ready");
          setHistoryError(null);
        }
        return true;
      } catch (deleteError) {
        if (isActive) ignoreSavesRef.current = false;
        if (!(deleteError instanceof ApiError && deleteError.status === 401)) {
          toast({
            body:
              deleteError instanceof Error && deleteError.message
                ? deleteError.message
                : "删除会话失败，请重试。",
            type: "error",
          });
        }
        return false;
      } finally {
        setDeletingConversationId(null);
      }
    },
    [
      cancelSaveTimer,
      deletingConversationId,
      isGenerating,
      resetConversationState,
      stop,
      toast,
    ],
  );

  const clearConversations = useCallback(async () => {
    if (
      isGenerating ||
      deletingConversationId !== null ||
      isClearingConversations
    ) {
      return false;
    }
    const isActive = conversationIdRef.current !== null;
    setIsClearingConversations(true);
    try {
      if (isActive) {
        ignoreSavesRef.current = true;
        cancelSaveTimer();
        pendingSaveRef.current = null;
        stop();
        if (saveDrainRef.current) await saveDrainRef.current;
      }
      await clearAiConversations();
      conversationsRevisionRef.current += 1;
      setConversations([]);
      if (isActive) {
        resetConversationState();
        ignoreSavesRef.current = false;
        setHistoryState("ready");
        setHistoryError(null);
      }
      toast({ body: "已清空全部会话历史。" });
      return true;
    } catch (clearError) {
      if (isActive) ignoreSavesRef.current = false;
      if (!(clearError instanceof ApiError && clearError.status === 401)) {
        toast({
          body:
            clearError instanceof Error && clearError.message
              ? clearError.message
              : "清空会话历史失败，请重试。",
          type: "error",
        });
      }
      return false;
    } finally {
      setIsClearingConversations(false);
    }
  }, [
    cancelSaveTimer,
    deletingConversationId,
    isClearingConversations,
    isGenerating,
    resetConversationState,
    stop,
    toast,
  ]);

  return {
    historyState,
    historyError,
    conversations,
    activeConversationId,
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
  };
}

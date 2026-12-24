"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { ApiError } from "@/lib/api-client";
import {
  clearAiConversations,
  deleteAiConversation,
  fetchAiConversation,
  listAiConversations,
} from "@/lib/ai/conversation-client";
import type {
  AiConversationSnapshot,
  AiConversationSummary,
} from "@/lib/ai/types";
import { mergeConversationSummaries } from "@/components/notes/ai/ai-chat-utils";
import { AI_ASSISTANT_SHORT_NAME } from "@/lib/ai/assistant-name";

type ConversationHistoryState = "loading" | "ready" | "error";

interface UseAiConversationHistoryOptions {
  isGenerating: boolean;
  stop: () => void;
  resetChat: () => void;
  restoreChat: (conversation: AiConversationSnapshot) => void;
}

export function useAiConversationHistory({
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
  const conversationIdRef = useRef<string | null>(null);
  const historyStateRef = useRef(historyState);

  useEffect(() => {
    historyStateRef.current = historyState;
  }, [historyState]);

  const applyConversationSnapshot = useCallback(
    (conversation: AiConversationSnapshot) => {
      conversationIdRef.current = conversation.id;
      setActiveConversationId(conversation.id);
      restoreChat(conversation);
    },
    [restoreChat],
  );

  const resetConversationState = useCallback(() => {
    stop();
    loadSeqRef.current += 1;
    conversationIdRef.current = null;
    setActiveConversationId(null);
    resetChat();
  }, [resetChat, stop]);

  const ensureConversationId = useCallback(() => {
    if (conversationIdRef.current) return conversationIdRef.current;
    const id = crypto.randomUUID();
    conversationIdRef.current = id;
    conversationsRevisionRef.current += 1;
    setActiveConversationId(id);
    return id;
  }, []);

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
    await refreshConversationList();
  }, [isGenerating, refreshConversationList]);

  const startNewConversation = useCallback(() => {
    if (isGenerating) return;
    resetConversationState();
    setHistoryState("ready");
    setHistoryError(null);
    setIsConversationListOpen(false);
  }, [isGenerating, resetConversationState]);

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
            : `${AI_ASSISTANT_SHORT_NAME}对话加载失败。`,
        );
        setHistoryState("error");
      }
    },
    [
      applyConversationSnapshot,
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
          stop();
        }
        await deleteAiConversation(id);
        conversationsRevisionRef.current += 1;
        setConversations((previous) =>
          previous.filter((item) => item.id !== id),
        );
        if (isActive) {
          resetConversationState();
          setHistoryState("ready");
          setHistoryError(null);
        }
        return true;
      } catch (deleteError) {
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
        stop();
      }
      await clearAiConversations();
      conversationsRevisionRef.current += 1;
      setConversations([]);
      if (isActive) {
        resetConversationState();
        setHistoryState("ready");
        setHistoryError(null);
      }
      toast({ body: "已清空全部会话历史。" });
      return true;
    } catch (clearError) {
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
  };
}

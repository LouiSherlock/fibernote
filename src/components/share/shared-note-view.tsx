"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Markdown } from "@astryxdesign/core/Markdown";
import { ScrollableArea } from "@astryxdesign/core/ScrollableArea";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Timestamp } from "@astryxdesign/core/Timestamp";
import { VStack } from "@astryxdesign/core/VStack";
import { normalizeMathDelimiters } from "@/lib/normalize-math";
import {
  getShareMeta,
  getSharedContent,
  ShareRequestError,
  shareMetaKey,
  sharedContentKey,
  unlockShare,
  type SharedContent,
} from "@/lib/share-query";
import {
  noteMarkdownComponents,
  noteMarkdownPlugins,
} from "@/components/notes/note-markdown";

function errorMessage(error: unknown) {
  if (error instanceof ShareRequestError && error.status === 410) {
    return "这个分享链接已过期。";
  }
  if (error instanceof ShareRequestError && error.status === 429) {
    return "尝试次数过多，请稍后再试。";
  }
  return error instanceof Error ? error.message : "读取分享内容失败。";
}

export function SharedNoteView({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const metaQuery = useQuery({
    queryKey: shareMetaKey(token),
    queryFn: () => getShareMeta(token),
    staleTime: 60_000,
  });
  // Start metadata and content in parallel. A password-protected document
  // resolves to `{ status: "locked" }` instead of a failed query.
  const contentQuery = useQuery({
    queryKey: sharedContentKey(token),
    queryFn: () => getSharedContent(token),
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });

  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const unlockMutation = useMutation({
    mutationFn: (value: string) => unlockShare({ token, password: value }),
    onSuccess: async () => {
      setPassword("");
      setError(null);
      await queryClient.invalidateQueries({ queryKey: sharedContentKey(token) });
    },
  });

  const meta = metaQuery.data;
  const sharedContent: SharedContent | undefined = contentQuery.data;
  const document =
    sharedContent?.status === "ready" ? sharedContent.document : null;
  const requiresPassword = meta?.requiresPassword ?? false;
  const isLocked = requiresPassword && sharedContent?.status !== "ready";
  const isLoading = metaQuery.isPending || contentQuery.isPending;

  if (isLoading) {
    return (
      <Center axis="both" minHeight="100dvh" padding={6}>
        <VStack gap={3} hAlign="center">
          <Spinner size="lg" label="正在打开分享笔记" />
          <Text type="supporting">正在打开分享笔记…</Text>
        </VStack>
      </Center>
    );
  }

  if (!meta) {
    return (
      <Center axis="both" minHeight="100dvh" padding={6}>
        <VStack gap={3} maxWidth="32rem">
          <Heading level={1}>无法打开分享</Heading>
          <Text type="supporting">
            {error ?? errorMessage(metaQuery.error) ?? "分享链接不存在或已被关闭。"}
          </Text>
        </VStack>
      </Center>
    );
  }

  if (isLocked) {
    return (
      <Center axis="both" minHeight="100dvh" padding={6}>
        <VStack gap={4} maxWidth="28rem" hAlign="stretch">
          <VStack gap={1}>
            <Text type="label" color="secondary">
              受保护的分享
            </Text>
            <Heading level={1}>需要密码查看</Heading>
            <Text type="supporting">
              这篇分享笔记已加密，请输入密码查看。
            </Text>
          </VStack>
          {error || unlockMutation.isError ? (
            <Banner
              status="error"
              title="解锁失败"
              description={
                error ?? errorMessage(unlockMutation.error)
              }
            />
          ) : null}
          <TextInput
            label="分享密码"
            type="password"
            value={password}
            hasAutoFocus
            onChange={(next) => {
              setPassword(next);
              if (error) setError(null);
            }}
            onEnter={() => {
              if (!password || unlockMutation.isPending) return;
              setError(null);
              unlockMutation.mutate(password);
            }}
            placeholder="输入分享密码"
          />
          <Button
            label="查看笔记"
            variant="primary"
            isLoading={unlockMutation.isPending}
            isDisabled={!password}
            onClick={() => {
              setError(null);
              unlockMutation.mutate(password);
            }}
          />
        </VStack>
      </Center>
    );
  }

  return (
    <VStack minHeight="100dvh" height="100%" gap={0}>
      <VStack
        paddingInline={6}
        paddingBlock={5}
        gap={2}
        className="border-b"
      >
        <HStack gap={2} vAlign="center" wrap="wrap">
          <Text type="label" color="secondary">
            只读分享
          </Text>
          <Text type="supporting" size="sm">
            {document?.ownerName ?? meta.ownerName ?? "一位用户"} 分享
          </Text>
        </HStack>
        <Heading level={1}>{document?.title || meta.title || "无标题笔记"}</Heading>
        {document?.updatedAt ?? meta.updatedAt ? (
          <Timestamp
            value={(document?.updatedAt ?? meta.updatedAt)!}
            format="relative"
            type="supporting"
            size="sm"
          />
        ) : null}
        {contentQuery.isError ? (
          <Banner
            status="error"
            title="读取失败"
            description={errorMessage(contentQuery.error)}
          />
        ) : null}
      </VStack>
      <ScrollableArea
        axis="block"
        label="分享笔记正文"
        height="100%"
        padding={6}
      >
        {document?.content.trim() ? (
          <Markdown
            density="default"
            contentWidth={760}
            plugins={noteMarkdownPlugins}
            components={noteMarkdownComponents}
          >
            {normalizeMathDelimiters(document.content)}
          </Markdown>
        ) : (
          <Text type="supporting">这篇笔记还没有内容。</Text>
        )}
      </ScrollableArea>
    </VStack>
  );
}

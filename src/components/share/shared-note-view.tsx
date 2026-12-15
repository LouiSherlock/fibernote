"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Divider } from "@astryxdesign/core/Divider";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Layout, LayoutContent, LayoutHeader } from "@astryxdesign/core/Layout";
import { Markdown } from "@astryxdesign/core/Markdown";
import { Section } from "@astryxdesign/core/Section";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { NoteTimestamp } from "@/components/common/note-timestamp";
import { VisuallyHidden } from "@astryxdesign/core/VisuallyHidden";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { AlertCircle, FileText, Lock } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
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

/** Width of the reading column, matched by the skeleton and the article. */
const READING_WIDTH = 860;

function errorMessage(error: unknown) {
  if (error instanceof ShareRequestError) {
    if (error.status === 401 || error.status === 400) {
      return "密码不正确，请重新输入。";
    }
    if (error.status === 404) return "分享链接不存在或已被关闭。";
    if (error.status === 410) return "这个分享链接已过期。";
    if (error.status === 429) return "尝试次数过多，请稍后再试。";
    if (error.status >= 500) return "服务器暂时无法响应，请稍后再试。";
  }
  return error instanceof Error ? error.message : "读取分享内容失败。";
}

function isRetryable(error: unknown) {
  return !(
    error instanceof ShareRequestError &&
    (error.status === 404 || error.status === 410)
  );
}

function isShareExpired(error: unknown) {
  return error instanceof ShareRequestError && error.status === 410;
}

/**
 * Public chrome shared by every share state: a compact brand bar above a
 * scrollable region, so loading, locked and error screens still read as the
 * same site rather than a bare message.
 */
function ShareFrame({
  isNarrow,
  contentKey,
  children,
}: {
  isNarrow: boolean;
  /** Remounts the scroll region so a newly unlocked article starts at its top. */
  contentKey?: string;
  children: ReactNode;
}) {
  return (
    <VStack height="100dvh" minHeight="100dvh" gap={0}>
      <Layout
        height="fill"
        padding={0}
        header={
          <LayoutHeader
            label="分享笔记导航"
            hasDivider
            padding={isNarrow ? 4 : 5}
          >
            <HStack hAlign="between" vAlign="center" gap={3}>
              <HStack gap={2} vAlign="center">
                {/* <Icon icon={NotebookPen} color="accent" size="md" /> */}
                <VStack gap={0}>
                  <Text type="label" weight="semibold">
                    云笺
                  </Text>
                  {/* <Text type="supporting" size="2xs" color="secondary">
                    只读分享
                  </Text> */}
                </VStack>
              </HStack>
              <ThemeToggle />
            </HStack>
          </LayoutHeader>
        }
        content={
          <LayoutContent
            key={contentKey}
            label="分享笔记正文"
            padding={0}
          >
            {children}
          </LayoutContent>
        }
      />
    </VStack>
  );
}

/** Keeps the page frame while the article loads, mirroring the real layout. */
function ShareSkeleton({ isNarrow }: { isNarrow: boolean }) {
  return (
    <VStack
      width="100%"
      hAlign="center"
      paddingInline={isNarrow ? 4 : 6}
      paddingBlock={isNarrow ? 6 : 8}
    >
      <VisuallyHidden>正在打开分享笔记…</VisuallyHidden>
      <Card
        width="100%"
        maxWidth={READING_WIDTH}
        padding={isNarrow ? 5 : 8}
        elevation={isNarrow ? "none" : "low"}
      >
        <VStack gap={4}>
          <HStack gap={2} vAlign="center">
            <Skeleton width={24} height={24} radius="rounded" />
            <VStack gap={1}>
              <Skeleton width={112} height={12} />
              <Skeleton width={64} height={10} index={1} />
            </VStack>
          </HStack>
          <Skeleton width="68%" height={36} radius={2} index={2} />
          <Skeleton width="42%" height={12} index={3} />
          <Divider />
          <VStack gap={2}>
            {[100, 100, 94, 100, 88, 100, 76].map((width, index) => (
              <Skeleton
                key={index}
                width={`${width}%`}
                height={14}
                index={index + 4}
              />
            ))}
          </VStack>
        </VStack>
      </Card>
    </VStack>
  );
}

export function SharedNoteView({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const isNarrow = useMediaQuery("(max-width: 767px)");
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
    onMutate: (value) => {
      // Keep the submitted password in the input, including a `?q=` password
      // that fails to unlock automatically.
      setPassword(value);
    },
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
  const hasExpired =
    isShareExpired(metaQuery.error) || isShareExpired(contentQuery.error);

  // A page left open can outlive its share link. Reload once so the expired
  // state replaces the stale article; the session flag stops a reload loop.
  useEffect(() => {
    if (!hasExpired) return;
    const key = `cloud-notes-share-expired-refresh:${token}`;
    if (window.sessionStorage.getItem(key)) return;
    window.sessionStorage.setItem(key, "1");
    window.location.reload();
  }, [hasExpired, token]);

  // Password links carry the password as `?q=`. Try it once after the content
  // reports locked, then strip it from the address bar so it is not left on
  // screen or in history.
  const autoUnlockAttempted = useRef(false);
  useEffect(() => {
    if (autoUnlockAttempted.current) return;
    if (!meta?.requiresPassword) return;
    if (sharedContent?.status !== "locked") return;

    const url = new URL(window.location.href);
    const autoPassword = url.searchParams.get("q")?.trim();
    if (!autoPassword) return;

    autoUnlockAttempted.current = true;
    url.searchParams.delete("q");
    window.history.replaceState(null, "", url.toString());
    unlockMutation.mutate(autoPassword);
  }, [meta, sharedContent, unlockMutation]);

  if (isLoading) {
    return (
      <ShareFrame isNarrow={isNarrow}>
        <ShareSkeleton isNarrow={isNarrow} />
      </ShareFrame>
    );
  }

  if (!meta) {
    return (
      <ShareFrame isNarrow={isNarrow}>
        <Center
          axis="both"
          width="100%"
          height="100%"
          paddingInline={isNarrow ? 4 : 6}
          paddingBlock={isNarrow ? 6 : 8}
        >
          <Card
            width="100%"
            maxWidth={480}
            padding={isNarrow ? 5 : 8}
            elevation={isNarrow ? "none" : "low"}
          >
            <VStack gap={4} hAlign="stretch">
              <HStack hAlign="center" vAlign="center" gap={2}>
                <Icon icon={AlertCircle} color="error" size="lg" />
              </HStack>
              <VStack gap={1} hAlign="center">
                <Heading level={1} justify="center">
                  无法打开分享
                </Heading>
                <Text type="supporting" justify="center">
                  {error ?? errorMessage(metaQuery.error)}
                </Text>
              </VStack>
              {isRetryable(metaQuery.error) ? (
                <Button
                  label="重新加载"
                  variant="secondary"
                  isLoading={metaQuery.isFetching || contentQuery.isFetching}
                  onClick={() => {
                    setError(null);
                    void metaQuery.refetch();
                    void contentQuery.refetch();
                  }}
                />
              ) : null}
            </VStack>
          </Card>
        </Center>
      </ShareFrame>
    );
  }

  if (isLocked) {
    const ownerName = meta.ownerName?.trim() || "一位用户";
    return (
      <ShareFrame isNarrow={isNarrow}>
        <Center
          axis="both"
          width="100%"
          height="100%"
          paddingInline={isNarrow ? 4 : 6}
          paddingBlock={isNarrow ? 6 : 8}
        >
          <Card
            width="100%"
            maxWidth={480}
            padding={isNarrow ? 5 : 8}
            elevation={isNarrow ? "none" : "low"}
          >
            <VStack gap={5} hAlign="stretch">
              <VStack gap={2}>
                <HStack gap={2} vAlign="center">
                  <Icon icon={Lock} color="accent" size="md" />
                  <Text type="label" size="sm" color="secondary">
                    受保护的分享
                  </Text>
                </HStack>
                <Heading level={1}>需要密码查看</Heading>
                <Text type="supporting">
                  这篇分享笔记已加密，输入分享者提供的密码即可阅读。
                </Text>
              </VStack>

              {meta.title?.trim() ? (
                <Section variant="muted" padding={3}>
                  <VStack gap={1}>
                    <Text
                      type="body"
                      size="sm"
                      weight="medium"
                      maxLines={2}
                    >
                      {meta.title.trim()}
                    </Text>
                    <Text type="supporting" size="sm" color="secondary">
                      {ownerName} 分享
                    </Text>
                  </VStack>
                </Section>
              ) : null}

              {error || unlockMutation.isError ? (
                <Banner
                  status="error"
                  title="解锁失败"
                  description={error ?? errorMessage(unlockMutation.error)}
                />
              ) : null}

              <VStack gap={3}>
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

              <Text type="supporting" size="sm" justify="center">
                不知道密码？请联系分享者获取。
              </Text>
            </VStack>
          </Card>
        </Center>
      </ShareFrame>
    );
  }

  const title = document?.title.trim() || meta.title?.trim() || "无标题笔记";
  const ownerName =
    document?.ownerName?.trim() || meta.ownerName?.trim() || "一位用户";
  const updatedAt = document?.updatedAt ?? meta.updatedAt;
  const content = document ? normalizeMathDelimiters(document.content) : "";
  const characterCount = document
    ? document.content.replace(/\s+/g, "").length
    : 0;
  const readingMinutes =
    characterCount > 0 ? Math.max(1, Math.ceil(characterCount / 400)) : 0;

  return (
    <ShareFrame isNarrow={isNarrow} contentKey="article">
      <VStack
        width="100%"
        hAlign="center"
        paddingInline={isNarrow ? 4 : 6}
        paddingBlock={isNarrow ? 6 : 8}
      >
        <VStack width="100%" maxWidth={READING_WIDTH} gap={4}>
          <Card
            width="100%"
            padding={isNarrow ? 5 : 8}
            elevation={isNarrow ? "none" : "low"}
          >
            <VStack gap={5}>
              <VStack gap={4}>
                <HStack hAlign="between" vAlign="center" gap={3} wrap="wrap">
                  <HStack gap={2} vAlign="center">
                    <Avatar name={ownerName} size="sm" />
                    <VStack gap={0}>
                      <Text type="label" size="sm" weight="medium">
                        {ownerName}
                      </Text>
                      <Text type="supporting" size="sm" color="secondary">
                        分享的笔记
                      </Text>
                    </VStack>
                  </HStack>
                  <Badge label="只读" variant="neutral" />
                </HStack>

                <VStack gap={2}>
                  <Heading level={1} textWrap="balance">
                    {title}
                  </Heading>
                  {characterCount > 0 || updatedAt ? (
                    <HStack gap={2} vAlign="center" wrap="wrap">
                      {characterCount > 0 ? (
                        <Text type="supporting" size="sm">
                          {characterCount.toLocaleString("zh-CN")} 字
                        </Text>
                      ) : null}
                      {readingMinutes > 0 ? (
                        <Text type="supporting" size="sm" color="secondary">
                          · 约 {readingMinutes} 分钟阅读
                        </Text>
                      ) : null}
                      {updatedAt ? (
                        <HStack gap={1} vAlign="center">
                          <Text type="supporting" size="sm" color="secondary">
                            ·
                          </Text>
                          <Text type="supporting" size="sm" color="secondary">
                            更新于
                          </Text>
                          <NoteTimestamp
                            value={updatedAt}
                            format="relative"
                            type="supporting"
                            size="sm"
                          />
                        </HStack>
                      ) : null}
                    </HStack>
                  ) : null}
                </VStack>
              </VStack>

              {contentQuery.isError ? (
                <Banner
                  status="error"
                  title="读取失败"
                  description={errorMessage(contentQuery.error)}
                />
              ) : null}

              <Divider />

              {content.trim() ? (
                <Markdown
                  density="default"
                  contentWidth={720}
                  contentAlign="center"
                  headingLevelStart={2}
                  plugins={noteMarkdownPlugins}
                  components={noteMarkdownComponents}
                >
                  {content}
                </Markdown>
              ) : contentQuery.isError ? null : (
                <EmptyState
                  isCompact
                  headingLevel={2}
                  icon={<Icon icon={FileText} color="secondary" size="md" />}
                  title="这篇笔记还没有内容"
                  description="分享者还没有写下正文，稍后再来看看吧。"
                />
              )}

              <Divider />

              <HStack hAlign="between" vAlign="center" gap={2} wrap="wrap">
                <Text type="supporting" size="sm" color="secondary">
                  由 {ownerName} 通过云笺分享
                </Text>
                <Text type="supporting" size="sm" color="secondary">
                  只读视图 · 内容归作者所有
                </Text>
              </HStack>
            </VStack>
          </Card>

          <HStack hAlign="center">
            <Text type="supporting" size="sm" color="secondary">
              云笺 · 记录灵感，让想法有迹可循
            </Text>
          </HStack>
        </VStack>
      </VStack>
    </ShareFrame>
  );
}

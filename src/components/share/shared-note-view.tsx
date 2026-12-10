"use client";

import { useCallback, useEffect, useState } from "react";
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
  noteMarkdownComponents,
  noteMarkdownPlugins,
} from "@/components/notes/note-markdown";

interface ShareMeta {
  title: string;
  ownerName: string;
  mode: "public" | "password";
  requiresPassword: boolean;
  updatedAt: string;
}

interface SharedDocument {
  title: string;
  content: string;
  updatedAt: string;
}

function storageKey(token: string) {
  return `cloud-notes-share-unlock:${token}`;
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "读取分享内容失败。";
}

export function SharedNoteView({ token }: { token: string }) {
  const [meta, setMeta] = useState<ShareMeta | null>(null);
  const [document, setDocument] = useState<SharedDocument | null>(null);
  const [password, setPassword] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isUnlocking, setIsUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDocument = useCallback(
    async (unlock?: string | null) => {
      const response = await fetch(`/api/share/${token}/content`, {
        cache: "no-store",
        headers: unlock ? { Authorization: `Bearer ${unlock}` } : undefined,
      });
      if (response.status === 401) {
        sessionStorage.removeItem(storageKey(token));
        return { needsPassword: true as const };
      }
      if (!response.ok) throw new Error("读取分享内容失败。");
      return {
        needsPassword: false as const,
        document: (await response.json()) as SharedDocument,
      };
    },
    [token],
  );

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/share/${token}`, {
          cache: "no-store",
        });
        if (response.status === 410) throw new Error("这个分享链接已过期。");
        if (!response.ok) throw new Error("分享链接不存在或已关闭。");
        const data = (await response.json()) as ShareMeta;
        if (cancelled) return;
        setMeta(data);

        if (data.requiresPassword) {
          const saved = sessionStorage.getItem(storageKey(token));
          if (!saved) {
            setIsLoading(false);
            return;
          }
          const result = await loadDocument(saved);
          if (cancelled) return;
          if (result.needsPassword) {
            setMeta({ ...data, requiresPassword: true });
            setIsLoading(false);
            return;
          }
          setDocument(result.document);
        } else {
          const result = await loadDocument();
          if (cancelled) return;
          if (result.needsPassword) {
            setMeta({ ...data, requiresPassword: true });
          } else if (result.document) {
            setDocument(result.document);
          }
        }
      } catch (loadError) {
        if (!cancelled) setError(errorMessage(loadError));
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [loadDocument, token]);

  async function unlock() {
    setIsUnlocking(true);
    setError(null);
    try {
      const response = await fetch(`/api/share/${token}/unlock`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (response.status === 401) throw new Error("密码不正确。");
      if (response.status === 429) {
        throw new Error("尝试次数过多，请稍后再试。");
      }
      if (!response.ok) throw new Error("解锁失败，请重试。");
      const data = (await response.json()) as { token: string };
      sessionStorage.setItem(storageKey(token), data.token);
      const result = await loadDocument(data.token);
      if (result.document) setDocument(result.document);
      setPassword("");
    } catch (unlockError) {
      setError(errorMessage(unlockError));
    } finally {
      setIsUnlocking(false);
    }
  }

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
            {error ?? "分享链接不存在或已被关闭。"}
          </Text>
        </VStack>
      </Center>
    );
  }

  if (meta.requiresPassword && !document) {
    return (
      <Center axis="both" minHeight="100dvh" padding={6}>
        <VStack gap={4} maxWidth="28rem" hAlign="stretch">
          <VStack gap={1}>
            <Text type="label" color="secondary">
              受保护的分享
            </Text>
            <Heading level={1}>{meta.title || "无标题笔记"}</Heading>
            <Text type="supporting">
              {meta.ownerName} 分享了这篇笔记，请输入密码查看。
            </Text>
          </VStack>
          {error ? (
            <Banner status="error" title="解锁失败" description={error} />
          ) : null}
          <TextInput
            label="分享密码"
            type="password"
            value={password}
            onChange={setPassword}
            placeholder="输入分享密码"
          />
          <Button
            label="查看笔记"
            variant="primary"
            isLoading={isUnlocking}
            isDisabled={!password}
            onClick={() => void unlock()}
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
            {meta.ownerName} 分享
          </Text>
        </HStack>
        <Heading level={1}>{document?.title || meta.title || "无标题笔记"}</Heading>
        <Timestamp
          value={document?.updatedAt ?? meta.updatedAt}
          format="relative"
          type="supporting"
          size="sm"
        />
        {error ? (
          <Banner status="error" title="读取失败" description={error} />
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

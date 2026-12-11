"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Dialog, DialogHeader } from "@astryxdesign/core/Dialog";
import {
  DateTimeInput,
  type ISODateTimeString,
} from "@astryxdesign/core/DateTimeInput";
import { HStack } from "@astryxdesign/core/HStack";
import {
  Layout,
  LayoutContent,
  LayoutFooter,
} from "@astryxdesign/core/Layout";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@astryxdesign/core/SegmentedControl";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Timestamp } from "@astryxdesign/core/Timestamp";
import { useToast } from "@astryxdesign/core/Toast";
import { VStack } from "@astryxdesign/core/VStack";
import {
  getShareSettings,
  saveShareSettings as saveShareSettingsRequest,
  shareSettingsKey,
  type ShareExpiryInput,
  type ShareMode,
  type SharePreset,
} from "@/lib/share-query";
import {
  resolveShareExpiry,
} from "@/lib/share-expiry";

type ExpiryChoice = SharePreset | "custom";

interface ShareDialogProps {
  noteId: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  canManage: boolean;
}

const EXPIRY_OPTIONS: { value: ExpiryChoice; label: string }[] = [
  { value: "1h", label: "1 小时" },
  { value: "1d", label: "1 天" },
  { value: "7d", label: "7 天" },
  { value: "1m", label: "1 个月" },
  { value: "custom", label: "自定义" },
];

function messageFromError(error: unknown) {
  return error instanceof Error ? error.message : "操作失败，请重试。";
}

/** Formats a date as the local "YYYY-MM-DDTHH:MM:SS" value DateTimeInput uses. */
function toLocalDateTimeInput(date: Date) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` as ISODateTimeString;
}

function defaultCustomExpiry() {
  return toLocalDateTimeInput(new Date(Date.now() + 24 * 60 * 60 * 1000));
}

export function ShareDialog({
  noteId,
  isOpen,
  onOpenChange,
  canManage,
}: ShareDialogProps) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const [modeChoice, setModeChoice] = useState<{
    noteId: string;
    mode: ShareMode;
  } | null>(null);
  const [password, setPassword] = useState("");
  const [expiryChoice, setExpiryChoice] = useState<ExpiryChoice>("1d");
  const [customExpiry, setCustomExpiry] = useState<string>(defaultCustomExpiry);
  const settingsQuery = useQuery({
    queryKey: shareSettingsKey(noteId),
    queryFn: () => getShareSettings(noteId),
    enabled: isOpen && canManage,
    staleTime: 30_000,
  });
  const settings = settingsQuery.data ?? null;
  const mode =
    (modeChoice?.noteId === noteId ? modeChoice.mode : null) ??
    settings?.mode ??
    "off";

  const saveMutation = useMutation({
    mutationFn: (input: ShareExpiryInput | null) => {
      if (mode === "off") {
        return saveShareSettingsRequest(noteId, { mode: "off" });
      }
      const expiry = input;
      if (!expiry) throw new Error("请选择分享有效期。");
      if (mode === "password") {
        return saveShareSettingsRequest(noteId, {
          mode,
          ...(password.trim() ? { password } : {}),
          expiry,
        });
      }
      return saveShareSettingsRequest(noteId, { mode, expiry });
    },
    onSuccess: (data) => {
      queryClient.setQueryData(shareSettingsKey(noteId), data);
      setModeChoice(null);
      setPassword("");
      setError(null);
      toast({ body: "分享设置已更新。" });
    },
  });

  async function saveShareSettings() {
    if (!canManage) return;
    if (
      mode === "password" &&
      password.trim().length > 0 &&
      password.trim().length < 4
    ) {
      setError("密码至少需要 4 个字符。");
      return;
    }
    if (mode === "password" && !settings?.hasPassword && !password.trim()) {
      setError("请设置分享密码。");
      return;
    }

    let expiry: { preset: SharePreset } | { expiresAt: string } | null = null;
    if (mode !== "off") {
      if (expiryChoice === "custom") {
        const expiresAt = new Date(customExpiry);
        if (!customExpiry || Number.isNaN(expiresAt.getTime()) || expiresAt.getTime() <= Date.now()) {
          setError("自定义有效期必须晚于当前时间。");
          return;
        }
        expiry = { expiresAt: expiresAt.toISOString() };
      } else {
        expiry = { preset: expiryChoice };
      }
    }

    setError(null);
    try {
      await saveMutation.mutateAsync(expiry);
    } catch (saveError) {
      setError(messageFromError(saveError));
    }
  }

  async function copyLink() {
    if (!settings?.shareUrl) return;
    try {
      await navigator.clipboard.writeText(settings.shareUrl);
      toast({ body: "分享链接已复制。" });
    } catch {
      toast({ body: "复制失败，请手动选择链接。", type: "error" });
    }
  }

  const presetPreview =
    expiryChoice === "custom" ? null : resolveShareExpiry({ preset: expiryChoice });

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      width={560}
      purpose="required"
    >
      <Layout
        height="auto"
        header={
          <DialogHeader
            title="共享与权限"
            subtitle="任何拿到链接的人都可以查看这篇笔记。"
            onOpenChange={onOpenChange}
          />
        }
        content={
          <LayoutContent padding={5}>
            <VStack gap={5}>
              {error ? (
                <Banner
                  status="error"
                  title="操作未完成"
                  description={error}
                  isDismissable
                  onDismiss={() => setError(null)}
                />
              ) : null}

              {settingsQuery.isPending && !settings ? (
                <HStack gap={2} vAlign="center">
                  <Spinner size="sm" label="正在读取共享设置" />
                  <Text type="supporting">正在读取共享设置…</Text>
                </HStack>
              ) : settingsQuery.isError && !settings ? (
                <Banner
                  status="error"
                  title="无法读取分享设置"
                  description={messageFromError(settingsQuery.error)}
                  endContent={
                    <Button
                      label="重试"
                      variant="secondary"
                      size="sm"
                      onClick={() => void settingsQuery.refetch()}
                    />
                  }
                />
              ) : canManage ? (
                <VStack gap={3}>
                  <Text type="label">链接分享</Text>
                  <SegmentedControl
                    label="链接分享范围"
                    value={mode}
                    onChange={(next) => {
                      setModeChoice({ noteId, mode: next as ShareMode });
                      setError(null);
                    }}
                    size="sm"
                  >
                    <SegmentedControlItem value="off" label="关闭" />
                    <SegmentedControlItem value="public" label="公开" />
                    <SegmentedControlItem value="password" label="密码" />
                  </SegmentedControl>
                  <Text type="supporting" size="sm">
                    {mode === "off"
                      ? "只有你自己可以访问。"
                      : mode === "public"
                        ? "任何拿到链接的人都可以只读查看。"
                        : "拿到链接的人需要输入密码才能查看。"}
                  </Text>

                  {mode !== "off" ? (
                    <VStack gap={3}>
                      <Text type="label">链接有效期</Text>
                      <SegmentedControl
                        label="链接有效期"
                        value={expiryChoice}
                        onChange={(next) =>
                          setExpiryChoice(next as ExpiryChoice)
                        }
                        size="sm"
                      >
                        {EXPIRY_OPTIONS.map((option) => (
                          <SegmentedControlItem
                            key={option.value}
                            value={option.value}
                            label={option.label}
                          />
                        ))}
                      </SegmentedControl>
                      {expiryChoice === "custom" ? (
                        <DateTimeInput
                          label="过期时间"
                          value={customExpiry as ISODateTimeString}
                          onChange={(next) => setCustomExpiry(next ?? "")}
                          min={toLocalDateTimeInput(new Date())}
                          hasSeconds
                          placeholder="选择日期"
                          timePlaceholder="选择时间"
                          description="精确到秒，按你当前所在时区计算。"
                        />
                      ) : presetPreview ? (
                        <HStack gap={1} vAlign="center" wrap="wrap">
                          <Text type="supporting" size="sm">
                            保存后链接将在
                          </Text>
                          <Timestamp
                            value={presetPreview.getTime()}
                            format="date_time"
                            type="supporting"
                            size="sm"
                          />
                          <Text type="supporting" size="sm">
                            失效
                          </Text>
                        </HStack>
                      ) : null}
                    </VStack>
                  ) : null}

                  {mode === "password" ? (
                    <TextInput
                      label="分享密码"
                      type="password"
                      value={password}
                      onChange={setPassword}
                      placeholder={
                        settings?.hasPassword
                          ? "输入新密码以替换旧密码"
                          : "至少 4 个字符"
                      }
                    />
                  ) : null}

                  {settings?.isExpired && settings.mode !== "off" ? (
                    <Banner
                      status="warning"
                      title="链接已过期"
                      description="保存新的有效期后，链接将重新生效。"
                    />
                  ) : null}

                  <HStack gap={2} wrap="wrap">
                    <Button
                      label="保存分享设置"
                      variant="primary"
                      size="sm"
                      isLoading={saveMutation.isPending}
                      onClick={() => void saveShareSettings()}
                    />
                    {settings?.shareUrl ? (
                      <Button
                        label="复制链接"
                        variant="secondary"
                        size="sm"
                        onClick={() => void copyLink()}
                      />
                    ) : null}
                  </HStack>
                  {settings?.shareUrl ? (
                    <VStack gap={1}>
                      <Text type="supporting" size="sm">
                        {settings.shareUrl}
                      </Text>
                      {settings.expiresAt ? (
                        <HStack gap={1} vAlign="center" wrap="wrap">
                          <Text type="supporting" size="sm">
                            当前有效期至
                          </Text>
                          <Timestamp
                            value={settings.expiresAt}
                            format="date_time"
                            type="supporting"
                            size="sm"
                          />
                        </HStack>
                      ) : null}
                    </VStack>
                  ) : null}
                </VStack>
              ) : (
                <Banner
                  status="info"
                  title="你是这篇笔记的协作者"
                  description="只有所有者可以修改链接分享。"
                />
              )}
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter padding={5}>
            <HStack gap={2} hAlign="end">
              <Button
                label="关闭"
                variant="ghost"
                onClick={() => onOpenChange(false)}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

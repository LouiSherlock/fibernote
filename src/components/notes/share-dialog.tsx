"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import {
  DateTimeInput,
  type ISODateTimeString,
} from "@astryxdesign/core/DateTimeInput";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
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
import { Link2 } from "lucide-react";
import { AdaptiveDialog } from "@/components/common/adaptive-dialog";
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
import { isValidCustomShareToken } from "@/lib/share-token";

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

const SHARE_ERROR_MESSAGES: Record<string, string> = {
  share_token_taken: "这个自定义链接已被其他笔记占用，请换一个。",
  invalid_custom_token:
    "自定义链接只能包含 3 到 64 位字母、数字、连字符 (-) 或下划线 (_)。",
  invalid_share_settings: "分享设置无效，请检查输入后重试。",
  password_required: "请设置分享密码。",
  invalid_expiry: "有效期设置无效，请重新选择。",
};

function messageFromError(error: unknown) {
  if (error instanceof Error) {
    return SHARE_ERROR_MESSAGES[error.message] ?? error.message;
  }
  return "操作失败，请重试。";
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
  const [customTokenChoice, setCustomTokenChoice] = useState<{
    noteId: string;
    value: string;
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
  const tokenValue =
    (customTokenChoice?.noteId === noteId ? customTokenChoice.value : null) ??
    settings?.token ??
    "";
  const trimmedToken = tokenValue.trim();
  const isCustomTokenInvalid =
    trimmedToken.length > 0 && !isValidCustomShareToken(trimmedToken);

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
          customToken: trimmedToken,
        });
      }
      return saveShareSettingsRequest(noteId, {
        mode,
        expiry,
        customToken: trimmedToken,
      });
    },
    onSuccess: (data) => {
      queryClient.setQueryData(shareSettingsKey(noteId), data);
      setModeChoice(null);
      setCustomTokenChoice(null);
      setPassword("");
      setError(null);
      toast({
        body:
          data.mode === "off" ? "链接分享已关闭。" : "分享链接已生成。",
      });
    },
  });

  async function saveShareSettings() {
    if (!canManage) return;
    if (mode !== "off" && isCustomTokenInvalid) {
      setError(SHARE_ERROR_MESSAGES.invalid_custom_token);
      return;
    }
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

  const body = (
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

      {canManage && settingsQuery.isPending && !settings ? (
        <VStack minHeight={120} hAlign="center" vAlign="center">
          <Spinner size="md" label="正在加载分享设置…" />
        </VStack>
      ) : canManage && settingsQuery.isError && !settings ? (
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
              <TextInput
                label="自定义链接后缀"
                isOptional
                value={tokenValue}
                onChange={(next) => {
                  setCustomTokenChoice({ noteId, value: next });
                  setError(null);
                }}
                placeholder="例如 my-note（留空将自动生成）"
                hasClear
                autoCapitalize="none"
                hasAutoCorrect={false}
                hasSpellCheck={false}
                description="支持 3–64 位字母、数字、连字符 (-) 和下划线 (_)。"
                status={
                  isCustomTokenInvalid
                    ? {
                        type: "error",
                        message: "仅支持 3–64 位字母、数字、- 和 _",
                      }
                    : undefined
                }
              />
              {trimmedToken &&
              !isCustomTokenInvalid &&
              trimmedToken !== settings?.token &&
              typeof window !== "undefined" ? (
                <Text type="supporting" size="sm" wordBreak="break-all">
                  {`链接预览：${window.location.origin}/share/${trimmedToken}`}
                </Text>
              ) : null}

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
                  presentation="bottom-sheet"
                  description="精确到秒，按你当前所在时区计算。"
                />
              ) : presetPreview ? (
                <HStack gap={1} vAlign="center" wrap="wrap">
                  <Text type="supporting" size="sm">
                    生成后链接将在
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
              description="生成新链接并设置有效期后，分享会重新生效。"
            />
          ) : null}

          {settings?.shareUrl ? (
            <VStack gap={1}>
              <HStack gap={2} vAlign="center" wrap="wrap">
                <Text
                  type="supporting"
                  size="sm"
                  maxLines={2}
                  wordBreak="break-all"
                >
                  {settings.shareUrl}
                </Text>
                <Button
                  label="复制链接"
                  variant="secondary"
                  size="sm"
                  onClick={() => void copyLink()}
                />
              </HStack>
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
  );

  const footer = (
    <HStack gap={2} hAlign="end" wrap="wrap">
      <Button
        label="关闭"
        variant="ghost"
        onClick={() => onOpenChange(false)}
      />
      {canManage &&
      settings &&
      (mode !== "off" || settings.mode !== "off") ? (
        <Button
          label={mode === "off" ? "关闭链接分享" : "生成链接"}
          variant="primary"
          size="sm"
          icon={<Icon icon={Link2} size="sm" />}
          isLoading={saveMutation.isPending}
          onClick={() => void saveShareSettings()}
        />
      ) : null}
    </HStack>
  );

  return (
    <AdaptiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="分享"
      purpose="required"
      width={560}
      padding={5}
      touchPresentation="bottom-sheet"
      bottomSheetHeight={mode !== "off" ? "tall" : "capped"}
      footer={footer}
    >
      {body}
    </AdaptiveDialog>
  );
}

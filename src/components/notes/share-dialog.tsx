"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Code } from "@astryxdesign/core/Code";
import {
  DateTimeInput,
  type ISODateTimeString,
} from "@astryxdesign/core/DateTimeInput";
import { Divider } from "@astryxdesign/core/Divider";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@astryxdesign/core/SegmentedControl";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Switch } from "@astryxdesign/core/Switch";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Timestamp } from "@astryxdesign/core/Timestamp";
import { useToast } from "@/hooks/use-toast";
import { VStack } from "@astryxdesign/core/VStack";
import { Check, Copy, Link2 } from "lucide-react";
import { AdaptiveDialog } from "@/components/common/adaptive-dialog";
import {
  getShareSettings,
  saveShareSettings as saveShareSettingsRequest,
  shareSettingsKey,
  type ShareExpiryInput,
  type ShareMode,
  type SharePreset,
  type ShareSettings,
} from "@/lib/share-query";
import {
  resolveShareExpiry,
  SHARE_MAX_EXPIRY_DAYS,
  SHARE_MAX_EXPIRY_MS,
} from "@/lib/share-expiry";
import {
  isValidSharePassword,
  SHARE_PASSWORD_LENGTH,
  sharePasswordUrl,
} from "@/lib/share-password";
import { isValidCustomShareToken } from "@/lib/share-token";

type ExpiryChoice = SharePreset | "custom";

interface ShareDialogProps {
  noteId: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

const CODE_BOX_STYLE: CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "var(--spacing-2)",
  width: "100%",
  paddingBlock: "var(--spacing-1)",
  paddingInlineStart: "var(--spacing-3)",
  paddingInlineEnd: "var(--spacing-1)",
  whiteSpace: "normal",
  overflowWrap: "anywhere",
  wordBreak: "break-all",
  lineHeight: 1.6,
};

const CODE_TEXT_STYLE: CSSProperties = {
  flex: "1 1 auto",
  minWidth: 0,
};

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

/** Infers the preset/custom inputs from the stored expiry and last update time. */
function deriveInitialExpiry(settings: ShareSettings | null): {
  choice: ExpiryChoice;
  custom: string;
} {
  if (!settings || settings.mode === "off" || !settings.expiresAt) {
    return { choice: "1d", custom: defaultCustomExpiry() };
  }
  const expiresDate = new Date(settings.expiresAt);
  const expiresTime = expiresDate.getTime();
  if (Number.isNaN(expiresTime)) {
    return { choice: "1d", custom: defaultCustomExpiry() };
  }
  const custom = toLocalDateTimeInput(expiresDate);
  const updatedTime = settings.updatedAt
    ? new Date(settings.updatedAt).getTime()
    : Number.NaN;
  const delta = Number.isNaN(updatedTime) ? 0 : expiresTime - updatedTime;
  const toleranceMs = 60_000;

  if (Math.abs(delta - 3_600_000) <= toleranceMs) {
    return { choice: "1h", custom };
  }
  if (Math.abs(delta - 86_400_000) <= toleranceMs) {
    return { choice: "1d", custom };
  }
  if (Math.abs(delta - 7 * 86_400_000) <= toleranceMs) {
    return { choice: "7d", custom };
  }
  if (delta >= 27 * 86_400_000 && delta <= 32 * 86_400_000) {
    return { choice: "1m", custom };
  }
  return { choice: "custom", custom };
}

export function ShareDialog({
  noteId,
  isOpen,
  onOpenChange,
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
  const [customTokenModeChoice, setCustomTokenModeChoice] = useState<{
    noteId: string;
    enabled: boolean;
  } | null>(null);
  const [password, setPassword] = useState("");
  const [expiryState, setExpiryState] = useState<{
    noteId: string;
    value: ExpiryChoice;
  } | null>(null);
  const [customExpiryState, setCustomExpiryState] = useState<{
    noteId: string;
    value: string;
  } | null>(null);
  const [maxCustomExpiry] = useState(() =>
    toLocalDateTimeInput(new Date(Date.now() + SHARE_MAX_EXPIRY_MS)),
  );
  const [copied, setCopied] = useState<
    "url" | "passwordLink" | "password" | null
  >(null);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  function handleOpenChange(open: boolean) {
    if (!open) {
      if (hasDraftChanges) {
        setCustomTokenChoice(null);
        setCustomTokenModeChoice(null);
      }
      setModeChoice(null);
      setPassword("");
      setExpiryState(null);
      setCustomExpiryState(null);
      setError(null);
      setCopied(null);
    }
    onOpenChange(open);
  }

  const settingsQuery = useQuery({
    queryKey: shareSettingsKey(noteId),
    queryFn: () => getShareSettings(noteId),
    enabled: isOpen,
    staleTime: 30_000,
  });
  const settings = settingsQuery.data ?? null;
  const initialExpiry = useMemo(() => deriveInitialExpiry(settings), [settings]);
  const expiryChoice: ExpiryChoice =
    expiryState?.noteId === noteId ? expiryState.value : initialExpiry.choice;
  const customExpiry: string =
    customExpiryState?.noteId === noteId
      ? customExpiryState.value
      : initialExpiry.custom;
  // An untouched expiry on an active link must not be reset on save.
  const expiryDirty = !(
    settings &&
    settings.mode !== "off" &&
    settings.expiresAt &&
    !settings.isExpired &&
    expiryState?.noteId !== noteId
  );
  const mode =
    (modeChoice?.noteId === noteId ? modeChoice.mode : null) ??
    (settings?.mode === "off" ? "public" : settings?.mode) ??
    "public";
  const tokenValue =
    (customTokenChoice?.noteId === noteId ? customTokenChoice.value : null) ??
    "";
  const trimmedToken = tokenValue.trim();
  const isCustomTokenEnabled =
    customTokenModeChoice?.noteId === noteId
      ? customTokenModeChoice.enabled
      : false;
  const customTokenInput =
    customTokenModeChoice?.noteId === noteId
      ? isCustomTokenEnabled
        ? trimmedToken
        : ""
      : undefined;
  const isCustomTokenInvalid =
    isCustomTokenEnabled && !isValidCustomShareToken(trimmedToken);
  const hasDraftChanges = Boolean(
    settings &&
      (mode !== settings.mode ||
        (mode !== "off" && expiryDirty) ||
        (customTokenModeChoice?.noteId === noteId &&
          (!customTokenModeChoice.enabled ||
            trimmedToken !== (settings.token ?? ""))) ||
        password.trim().length > 0),
  );
  const passwordLink =
    settings?.shareUrl &&
    settings.mode === "password" &&
    settings.password
      ? sharePasswordUrl(settings.shareUrl, settings.password)
      : null;

  function applySavedSettings(data: ShareSettings) {
    queryClient.setQueryData(shareSettingsKey(noteId), data);
    setModeChoice(null);
    setCustomTokenChoice(
      customTokenInput
        ? { noteId, value: data.token ?? customTokenInput }
        : null,
    );
    setCustomTokenModeChoice(
      customTokenInput ? { noteId, enabled: true } : null,
    );
    setPassword("");
    setExpiryState(null);
    setCustomExpiryState(null);
    setError(null);
    toast({
      body: data.mode === "off" ? "链接分享已关闭。" : "分享链接已生成。",
    });
  }

  const saveMutation = useMutation({
    mutationFn: (input: ShareExpiryInput | null) => {
      const expiryBody = input ? { expiry: input } : {};
      if (mode === "password") {
        return saveShareSettingsRequest(noteId, {
          mode,
          ...(password.trim() ? { password: password.trim() } : {}),
          ...expiryBody,
          ...(customTokenInput !== undefined
            ? { customToken: customTokenInput }
            : {}),
        });
      }
      return saveShareSettingsRequest(noteId, {
        mode,
        ...expiryBody,
        ...(customTokenInput !== undefined
          ? { customToken: customTokenInput }
          : {}),
      });
    },
    onSuccess: applySavedSettings,
  });

  const closeShareMutation = useMutation({
    mutationFn: () => saveShareSettingsRequest(noteId, { mode: "off" }),
    onSuccess: applySavedSettings,
  });

  async function saveShareSettings() {
    if (mode !== "off" && isCustomTokenInvalid) {
      setError(
        isCustomTokenEnabled && !trimmedToken
          ? "请填写自定义链接后缀，或关闭开关使用自动生成的后缀。"
          : SHARE_ERROR_MESSAGES.invalid_custom_token,
      );
      return;
    }
    if (
      mode === "password" &&
      password.trim().length > 0 &&
      !isValidSharePassword(password.trim())
    ) {
      setError("分享密码需为 6 位数字或字母。");
      return;
    }
    if (mode === "password" && !settings?.hasPassword && !password.trim()) {
      setError("请设置 6 位数字或字母的分享密码。");
      return;
    }

    let expiry: { preset: SharePreset } | { expiresAt: string } | null = null;
    if (mode !== "off" && expiryDirty) {
      if (expiryChoice === "custom") {
        const expiresAt = new Date(customExpiry);
        if (
          !customExpiry ||
          Number.isNaN(expiresAt.getTime()) ||
          expiresAt.getTime() <= Date.now()
        ) {
          setError("自定义有效期必须晚于当前时间。");
          return;
        }
        const resolved = resolveShareExpiry({
          expiresAt: expiresAt.toISOString(),
        });
        if (!resolved) {
          setError(`自定义有效期最长不能超过 ${SHARE_MAX_EXPIRY_DAYS} 天。`);
          return;
        }
        expiry = { expiresAt: resolved.toISOString() };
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

  async function closeShare() {
    setError(null);
    try {
      await closeShareMutation.mutateAsync();
    } catch (closeError) {
      setError(messageFromError(closeError));
    }
  }

  async function copyValue(
    value: string,
    target: "url" | "passwordLink" | "password",
    successMessage: string,
  ) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(target);
      toast({ body: successMessage });
    } catch {
      toast({ body: "复制失败，请手动选择内容。", type: "error" });
    }
  }

  const presetPreview =
    expiryChoice === "custom"
      ? null
      : !expiryDirty && settings?.expiresAt
        ? new Date(settings.expiresAt)
        : resolveShareExpiry({ preset: expiryChoice });

  const primaryActionLabel =
    !settings || settings.mode === "off"
      ? "生成分享链接"
      : settings.isExpired
        ? "重新激活链接"
        : "保存并更新链接";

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

      {settingsQuery.isPending && !settings ? (
        <VStack minHeight={120} hAlign="center" vAlign="center">
          <Spinner size="md" label="正在加载分享设置…" />
        </VStack>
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
      ) : (
        <VStack gap={4}>
          {settings?.shareUrl ? (
            <>
              <VStack gap={2}>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <Text type="label">当前分享链接</Text>
                  <Badge
                    variant={
                      settings.isExpired
                        ? "warning"
                        : settings.mode === "password"
                          ? "info"
                          : "success"
                    }
                    label={
                      settings.isExpired
                        ? "已过期"
                        : settings.mode === "password"
                          ? "密码保护"
                          : "公开生效中"
                    }
                  />
                </HStack>

                <VStack gap={1}>
                  <Text type="label" size="sm">
                    普通链接
                  </Text>
                  <Code style={CODE_BOX_STYLE}>
                    <Text type="inherit" style={CODE_TEXT_STYLE}>
                      {settings.shareUrl}
                    </Text>
                    <IconButton
                      label={copied === "url" ? "已复制普通链接" : "复制普通链接"}
                      tooltip={copied === "url" ? "已复制" : "复制"}
                      variant="ghost"
                      size="sm"
                      icon={
                        <Icon
                          icon={copied === "url" ? Check : Copy}
                          size="sm"
                        />
                      }
                      onClick={() =>
                        void copyValue(
                          settings.shareUrl!,
                          "url",
                          "普通链接已复制。",
                        )
                      }
                    />
                  </Code>
                </VStack>

                {passwordLink ? (
                  <VStack gap={1}>
                    <Text type="label" size="sm">
                      带密码链接
                    </Text>
                    <Code style={CODE_BOX_STYLE}>
                      <Text type="inherit" style={CODE_TEXT_STYLE}>
                        {passwordLink}
                      </Text>
                      <IconButton
                        label={
                          copied === "passwordLink"
                            ? "已复制带密码链接"
                            : "复制带密码链接"
                        }
                        tooltip={copied === "passwordLink" ? "已复制" : "复制"}
                        variant="ghost"
                        size="sm"
                        icon={
                          <Icon
                            icon={copied === "passwordLink" ? Check : Copy}
                            size="sm"
                          />
                        }
                        onClick={() =>
                          void copyValue(
                            passwordLink,
                            "passwordLink",
                            "带密码链接已复制。",
                          )
                        }
                      />
                    </Code>
                  </VStack>
                ) : null}

                {settings.mode === "password" && settings.password ? (
                  <VStack gap={1}>
                    <Text type="label" size="sm">
                      分享密码
                    </Text>
                    <Code style={CODE_BOX_STYLE}>
                      <Text type="inherit" style={CODE_TEXT_STYLE}>
                        {settings.password}
                      </Text>
                      <IconButton
                        label={
                          copied === "password" ? "已复制分享密码" : "复制分享密码"
                        }
                        tooltip={copied === "password" ? "已复制" : "复制"}
                        variant="ghost"
                        size="sm"
                        icon={
                          <Icon
                            icon={copied === "password" ? Check : Copy}
                            size="sm"
                          />
                        }
                        onClick={() =>
                          void copyValue(
                            settings.password!,
                            "password",
                            "分享密码已复制。",
                          )
                        }
                      />
                    </Code>
                  </VStack>
                ) : null}

                {settings.mode === "password" &&
                settings.hasPassword &&
                !settings.password ? (
                  <Text type="supporting" size="sm">
                    这篇分享的密码来自旧版本，重新输入并保存后可显示密码和带密码链接。
                  </Text>
                ) : null}
                {settings.expiresAt ? (
                  <HStack gap={1} vAlign="center" wrap="wrap">
                    <Text type="supporting" size="sm">
                      {settings.isExpired ? "已于" : "有效期至"}
                    </Text>
                    <Timestamp
                      value={settings.expiresAt}
                      format="date_time"
                      type="supporting"
                      size="sm"
                    />
                    {settings.isExpired ? (
                      <Text type="supporting" size="sm">
                        失效
                      </Text>
                    ) : null}
                  </HStack>
                ) : null}
                {hasDraftChanges ? (
                  <Text type="supporting" size="sm">
                    下方设置已修改，保存后将更新生效链接。
                  </Text>
                ) : null}
              </VStack>
              <Divider />
            </>
          ) : null}

          <VStack gap={2}>
            <Text type="label">访问权限</Text>
            <SegmentedControl
              label="访问权限"
              value={mode}
              onChange={(next) => {
                setModeChoice({ noteId, mode: next as ShareMode });
                setError(null);
              }}
              size="sm"
            >
              <SegmentedControlItem value="public" label="公开" />
              <SegmentedControlItem value="password" label="密码" />
            </SegmentedControl>
            <Text type="supporting" size="sm">
              {mode === "password"
                ? "访客需要输入你设置的密码才能查看内容。"
                : "任何拿到链接的人都可以只读查看。"}
            </Text>

            {mode === "password" ? (
              <TextInput
                label="分享密码"
                type="password"
                value={password}
                onChange={(next) => {
                  setPassword(
                    next
                      .replace(/[^A-Za-z0-9]/g, "")
                      .slice(0, SHARE_PASSWORD_LENGTH),
                  );
                  if (error) setError(null);
                }}
                onEnter={() => void saveShareSettings()}
                autoCapitalize="none"
                hasAutoCorrect={false}
                hasSpellCheck={false}
                placeholder={
                  settings?.hasPassword
                    ? "输入新密码以替换旧密码"
                    : "6 位数字或字母"
                }
                description={
                  settings?.hasPassword
                    ? "已设置密码：留空将沿用当前密码，输入 6 位数字或字母可替换。"
                    : "6 位数字或字母，设置后访问时需输入此密码。"
                }
              />
            ) : null}
          </VStack>

          {mode !== "off" ? (
            <>
              <Divider />
              <VStack gap={2}>
                <Text type="label">链接有效期</Text>
                <SegmentedControl
                  label="链接有效期"
                  value={expiryChoice}
                  onChange={(next) => {
                    setExpiryState({ noteId, value: next as ExpiryChoice });
                    if (error) setError(null);
                  }}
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
                    onChange={(next) => {
                      setCustomExpiryState({ noteId, value: next ?? "" });
                      if (error) setError(null);
                    }}
                    min={toLocalDateTimeInput(new Date())}
                    max={maxCustomExpiry}
                    hasSeconds
                    placeholder="选择日期"
                    timePlaceholder="选择时间"
                    presentation="bottom-sheet"
                    description={`精确到秒，按你当前所在时区计算，最长 ${SHARE_MAX_EXPIRY_DAYS} 天。`}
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

              <Divider />
              <VStack gap={2}>
                <Switch
                  label="自定义链接后缀"
                  value={isCustomTokenEnabled}
                  labelPosition="start"
                  labelSpacing="spread"
                  width="100%"
                  onChange={(enabled) => {
                    setCustomTokenModeChoice({ noteId, enabled });
                    setCustomTokenChoice({ noteId, value: "" });
                    setError(null);
                  }}
                  description={
                    isCustomTokenEnabled
                      ? "已开启：填写专属后缀；关闭后将使用自动生成的后缀。"
                      : "关闭时使用自动生成的后缀；开启后可设置专属链接。"
                  }
                />
                {isCustomTokenEnabled ? (
                  <>
                    <TextInput
                      label="链接后缀"
                      value={tokenValue}
                      onChange={(next) => {
                        setCustomTokenChoice({ noteId, value: next });
                        setError(null);
                      }}
                      onEnter={() => void saveShareSettings()}
                      placeholder="例如 my-note"
                      hasClear
                      autoCapitalize="none"
                      hasAutoCorrect={false}
                      hasSpellCheck={false}
                      description="3–64 位字母、数字、连字符 (-) 或下划线 (_)。"
                      status={
                        isCustomTokenInvalid && trimmedToken
                          ? {
                              type: "error",
                              message: "仅支持 3–64 位字母、数字、- 和 _",
                            }
                          : undefined
                      }
                    />
                    {trimmedToken &&
                    !isCustomTokenInvalid &&
                    typeof window !== "undefined" ? (
                      <Text type="supporting" size="sm" wordBreak="break-all">
                        {`链接预览：${window.location.origin}/share/${trimmedToken}`}
                      </Text>
                    ) : null}
                  </>
                ) : null}
              </VStack>
            </>
          ) : null}
        </VStack>
      )}
    </VStack>
  );

  const footer = (
    <HStack gap={2} vAlign="center" hAlign="between" wrap="wrap">
      <HStack gap={2} wrap="wrap">
        {settings && settings.mode !== "off" ? (
          <Button
            label="关闭分享"
            variant="destructive"
            size="sm"
            isLoading={closeShareMutation.isPending}
            isDisabled={closeShareMutation.isPending}
            onClick={() => void closeShare()}
          />
        ) : null}
      </HStack>
      <HStack gap={2} hAlign="end" wrap="wrap">
        <Button
          label="关闭"
          variant="ghost"
          onClick={() => handleOpenChange(false)}
        />
        {settings ? (
          <Button
            label={primaryActionLabel}
            variant="primary"
            size="sm"
            icon={<Icon icon={Link2} size="sm" />}
            isLoading={saveMutation.isPending}
            onClick={() => void saveShareSettings()}
          />
        ) : null}
      </HStack>
    </HStack>
  );

  return (
    <AdaptiveDialog
      isOpen={isOpen}
      onOpenChange={handleOpenChange}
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

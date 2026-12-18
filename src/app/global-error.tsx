"use client";

import "./globals.css";
import { useEffect } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import zhCN from "@astryxdesign/core/locales/zh-CN.generated.js";
import { InternationalizationProvider } from "@astryxdesign/core/i18n";
import { AppTheme } from "@/components/theme/app-theme";
import { alibabaPuHuiTi } from "@/lib/fonts";
import { DEFAULT_THEME_SLUG } from "@/lib/theme-mode";

function getErrorMessage(error: unknown) {
  if (error instanceof Error) {
    return error.message || "没有提供错误详情。";
  }
  if (typeof error === "string") {
    return error || "没有提供错误详情。";
  }
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message || "没有提供错误详情。";
  }
  return "发生了未知错误。";
}

function getErrorDigest(error: unknown) {
  if (
    typeof error === "object" &&
    error !== null &&
    "digest" in error &&
    typeof error.digest === "string"
  ) {
    return error.digest;
  }
  return null;
}

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const message = getErrorMessage(error);
  const digest = getErrorDigest(error);

  return (
    <html lang="zh-CN" dir="ltr" className={alibabaPuHuiTi.variable}>
      <body>
        <InternationalizationProvider
          locale="zh-CN"
          messages={{ "zh-CN": zhCN }}
        >
          <AppTheme initialMode="system" initialTheme={DEFAULT_THEME_SLUG}>
            <Center axis="both" minHeight="100dvh" padding={6}>
              <VStack gap={4} maxWidth="34rem" hAlign="center">
                <VStack gap={1} hAlign="center">
                  <Heading level={1}>页面发生错误</Heading>
                  <Text type="supporting" justify="center">
                    应用遇到了无法恢复的错误。你可以重试，或记录以下信息以便排查。
                  </Text>
                </VStack>
                <Banner
                  status="error"
                  title="错误信息"
                  description={message}
                  collapsible={false}
                />
                {digest && (
                  <Text type="supporting" size="sm">
                    错误编号：{digest}
                  </Text>
                )}
                <Button
                  label="重试"
                  variant="primary"
                  onClick={retry}
                />
              </VStack>
            </Center>
          </AppTheme>
        </InternationalizationProvider>
      </body>
    </html>
  );
}

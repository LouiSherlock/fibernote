"use client";

import { AuthForm } from "@/components/forms/auth-form";
import { BrandIllustration } from "@/components/forms/brand-illustration";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { NotebookPen } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";

function BrandMark() {
  return (
    <HStack gap={2} vAlign="center">
      <Icon icon={NotebookPen} color="accent" size="lg" />
      <VStack gap={0}>
        <Text type="large" weight="semibold">
          云笺
        </Text>
        <Text type="supporting" size="2xs" color="secondary">
          个人知识空间
        </Text>
      </VStack>
    </HStack>
  );
}

function VisualPanel() {
  return (
    <VStack padding={3} height="100%">
      <VStack
        className="login-visual-panel"
        height="100%"
        minHeight={480}
        hAlign="center"
        vAlign="center"
        gap={6}
        padding={6}
      >
        <VStack width="100%" maxWidth={320}>
          <BrandIllustration />
        </VStack>
        <VStack gap={2} hAlign="center" maxWidth={320}>
          <Text
            type="large"
            weight="semibold"
            justify="center"
            textWrap="balance"
          >
            记录灵感，让想法有迹可循
          </Text>
          <Text type="supporting" justify="center" color="secondary">
            笔记安全保存在云端，随时可以继续书写。
          </Text>
        </VStack>
      </VStack>
    </VStack>
  );
}

export function LoginView() {
  const isNarrow = useMediaQuery("(max-width: 767px)");

  return (
    <Center axis="both" padding={isNarrow ? 4 : 5} minHeight="100dvh">
      <VStack gap={3} width="100%" maxWidth={960} hAlign="stretch">
        <HStack hAlign="end">
          <ThemeToggle />
        </HStack>

        <Card padding={0} elevation="low">
          <Grid columns={isNarrow ? 1 : 2} gap={0}>
            <VStack
              padding={isNarrow ? 5 : 8}
              minHeight={isNarrow ? undefined : 600}
              gap={6}
              hAlign="stretch"
            >
              <BrandMark />
              <VStack className="login-form-area" height="100%">
                <AuthForm />
              </VStack>
            </VStack>
            {isNarrow ? null : <VisualPanel />}
          </Grid>
        </Card>

        <Text type="supporting" size="sm" justify="center">
          笔记保存在云端，登录后可在所有设备上访问。
        </Text>
      </VStack>
    </Center>
  );
}

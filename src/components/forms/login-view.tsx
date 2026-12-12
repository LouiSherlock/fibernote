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
    <VStack padding={4} height="100%">
      <VStack
        className="login-visual-panel"
        height="100%"
        minHeight={560}
        hAlign="center"
        vAlign="center"
        gap={8}
        padding={8}
      >
        <VStack width="100%" maxWidth={420}>
          <BrandIllustration />
        </VStack>
        <VStack gap={2} hAlign="center" maxWidth={360}>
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
    <Center axis="both" padding={isNarrow ? 4 : 6} minHeight="100dvh">
      <VStack gap={4} width="100%" maxWidth={1180} hAlign="stretch">
        <HStack hAlign="end">
          <ThemeToggle />
        </HStack>

        <Card padding={0} elevation="low">
          <Grid columns={isNarrow ? 1 : 2} gap={0}>
            <VStack
              padding={isNarrow ? 6 : 10}
              minHeight={isNarrow ? undefined : 700}
              gap={8}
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

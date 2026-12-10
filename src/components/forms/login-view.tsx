"use client";

import { AuthForm } from "@/components/forms/auth-form";
import { BrandIllustration } from "@/components/forms/brand-illustration";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack } from "@astryxdesign/core/HStack";
import { Section } from "@astryxdesign/core/Section";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { ThemeToggle } from "@/components/theme/theme-toggle";

function BrandPanel() {
  return (
    <Section variant="transparent" className="login-brand-panel">
      <VStack
        gap={6}
        padding={8}
        hAlign="center"
        vAlign="center"
        minHeight="100%"
      >
        <BrandIllustration />
      </VStack>
    </Section>
  );
}

export function LoginView() {
  const isNarrow = useMediaQuery("(max-width: 767px)");

  return (
    <Center axis="both" padding={isNarrow ? 4 : 6} minHeight="100dvh">
      <VStack gap={6} width="100%" maxWidth={920} hAlign="stretch">
        <HStack hAlign="end">
          <ThemeToggle />
        </HStack>

        <Card padding={0} elevation="med">
          <Grid columns={isNarrow ? 1 : 2} gap={0}>
            <VStack padding={isNarrow ? 6 : 8} hAlign="stretch">
              <AuthForm />
            </VStack>
            {isNarrow ? null : <BrandPanel />}
          </Grid>
        </Card>

        <Text type="supporting" size="sm" justify="center">
          笔记保存在云端，登录后可在所有设备上访问。
        </Text>
      </VStack>
    </Center>
  );
}

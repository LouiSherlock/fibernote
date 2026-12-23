import type { ReactNode } from "react";
import { headers } from "next/headers";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack } from "@astryxdesign/core/HStack";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { NotebookPen } from "lucide-react";
import { BrandIllustration } from "@/components/forms/brand-illustration";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { auth } from "@/lib/auth";
import { redirectToDefaultFolder } from "@/lib/default-folder-route";

// Auth pages read the session cookie and redirect signed-in users.
export const instant = false;

function BrandMark() {
  return (
    <HStack gap={2} vAlign="center">
      <NotebookPen
        aria-hidden="true"
        size={28}
        style={{ color: "var(--color-accent)" }}
      />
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
    <VStack padding={3} height="100%" className="auth-visual-column">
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

export default async function AuthLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) await redirectToDefaultFolder(session.user.id);

  return (
    <Center
      axis="both"
      padding={5}
      minHeight="100dvh"
      className="auth-shell"
    >
      <VStack gap={3} width="100%" maxWidth={960} hAlign="stretch">
        <HStack hAlign="end">
          <ThemeToggle />
        </HStack>

        <Card padding={0} elevation="low">
          <Grid
            columns={{ minWidth: 320, max: 2, repeat: "fit" }}
            gap={0}
          >
            <VStack
              padding={8}
              minHeight={600}
              gap={6}
              hAlign="stretch"
              className="auth-form-column"
            >
              <BrandMark />
              <VStack className="login-form-area" height="100%">
                {children}
              </VStack>
            </VStack>
            <VisualPanel />
          </Grid>
        </Card>

        <Text type="supporting" size="sm" justify="center">
          笔记保存在云端，登录后可在所有设备上访问。
        </Text>
      </VStack>
    </Center>
  );
}

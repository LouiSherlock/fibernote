"use client";

import { AuthForm } from "@/components/forms/auth-form";
import { Badge } from "@astryxdesign/core/Badge";
import { Center } from "@astryxdesign/core/Center";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { ThemeToggle } from "@/components/theme/theme-toggle";

const FEATURES = [
  {
    title: "断网也能继续写",
    description: "笔记先写进本机，网络恢复后自动同步，不打断思路。",
  },
  {
    title: "每个想法都有归处",
    description: "用标签整理主题，搜索标题与正文，随时找回。",
  },
  {
    title: "Markdown 写作体验",
    description: "专注纯文本写作，随时切换到排版预览。",
  },
];

function Brand() {
  return (
    <VStack gap={3}>
      <Badge label="离线优先 · 多端同步" variant="info" />
      <Heading level={1} type="display-2">
        让每个想法，都有迹可循。
      </Heading>
      <Text type="large" color="secondary">
        云笺是一个安静的个人知识空间。先写下来，剩下的交给自动同步。
      </Text>
    </VStack>
  );
}

export function LoginView() {
  const isNarrow = useMediaQuery("(max-width: 767px)");

  if (isNarrow) {
    return (
      <Center axis="both" padding={5} minHeight="100dvh">
        <VStack gap={5} width="100%" maxWidth={420} hAlign="stretch">
          <HStack hAlign="end">
            <ThemeToggle />
          </HStack>
          <VStack gap={1} hAlign="center">
            <Heading level={1}>云笺</Heading>
            <Text type="supporting" justify="center">
              记录灵感，让想法有迹可循。
            </Text>
          </VStack>
          <AuthForm />
          <Text type="supporting" size="sm" justify="center">
            登录后，本机数据会与你的账号隔离保存。
          </Text>
        </VStack>
      </Center>
    );
  }

  return (
    <Center axis="both" padding={6} minHeight="100dvh">
      <Grid
        columns={{ minWidth: 340, max: 2 }}
        gap={8}
        width="100%"
        maxWidth={1000}
        align="center"
      >
        <VStack gap={6} maxWidth={520}>
          <Brand />
          <List density="spacious">
            {FEATURES.map((feature) => (
              <ListItem
                key={feature.title}
                label={feature.title}
                description={feature.description}
                startContent={<Icon icon="check" color="success" size="sm" />}
                align="start"
              />
            ))}
          </List>
        </VStack>

        <VStack gap={3} hAlign="center" width="100%">
          <HStack hAlign="end" width="100%">
            <ThemeToggle />
          </HStack>
          <AuthForm />
          <Text type="supporting" size="sm" justify="center">
            登录后，本机数据会与你的账号隔离保存。
          </Text>
        </VStack>
      </Grid>
    </Center>
  );
}

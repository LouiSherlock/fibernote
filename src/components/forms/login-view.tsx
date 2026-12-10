"use client";

import { AuthForm } from "@/components/forms/auth-form";
import { Badge } from "@astryxdesign/core/Badge";
import { Card } from "@astryxdesign/core/Card";
import { Center } from "@astryxdesign/core/Center";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { List, ListItem } from "@astryxdesign/core/List";
import { Section } from "@astryxdesign/core/Section";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { ThemeToggle } from "@/components/theme/theme-toggle";

const FEATURES = [
  {
    title: "随时随地记录",
    description: "笔记保存在云端，手机和电脑打开即可继续编辑。",
  },
  {
    title: "每条想法都有归处",
    description: "用文件夹和标签整理，搜索即可找回。",
  },
  {
    title: "专注的 Markdown 写作",
    description: "支持公式与流程图，编辑和预览随时切换。",
  },
];

function BrandPanel() {
  return (
    <Section variant="muted">
      <VStack gap={6} padding={8} hAlign="stretch">
        <VStack gap={3}>
          <Badge label="云笺 · 个人知识空间" variant="info" />
          <Heading level={2} type="display-3">
            把每一个想法，安放在这里
          </Heading>
          <Text type="body" color="secondary">
            写下想法，随时找回。
          </Text>
        </VStack>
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

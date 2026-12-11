"use client";

import { useEffect } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Center } from "@astryxdesign/core/Center";
import { Heading } from "@astryxdesign/core/Heading";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Center axis="both" minHeight="100dvh" padding={6}>
      <VStack gap={4} maxWidth="34rem" hAlign="center">
        <VStack gap={1} hAlign="center">
          <Heading level={1}>笔记工作区加载失败</Heading>
          <Text type="supporting" justify="center">
            网络或服务暂时不可用。你的笔记仍在服务器上，重试即可。
          </Text>
        </VStack>
        <Button label="重新加载" variant="primary" onClick={reset} />
      </VStack>
    </Center>
  );
}

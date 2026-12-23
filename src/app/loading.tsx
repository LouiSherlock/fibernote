import { Center } from "@astryxdesign/core/Center";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";

export default function Loading() {
  return (
    <Center
      axis="both"
      padding={4}
      minHeight="100dvh"
      role="status"
      aria-live="polite"
      aria-label="正在加载"
    >
      <VStack gap={4} hAlign="center">
        <svg
          className="app-loading-mark"
          viewBox="0 0 64 64"
          aria-hidden="true"
          focusable="false"
        >
          <circle className="app-loading-track" cx="32" cy="32" r="25" />
          <circle className="app-loading-arc" cx="32" cy="32" r="25" />
          <circle className="app-loading-dot" cx="32" cy="32" r="3.5" />
        </svg>
        <Text type="supporting" size="sm" color="secondary" aria-hidden="true">
          正在加载
        </Text>
      </VStack>
    </Center>
  );
}

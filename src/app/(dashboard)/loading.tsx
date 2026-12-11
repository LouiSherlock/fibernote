import { AppShell } from "@astryxdesign/core/AppShell";
import { HStack } from "@astryxdesign/core/HStack";
import {
  Layout,
  LayoutContent,
  LayoutPanel,
} from "@astryxdesign/core/Layout";
import { Skeleton } from "@astryxdesign/core/Skeleton";
import { VStack } from "@astryxdesign/core/VStack";

export default function DashboardLoading() {
  return (
    <AppShell
      height="fill"
      contentPadding={0}
      variant="elevated"
      topNav={
        <HStack padding={4} hAlign="between" vAlign="center">
          <Skeleton width={120} height={20} />
          <HStack gap={2}>
            <Skeleton width={64} height={28} radius={2} />
            <Skeleton width={96} height={28} radius={2} />
          </HStack>
        </HStack>
      }
      sideNav={
        <VStack padding={3} gap={2} width="100%">
          <Skeleton height={20} width="45%" index={0} />
          <Skeleton height={32} radius={2} index={1} />
          <Skeleton height={32} radius={2} index={2} />
          <Skeleton height={32} radius={2} index={3} />
          <Skeleton height={16} width="40%" index={4} />
          <Skeleton height={28} radius={2} index={5} />
        </VStack>
      }
    >
      <Layout
        height="fill"
        start={
          <LayoutPanel
            width={320}
            hasDivider
            padding={0}
            label="载入笔记列表"
          >
            <VStack padding={4} gap={3}>
              <Skeleton height={28} width="50%" />
              <Skeleton height={36} radius={2} />
              <VStack gap={2}>
                {[0, 1, 2, 3, 4].map((index) => (
                  <Skeleton
                    key={index}
                    height={52}
                    radius={2}
                    index={index + 1}
                  />
                ))}
              </VStack>
            </VStack>
          </LayoutPanel>
        }
        content={
          <LayoutContent padding={6} label="载入笔记编辑器">
            <VStack gap={4}>
              <Skeleton height={40} width="55%" />
              <Skeleton height={18} width="28%" />
              <Skeleton height={260} radius={2} />
            </VStack>
          </LayoutContent>
        }
      />
    </AppShell>
  );
}

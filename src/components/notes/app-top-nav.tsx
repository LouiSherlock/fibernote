"use client";

import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Text } from "@astryxdesign/core/Text";
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav";
import { VStack } from "@astryxdesign/core/VStack";
import { LogOut, RefreshCw, Trash2 } from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";

interface AppTopNavProps {
  accountName: string;
  accountEmail: string;
  isNarrow: boolean;
  onRefresh: () => Promise<void>;
  onOpenTrash: () => void;
  onSignOut: () => void;
}

export function AppTopNav({
  accountName,
  accountEmail,
  isNarrow,
  onRefresh,
  onOpenTrash,
  onSignOut,
}: AppTopNavProps) {
  return (
    <TopNav
      label="云笺主导航"
      heading={<TopNavHeading heading="云笺" subheading="个人知识空间" />}
      endContent={
        <HStack gap={2} vAlign="center">
          <IconButton
            label="刷新"
            tooltip="重新加载笔记"
            icon={<Icon icon={RefreshCw} color="inherit" />}
            variant="ghost"
            size="sm"
            clickAction={onRefresh}
          />

          <ThemeToggle />

          <DropdownMenu
            presentation="adaptive"
            button={{
              label: isNarrow ? "账户" : accountName,
              variant: "ghost",
              size: "sm",
            }}
            header={
              <VStack gap={0.5} padding={2}>
                <Text type="label" color="primary" weight="semibold">
                  {accountName}
                </Text>
                <Text type="supporting" size="sm" color="secondary">
                  {accountEmail}
                </Text>
              </VStack>
            }
            items={[
              { type: "divider" },
              {
                label: "回收站",
                icon: Trash2,
                onClick: onOpenTrash,
              },
              { type: "divider" },
              {
                label: "退出登录",
                icon: LogOut,
                variant: "destructive",
                onClick: onSignOut,
              },
            ]}
          />
        </HStack>
      }
    />
  );
}

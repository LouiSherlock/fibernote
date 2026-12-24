"use client";

import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Text } from "@astryxdesign/core/Text";
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import { Info, LogOut, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  UserAvatar,
  refreshUserAvatarSeed,
} from "@/components/common/user-avatar";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AI_ASSISTANT_NAME } from "@/lib/ai/assistant-name";

interface AppTopNavProps {
  accountId: string;
  accountName: string;
  accountEmail: string;
  isNarrow: boolean;
  isAiOpen: boolean;
  onToggleAi: () => void;
  onRefresh: () => Promise<void>;
  onOpenTrash: () => void;
  onSignOut: () => void;
}

export function AppTopNav({
  accountId,
  accountName,
  accountEmail,
  isNarrow,
  isAiOpen,
  onToggleAi,
  onRefresh,
  onOpenTrash,
  onSignOut,
}: AppTopNavProps) {
  // Below the shell's side-nav breakpoint (lg) the drawer owns the theme and
  // account controls, so the compact top bar keeps only refresh and the menu.
  const isDrawerNav = useMediaQuery("(max-width: 1023px)");
  const router = useRouter();

  return (
    <TopNav
      label="云笺主导航"
      heading={<TopNavHeading heading="云笺" subheading="" />}
      endContent={
        <HStack gap={2} vAlign="center">
          <IconButton
            label={AI_ASSISTANT_NAME}
            tooltip={AI_ASSISTANT_NAME}
            icon={<Icon icon={Sparkles} color="inherit" />}
            variant={isAiOpen ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={isAiOpen}
            onClick={onToggleAi}
          />

          <IconButton
            label="刷新"
            tooltip="重新加载笔记"
            icon={<Icon icon={RefreshCw} color="inherit" />}
            variant="ghost"
            size="sm"
            clickAction={onRefresh}
          />

          {isDrawerNav ? null : <ThemeToggle />}

          {isDrawerNav ? null : (
            <DropdownMenu
              presentation="adaptive"
              renderTrigger={(triggerProps) => (
                <UserAvatar
                  {...triggerProps}
                  userId={accountId}
                  name={accountName}
                  size="sm"
                  changeOnClick={false}
                  alt={`${isNarrow ? "账户" : accountName}的账户菜单`}
                  tooltip="账户菜单"
                />
              )}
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
                {
                  label: "更换头像",
                  icon: RefreshCw,
                  onClick: () => refreshUserAvatarSeed(accountId),
                },
                { type: "divider" },
                {
                  label: "回收站",
                  icon: Trash2,
                  onClick: onOpenTrash,
                },
                {
                  label: "关于",
                  icon: Info,
                  onClick: () => router.push("/about"),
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
          )}
        </HStack>
      }
    />
  );
}

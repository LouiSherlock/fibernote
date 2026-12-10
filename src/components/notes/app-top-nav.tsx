"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { Text } from "@astryxdesign/core/Text";
import { TopNav, TopNavHeading } from "@astryxdesign/core/TopNav";
import type { SyncStatus } from "@/lib/ui-store";
import { ThemeToggle } from "@/components/theme/theme-toggle";

const SYNC_LABELS: Record<
  SyncStatus,
  { label: string; variant: "success" | "accent" | "error" | "neutral" }
> = {
  idle: { label: "已同步", variant: "success" },
  syncing: { label: "同步中", variant: "accent" },
  error: { label: "同步失败", variant: "error" },
  offline: { label: "离线", variant: "neutral" },
};

interface AppTopNavProps {
  accountName: string;
  accountEmail: string;
  status: SyncStatus;
  pendingCount: number;
  isNarrow: boolean;
  onSync: () => void;
  onSignOut: () => void;
}

export function AppTopNav({
  accountName,
  accountEmail,
  status,
  pendingCount,
  isNarrow,
  onSync,
  onSignOut,
}: AppTopNavProps) {
  const sync = SYNC_LABELS[status];

  return (
    <TopNav
      label="云笺主导航"
      heading={<TopNavHeading heading="云笺" subheading="个人知识空间" />}
      endContent={
        <HStack gap={2} vAlign="center">
          <HStack gap={2} vAlign="center">
            <StatusDot variant={sync.variant} label={sync.label} />
            {!isNarrow && (
              <Text type="supporting" size="sm">
                {sync.label}
              </Text>
            )}
            {pendingCount > 0 && (
              <Badge
                label={`${pendingCount} 项待同步`}
                variant="warning"
              />
            )}
          </HStack>

          {isNarrow ? (
            <IconButton
              label="保存"
              tooltip="保存并同步"
              icon={<Icon icon="checkDouble" />}
              variant="secondary"
              size="sm"
              isLoading={status === "syncing"}
              onClick={onSync}
            />
          ) : (
            <Button
              label="保存"
              variant="ghost"
              size="sm"
              tooltip="保存并同步所有修改"
              isLoading={status === "syncing"}
              onClick={onSync}
            />
          )}

          <ThemeToggle />

          <DropdownMenu
            presentation="adaptive"
            button={{
              label: isNarrow ? "账户" : accountName,
              variant: "ghost",
              size: "sm",
            }}
            items={[
              {
                label: accountName,
                description: accountEmail,
                isDisabled: true,
              },
              { type: "divider" },
              {
                label: "退出登录",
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

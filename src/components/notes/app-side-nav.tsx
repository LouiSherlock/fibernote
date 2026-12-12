"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Badge } from "@astryxdesign/core/Badge";
import { BottomSheet } from "@astryxdesign/core/BottomSheet";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { ContextMenu } from "@astryxdesign/core/ContextMenu";
import { Divider } from "@astryxdesign/core/Divider";
import { Heading } from "@astryxdesign/core/Heading";
import { HStack } from "@astryxdesign/core/HStack";
import { HoverCard } from "@astryxdesign/core/HoverCard";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import {
  SideNav,
  SideNavItem,
  SideNavSection,
} from "@astryxdesign/core/SideNav";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import {
  Folder as FolderIcon,
  FolderPlus,
  LogOut,
  Plus,
  Tag as TagIcon,
  Trash2,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import type { Folder, Tag } from "@/lib/workspace-types";

interface AppSideNavProps {
  folders: Folder[];
  tags: Tag[];
  accountName: string;
  accountEmail: string;
  selectedFolderId: string;
  isTrashView: boolean;
  selectedTagId: string | null;
  folderCounts: Record<string, number>;
  tagCounts: Record<string, number>;
  onSelectFolder: (folderId: string) => void;
  onCreateFolder: () => void;
  onRenameFolder: (folder: Folder) => void;
  onDeleteFolder: (folder: Folder) => void;
  onFilter: (tagId: string | null) => void;
  onCreateTag: () => void;
  onRenameTag: (tag: Tag) => void;
  onDeleteTag: (tag: Tag) => void;
  onOpenTrash: () => void;
  onSignOut: () => void;
}

interface ManagedSideNavItemProps {
  label: string;
  icon: ReactNode;
  isSelected: boolean;
  count: number;
  onClick: () => void;
  actions: ((onOpenChange: (isOpen: boolean) => void) => ReactNode) | null;
}

function ManagedSideNavItem({
  label,
  icon,
  isSelected,
  count,
  onClick,
  actions,
}: ManagedSideNavItemProps) {
  const isTouchOnly = useMediaQuery("(hover: none) and (any-hover: none)");
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [isKeyboardNavigation, setIsKeyboardNavigation] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const showActions = Boolean(
    actions && (isTouchOnly || isHovered || isFocused || isMenuOpen),
  );

  return (
    <HStack
      width="100%"
      onPointerEnter={() => setIsHovered(true)}
      onPointerLeave={() => setIsHovered(false)}
      onPointerDownCapture={() => {
        setIsKeyboardNavigation(false);
        setIsFocused(false);
      }}
      onKeyDownCapture={() => setIsKeyboardNavigation(true)}
      onFocusCapture={() => {
        if (isKeyboardNavigation) setIsFocused(true);
      }}
      onBlurCapture={(event) => {
        const nextTarget = event.relatedTarget;
        if (
          !(nextTarget instanceof Node) ||
          !event.currentTarget.contains(nextTarget)
        ) {
          setIsFocused(false);
        }
      }}
    >
      <SideNavItem
        label={label}
        icon={icon}
        isSelected={isSelected}
        onClick={onClick}
        endContent={
          count > 0 ? <Badge label={count} variant="neutral" /> : null
        }
        actions={showActions ? actions?.(setIsMenuOpen) : null}
      />
    </HStack>
  );
}

export function AppSideNav({
  folders,
  tags,
  accountName,
  accountEmail,
  selectedFolderId,
  isTrashView,
  selectedTagId,
  folderCounts,
  tagCounts,
  onSelectFolder,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onFilter,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
  onOpenTrash,
  onSignOut,
}: AppSideNavProps) {
  const isDrawerNav = useMediaQuery("(max-width: 1023px)");
  const [isCreateSheetOpen, setIsCreateSheetOpen] = useState(false);

  const createActions = (
    <HStack
      className="floating-action-footer"
      padding={3}
      hAlign="end"
      vAlign="center"
    >
      <HoverCard
        label="新建项目"
        placement="above"
        alignment="end"
        delay={150}
        hideDelay={350}
        content={
          <VStack gap={1}>
            <Button
              label="新建文件夹"
              variant="ghost"
              size="sm"
              icon={<Icon icon={FolderPlus} size="sm" color="secondary" />}
              onClick={onCreateFolder}
            />
            <Button
              label="新增标签"
              variant="ghost"
              size="sm"
              icon={<Icon icon={TagIcon} size="sm" color="secondary" />}
              onClick={onCreateTag}
            />
          </VStack>
        }
      >
        <IconButton
          label="新建文件夹或标签"
          icon={<Icon icon={Plus} color="inherit" />}
          variant="ghost"
          size="lg"
          elevation="low"
        />
      </HoverCard>
    </HStack>
  );

  const sideNavFooter = isDrawerNav ? (
    <VStack className="note-drawer-account" gap={3}>
      <HStack hAlign="end" paddingInline={1}>
        <IconButton
          label="新建"
          tooltip="新建文件夹或标签"
          icon={<Icon icon={Plus} color="inherit" />}
          variant="ghost"
          size="lg"
          elevation="low"
          onClick={() => setIsCreateSheetOpen(true)}
        />
      </HStack>
      <SideNavSection title="">
        <Card variant="muted" padding={3}>
          <VStack gap={3}>
            <HStack width="100%" gap={2} vAlign="center" hAlign="between">
              <HStack gap={2} vAlign="center" className="min-w-0">
                <Avatar name={accountName} size="sm" />
                <VStack gap={0} className="min-w-0">
                  <Text type="label" size="sm" weight="medium" maxLines={1}>
                    {accountName}
                  </Text>
                  <Text
                    type="supporting"
                    size="2xs"
                    color="secondary"
                    maxLines={1}
                  >
                    {accountEmail}
                  </Text>
                </VStack>
              </HStack>
              <ThemeToggle />
            </HStack>
            <Divider />
            <VStack gap={1}>
              <SideNavItem
                label="回收站"
                icon={<Icon icon={Trash2} size="sm" />}
                onClick={onOpenTrash}
              />
              <SideNavItem
                label="退出登录"
                icon={<Icon icon={LogOut} size="sm" />}
                onClick={onSignOut}
              />
            </VStack>
          </VStack>
        </Card>
      </SideNavSection>
    </VStack>
  ) : (
    createActions
  );

  return (
    <>
      <ContextMenu
        label="文件夹导航操作"
        items={[{ label: "新建文件夹", onClick: onCreateFolder }]}
      >
      <SideNav
        aria-label="笔记导航"
        footer={sideNavFooter}
        collapsible={
          isDrawerNav
            ? false
            : { hasButton: true, buttonLabel: "折叠或展开侧边栏" }
        }
        resizable={
          isDrawerNav
            ? false
            : {
                defaultWidth: 236,
                minWidth: 192,
                maxWidth: 320,
                autoSaveId: "fibernote-sidenav-width",
              }
        }
        onContextMenu={(event) => {
          if (
            event.target instanceof Element &&
            event.target.closest("[role='group'], button, a")
          ) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
      <SideNavSection title="文件夹">
        <VStack gap={2}>
          {folders.map((folder) => (
            <ManagedSideNavItem
              key={folder.id}
              label={folder.name}
              icon={<Icon icon={FolderIcon} size="sm" />}
              isSelected={!isTrashView && selectedFolderId === folder.id}
              count={folderCounts[folder.id] ?? 0}
              onClick={() => onSelectFolder(folder.id)}
              actions={
                folder.isDefault
                  ? null
                  : (onOpenChange) => (
                      <DropdownMenu
                        button={{
                          label: `管理文件夹 ${folder.name}`,
                          size: "sm",
                          variant: "ghost",
                          isIconOnly: true,
                          icon: <Icon icon="moreHorizontal" />,
                        }}
                        presentation="adaptive"
                        onOpenChange={onOpenChange}
                        items={[
                          {
                            label: "重命名",
                            onClick: () => onRenameFolder(folder),
                          },
                          { type: "divider" },
                          {
                            label: "删除文件夹",
                            variant: "destructive",
                            onClick: () => onDeleteFolder(folder),
                          },
                        ]}
                      />
                    )
              }
            />
          ))}
        </VStack>
      </SideNavSection>

      <SideNavSection title="标签">
        <VStack gap={2}>
          {tags.map((tag) => (
            <ManagedSideNavItem
              key={tag.id}
              label={tag.name}
              icon={<Icon icon={TagIcon} size="sm" />}
              isSelected={selectedTagId === tag.id}
              count={tagCounts[tag.id] ?? 0}
              onClick={() => onFilter(tag.id)}
              actions={(onOpenChange) => (
                <DropdownMenu
                  button={{
                    label: `管理标签 ${tag.name}`,
                    size: "sm",
                    variant: "ghost",
                    isIconOnly: true,
                    icon: <Icon icon="moreHorizontal" />,
                  }}
                  presentation="adaptive"
                  onOpenChange={onOpenChange}
                  items={[
                    {
                      label: "重命名",
                      onClick: () => onRenameTag(tag),
                    },
                    { type: "divider" },
                    {
                      label: "删除标签",
                      variant: "destructive",
                      onClick: () => onDeleteTag(tag),
                    },
                  ]}
                />
              )}
            />
          ))}
          {tags.length === 0 && (
            <Text type="supporting" size="sm">
              还没有标签。创建标签后，可以给笔记分类。
            </Text>
          )}
        </VStack>
      </SideNavSection>
      </SideNav>
      </ContextMenu>

      <BottomSheet
        isOpen={isCreateSheetOpen}
        onOpenChange={setIsCreateSheetOpen}
        label="新建"
        height="hug"
        padding={5}
      >
        <VStack gap={4}>
          <VStack gap={1}>
            <Heading level={2}>新建</Heading>
            <Text type="supporting">选择要创建的内容。</Text>
          </VStack>
          <VStack gap={2} hAlign="stretch">
            <Button
              label="新建文件夹"
              variant="secondary"
              size="lg"
              icon={<Icon icon={FolderPlus} />}
              onClick={() => {
                setIsCreateSheetOpen(false);
                onCreateFolder();
              }}
            />
            <Button
              label="新建标签"
              variant="secondary"
              size="lg"
              icon={<Icon icon={TagIcon} />}
              onClick={() => {
                setIsCreateSheetOpen(false);
                onCreateTag();
              }}
            />
          </VStack>
        </VStack>
      </BottomSheet>
    </>
  );
}

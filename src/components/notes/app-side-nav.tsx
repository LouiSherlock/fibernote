"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { ContextMenu } from "@astryxdesign/core/ContextMenu";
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
  Plus,
  Tag as TagIcon,
} from "lucide-react";
import type { Folder, Tag } from "@/lib/workspace-types";

interface AppSideNavProps {
  folders: Folder[];
  tags: Tag[];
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
}: AppSideNavProps) {
  return (
    <ContextMenu
      label="空间导航操作"
      items={[{ label: "新建文件夹", onClick: onCreateFolder }]}
    >
      <SideNav
        aria-label="笔记导航"
        footer={
          <HStack
            className="floating-action-footer"
            padding={4}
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
      <SideNavSection title="空间">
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
  );
}

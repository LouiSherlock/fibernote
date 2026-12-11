"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { ContextMenu } from "@astryxdesign/core/ContextMenu";
import { HStack } from "@astryxdesign/core/HStack";
import { HoverCard } from "@astryxdesign/core/HoverCard";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import {
  SideNav,
  SideNavItem,
  SideNavSection,
} from "@astryxdesign/core/SideNav";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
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
  trashCount: number;
  tagCounts: Record<string, number>;
  onSelectFolder: (folderId: string) => void;
  onShowTrash: () => void;
  onCreateFolder: () => void;
  onRenameFolder: (folder: Folder) => void;
  onDeleteFolder: (folder: Folder) => void;
  onFilter: (tagId: string | null) => void;
  onCreateTag: () => void;
  onRenameTag: (tag: Tag) => void;
  onDeleteTag: (tag: Tag) => void;
}

export function AppSideNav({
  folders,
  tags,
  selectedFolderId,
  isTrashView,
  selectedTagId,
  folderCounts,
  trashCount,
  tagCounts,
  onSelectFolder,
  onShowTrash,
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
            <SideNavItem
              key={folder.id}
              label={folder.name}
              icon={<Icon icon={FolderIcon} size="sm" />}
              isSelected={!isTrashView && selectedFolderId === folder.id}
              onClick={() => onSelectFolder(folder.id)}
              endContent={
                folderCounts[folder.id] ? (
                  <Badge label={folderCounts[folder.id]} variant="neutral" />
                ) : null
              }
              actions={
                folder.isDefault ? null : (
                  <MoreMenu
                    label={`管理文件夹 ${folder.name}`}
                    size="sm"
                    variant="ghost"
                    presentation="adaptive"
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

      <SideNavSection title="回收站">
        <SideNavItem
          label="已删除笔记"
          isSelected={isTrashView}
          onClick={onShowTrash}
          endContent={
            trashCount > 0 ? <Badge label={trashCount} variant="neutral" /> : null
          }
        />
      </SideNavSection>

      <SideNavSection title="标签">
        <VStack gap={2}>
          {tags.map((tag) => (
            <SideNavItem
              key={tag.id}
              label={tag.name}
              isSelected={selectedTagId === tag.id}
              onClick={() => onFilter(tag.id)}
              endContent={
                tagCounts[tag.id] ? (
                  <Badge label={tagCounts[tag.id]} variant="neutral" />
                ) : null
              }
              actions={
                <MoreMenu
                  label={`管理标签 ${tag.name}`}
                  size="sm"
                  variant="ghost"
                  presentation="adaptive"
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
              }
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

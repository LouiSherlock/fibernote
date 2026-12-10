"use client";

import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { MoreMenu } from "@astryxdesign/core/MoreMenu";
import {
  SideNav,
  SideNavItem,
  SideNavSection,
} from "@astryxdesign/core/SideNav";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/VStack";
import type { LocalFolder, LocalTag } from "@/lib/local-db";

interface AppSideNavProps {
  folders: LocalFolder[];
  tags: LocalTag[];
  selectedFolderId: string;
  isTrashView: boolean;
  selectedTagId: string | null;
  folderCounts: Record<string, number>;
  trashCount: number;
  tagCounts: Record<string, number>;
  onSelectFolder: (folderId: string) => void;
  onShowTrash: () => void;
  onCreateFolder: () => void;
  onRenameFolder: (folder: LocalFolder) => void;
  onDeleteFolder: (folder: LocalFolder) => void;
  onFilter: (tagId: string | null) => void;
  onCreateTag: () => void;
  onRenameTag: (tag: LocalTag) => void;
  onDeleteTag: (tag: LocalTag) => void;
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
    <SideNav aria-label="笔记导航">
      <SideNavSection title="空间">
        <VStack gap={2}>
          {folders.map((folder) => (
            <SideNavItem
              key={folder.id}
              label={folder.name}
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
          <HStack hAlign="start">
            <Button
              label="新建文件夹"
              variant="ghost"
              size="sm"
              onClick={onCreateFolder}
            />
          </HStack>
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
          <HStack hAlign="start">
            <Button
              label="新建标签"
              variant="ghost"
              size="sm"
              onClick={onCreateTag}
            />
          </HStack>
        </VStack>
      </SideNavSection>
    </SideNav>
  );
}

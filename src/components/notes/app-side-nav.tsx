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
import type { LocalTag } from "@/lib/local-db";

interface AppSideNavProps {
  tags: LocalTag[];
  selectedTagId: string | null;
  noteCount: number;
  tagCounts: Record<string, number>;
  onFilter: (tagId: string | null) => void;
  onCreateTag: () => void;
  onRenameTag: (tag: LocalTag) => void;
  onDeleteTag: (tag: LocalTag) => void;
}

export function AppSideNav({
  tags,
  selectedTagId,
  noteCount,
  tagCounts,
  onFilter,
  onCreateTag,
  onRenameTag,
  onDeleteTag,
}: AppSideNavProps) {
  return (
    <SideNav aria-label="笔记导航">
      <SideNavSection title="空间">
        <SideNavItem
          label="全部笔记"
          isSelected={!selectedTagId}
          onClick={() => onFilter(null)}
          endContent={
            noteCount > 0 ? <Badge label={noteCount} variant="neutral" /> : null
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

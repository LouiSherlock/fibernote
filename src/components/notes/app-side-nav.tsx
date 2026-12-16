"use client";

import type { ReactNode } from "react";
import { useState } from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { ButtonGroup } from "@astryxdesign/core/ButtonGroup";
import { Card } from "@astryxdesign/core/Card";
import { ContextMenu } from "@astryxdesign/core/ContextMenu";
import { Divider } from "@astryxdesign/core/Divider";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import {
  SideNav,
  SideNavItem,
  SideNavSection,
} from "@astryxdesign/core/SideNav";
import { Text } from "@astryxdesign/core/Text";
import { Token } from "@astryxdesign/core/Token";
import { VStack } from "@astryxdesign/core/VStack";
import { useMediaQuery } from "@astryxdesign/core/hooks";
import {
  ChevronDown,
  FileInput,
  Folder as FolderIcon,
  FolderPlus,
  LibraryBig,
  LogOut,
  NotebookPen,
  Pencil,
  Plus,
  Tag as TagIcon,
  Trash2,
} from "lucide-react";
import { UserAvatar } from "@/components/common/user-avatar";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import {
  ALL_NOTES_FOLDER_ID,
  type Folder,
  type Tag,
} from "@/lib/workspace-types";

interface AppSideNavProps {
  folders: Folder[];
  tags: Tag[];
  accountId: string;
  accountName: string;
  accountEmail: string;
  selectedFolderId: string;
  isTrashView: boolean;
  selectedTagId: string | null;
  folderCounts: Record<string, number>;
  tagCounts: Record<string, number>;
  totalNoteCount: number;
  isCollapsed?: boolean;
  onCollapsedChange?: (isCollapsed: boolean) => void;
  onSelectAllNotes: () => void;
  onSelectFolder: (folderId: string) => void;
  onCreateNote: () => void;
  onImport: () => void;
  isImporting?: boolean;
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

interface ManagedTagCapsuleProps {
  label: string;
  isSelected: boolean;
  count: number;
  onClick: () => void;
}

function ManagedTagCapsule({
  label,
  isSelected,
  count,
  onClick,
}: ManagedTagCapsuleProps) {
  return (
    <Token
      label={label}
      icon={<Icon icon={TagIcon} size="sm" />}
      size="md"
      color="default"
      aria-pressed={isSelected}
      onClick={onClick}
      style={{
        paddingInline: "var(--spacing-3)",
        borderRadius: "var(--radius-full)",
        fontSize: "var(--font-size-base)",
        ...(isSelected
          ? {
              backgroundColor: "var(--color-accent)",
              color: "var(--color-on-accent)",
            }
          : null),
      }}
      endContent={
        count > 0 ? (
          <Text
            type="supporting"
            size="base"
            color={isSelected ? "inherit" : "secondary"}
            hasTabularNumbers
          >
            {count}
          </Text>
        ) : undefined
      }
    />
  );
}

export function AppSideNav({
  folders,
  tags,
  accountId,
  accountName,
  accountEmail,
  selectedFolderId,
  isTrashView,
  selectedTagId,
  folderCounts,
  tagCounts,
  totalNoteCount,
  isCollapsed,
  onCollapsedChange,
  onSelectAllNotes,
  onSelectFolder,
  onCreateNote,
  onImport,
  isImporting = false,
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
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const resolvedCollapsed = isCollapsed ?? internalCollapsed;
  const setCollapsed = onCollapsedChange ?? setInternalCollapsed;

  const createNoteControl = resolvedCollapsed ? (
    <VStack paddingBlock={2} width="100%" hAlign="center">
      <DropdownMenu
        button={{
          label: "新建",
          tooltip: "新建",
          variant: "primary",
          size: "sm",
          isIconOnly: true,
          icon: <Icon icon={Plus} />,
        }}
        presentation="adaptive"
        placement="below"
        alignment="start"
        items={[
          {
            label: "新建笔记",
            icon: NotebookPen,
            onClick: onCreateNote,
          },
          {
            label: "新建文件夹",
            icon: FolderPlus,
            onClick: onCreateFolder,
          },
          {
            label: "新建标签",
            icon: TagIcon,
            onClick: onCreateTag,
          },
          { type: "divider" as const },
          {
            label: "导入",
            icon: FileInput,
            isDisabled: isImporting,
            onClick: onImport,
          },
        ]}
      />
    </VStack>
  ) : (
    <VStack className="sidenav-create" paddingBlock={2}>
      <ButtonGroup label="新建" size="lg" orientation="horizontal">
        <Button
          label="新建笔记"
          variant="primary"
          size="lg"
          width="100%"
          onClick={onCreateNote}
        />
        <DropdownMenu
          button={{
            label: "更多新建选项",
            tooltip: "更多",
            variant: "primary",
            size: "lg",
            isIconOnly: true,
            icon: <Icon icon={ChevronDown} />,
          }}
          hasChevron={false}
          presentation="adaptive"
          placement="below"
          alignment="end"
          items={[
            {
              label: "新建文件夹",
              icon: FolderPlus,
              onClick: onCreateFolder,
            },
            {
              label: "新建标签",
              icon: TagIcon,
              onClick: onCreateTag,
            },
            {
              label: "导入",
              icon: FileInput,
              isDisabled: isImporting,
              onClick: onImport,
            },
          ]}
        />
      </ButtonGroup>
    </VStack>
  );

  const sideNavFooter = isDrawerNav ? (
    <VStack className="note-drawer-account" gap={3}>
      <SideNavSection title="">
        <Card variant="muted" padding={3}>
          <VStack gap={3}>
            <HStack width="100%" gap={2} vAlign="center" hAlign="between">
              <HStack gap={2} vAlign="center" className="min-w-0">
                <UserAvatar userId={accountId} name={accountName} size="md" />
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
  ) : undefined;

  function tagContextItems(tag: Tag) {
    return [
      {
        label: "重命名",
        icon: Pencil,
        onClick: () => onRenameTag(tag),
      },
      { type: "divider" as const },
      {
        label: "删除标签",
        icon: Trash2,
        variant: "destructive" as const,
        onClick: () => onDeleteTag(tag),
      },
    ];
  }

  return (
    <>
      <ContextMenu
        label="文件夹导航操作"
        items={[{ label: "新建文件夹", onClick: onCreateFolder }]}
      >
      <SideNav
        aria-label="笔记导航"
        topContent={createNoteControl}
        footer={sideNavFooter}
        collapsible={
          isDrawerNav
            ? false
            : {
                isCollapsed: resolvedCollapsed,
                onCollapsedChange: setCollapsed,
                hasButton: true,
                buttonLabel: "折叠或展开侧边栏",
              }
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
          <ManagedSideNavItem
            label="全部笔记"
            icon={<Icon icon={LibraryBig} size="sm" />}
            isSelected={
              !isTrashView &&
              !selectedTagId &&
              selectedFolderId === ALL_NOTES_FOLDER_ID
            }
            count={totalNoteCount}
            onClick={onSelectAllNotes}
            actions={null}
          />
          {folders.map((folder) => (
            <ManagedSideNavItem
              key={folder.id}
              label={folder.name}
              icon={<Icon icon={FolderIcon} size="sm" />}
              isSelected={
                !isTrashView &&
                !selectedTagId &&
                selectedFolderId === folder.id
              }
              count={folderCounts[folder.id] ?? 0}
              onClick={() => onSelectFolder(folder.id)}
              actions={
                folder.isDefault
                  ? null
                  : (onOpenChange) => (
                      <DropdownMenu
                        button={{
                          label: `管理文件夹 ${folder.name}`,
                          tooltip: "更多",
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
                            icon: Pencil,
                            onClick: () => onRenameFolder(folder),
                          },
                          { type: "divider" },
                          {
                            label: "删除文件夹",
                            icon: Trash2,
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
          {resolvedCollapsed && !isDrawerNav ? (
            tags.map((tag) => (
              <ContextMenu
                key={tag.id}
                label={`标签 ${tag.name} 操作`}
                presentation="adaptive"
                items={tagContextItems(tag)}
              >
                <ManagedSideNavItem
                  label={tag.name}
                  icon={<Icon icon={TagIcon} size="sm" />}
                  isSelected={selectedTagId === tag.id}
                  count={tagCounts[tag.id] ?? 0}
                  onClick={() => onFilter(tag.id)}
                  actions={null}
                />
              </ContextMenu>
            ))
          ) : tags.length > 0 ? (
            <HStack gap={2} wrap="wrap" width="100%">
              {tags.map((tag) => (
                <ContextMenu
                  key={tag.id}
                  label={`标签 ${tag.name} 操作`}
                  presentation="adaptive"
                  items={tagContextItems(tag)}
                >
                  <ManagedTagCapsule
                    label={tag.name}
                    isSelected={selectedTagId === tag.id}
                    count={tagCounts[tag.id] ?? 0}
                    onClick={() => onFilter(tag.id)}
                  />
                </ContextMenu>
              ))}
            </HStack>
          ) : (
            <Text type="supporting" size="sm">
              还没有标签。创建标签后，可以给笔记分类。
            </Text>
          )}
        </VStack>
      </SideNavSection>
      </SideNav>
      </ContextMenu>
    </>
  );
}

"use client";

import { useEffect, useState } from "react";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import {
  Download,
  FileDown,
  FileType,
  Folder as FolderIcon,
  FolderInput,
  ListChecks,
  Pencil,
  Pin,
  PinOff,
  Plus,
  RotateCcw,
  Share2,
  Tag as TagIcon,
  Tags,
  Trash2,
} from "lucide-react";
import type { Folder, NoteListItem as Note, Tag } from "@/lib/workspace-types";

export interface NoteMenuProps {
  note: Note;
  isTrashView: boolean;
  folders: Folder[];
  tags: Tag[];
  onClose: () => void;
  onRename: (note: Note) => void;
  onShare: (note: Note) => void;
  onToggleTag: (note: Note, tag: Tag) => void;
  onCreateTag: () => void;
  onExport: (note: Note) => void;
  onExportWord: (note: Note) => void;
  onExportPdf: (note: Note) => void;
  onDelete: (note: Note) => void;
  onTogglePin: (note: Note) => void;
  onMoveNote: (note: Note, folderId: string) => void;
  onRestore: (note: Note) => void;
  onPermanentlyDelete: (note: Note) => void;
  onStartBatchOperation: (note: Note) => void;
}

export default function NoteMenu({
  note,
  isTrashView,
  folders,
  tags,
  onClose,
  onRename,
  onShare,
  onToggleTag,
  onCreateTag,
  onExport,
  onExportWord,
  onExportPdf,
  onDelete,
  onTogglePin,
  onMoveNote,
  onRestore,
  onPermanentlyDelete,
  onStartBatchOperation,
}: NoteMenuProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const title = note.title.trim() || "无标题";
  const tagMenuItems =
    tags.length > 0
      ? [
          ...tags.map((tag) => ({
            id: tag.id,
            label: tag.name,
            icon: note.tagIds.includes(tag.id) ? (
              <Icon icon="check" color="accent" size="sm" />
            ) : (
              <Icon icon={TagIcon} color="secondary" size="sm" />
            ),
            onClick: () => onToggleTag(note, tag),
          })),
          { type: "divider" as const },
          {
            label: "新建标签",
            icon: Plus,
            onClick: onCreateTag,
          },
        ]
      : [
          {
            label: "还没有标签",
            icon: TagIcon,
            isDisabled: true,
          },
          {
            label: "新建标签",
            icon: Plus,
            onClick: onCreateTag,
          },
        ];

  // Mount closed, then open on the next frame so DropdownMenu can attach its
  // anchor and run its normal open/focus path.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsMenuOpen(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <DropdownMenu
      isMenuOpen={isMenuOpen}
      onOpenChange={(open) => {
        setIsMenuOpen(open);
        if (!open) onClose();
      }}
      renderTrigger={(triggerProps) => (
        <IconButton
          {...triggerProps}
          id={`note-menu-trigger-${note.id}`}
          label={`更多笔记操作：${title}`}
          tooltip={isMenuOpen ? undefined : "更多"}
          size="sm"
          variant="ghost"
          icon={<Icon icon="moreHorizontal" />}
        />
      )}
      menuMaxHeight={800}
      presentation="adaptive"
      items={
        isTrashView
          ? [
              {
                label: "恢复笔记",
                icon: RotateCcw,
                onClick: () => onRestore(note),
              },
              {
                label: "永久删除",
                icon: Trash2,
                variant: "destructive" as const,
                onClick: () => onPermanentlyDelete(note),
              },
              { type: "divider" as const },
              {
                label: "导出",
                icon: Download,
                items: [
                  {
                    label: "Markdown",
                    icon: Download,
                    onClick: () => onExport(note),
                  },
                  {
                    label: "Word",
                    icon: FileType,
                    onClick: () => onExportWord(note),
                  },
                  {
                    label: "PDF",
                    icon: FileDown,
                    onClick: () => onExportPdf(note),
                  },
                ],
              },
            ]
          : [
              {
                label: note.isPinned ? "取消置顶" : "置顶",
                icon: note.isPinned ? PinOff : Pin,
                onClick: () => onTogglePin(note),
              },
              {
                label: "重命名",
                icon: Pencil,
                onClick: () => onRename(note),
              },
              {
                label: "移动到文件夹",
                icon: FolderInput,
                items:
                  folders.filter((folder) => folder.id !== note.folderId)
                    .length > 0
                    ? folders
                        .filter((folder) => folder.id !== note.folderId)
                        .map((folder) => ({
                          label: folder.name,
                          icon: FolderIcon,
                          onClick: () => onMoveNote(note, folder.id),
                        }))
                    : [
                        {
                          label: "没有其他文件夹",
                          icon: FolderIcon,
                          isDisabled: true,
                        },
                      ],
              },
              {
                label: "标记标签",
                icon: Tags,
                items: tagMenuItems,
              },
              { type: "divider" as const },
              {
                label: "导出",
                icon: Download,
                items: [
                  {
                    label: "Markdown",
                    icon: Download,
                    onClick: () => onExport(note),
                  },
                  {
                    label: "Word",
                    icon: FileType,
                    onClick: () => onExportWord(note),
                  },
                  {
                    label: "PDF",
                    icon: FileDown,
                    onClick: () => onExportPdf(note),
                  },
                ],
              },
              { type: "divider" as const },
              {
                label: "分享",
                icon: Share2,
                onClick: () => onShare(note),
              },
              {
                label: "移入回收站",
                icon: Trash2,
                variant: "destructive" as const,
                onClick: () => onDelete(note),
              },
              { type: "divider" as const },
              {
                label: "批量操作",
                icon: ListChecks,
                onClick: () => onStartBatchOperation(note),
              },
            ]
      }
    />
  );
}

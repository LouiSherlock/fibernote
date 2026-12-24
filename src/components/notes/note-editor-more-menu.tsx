"use client";

import { useEffect, useState } from "react";
import { DropdownMenu } from "@astryxdesign/core/DropdownMenu";
import { Icon } from "@astryxdesign/core/Icon";
import { IconButton } from "@astryxdesign/core/IconButton";
import {
  Copy,
  Download,
  FileDown,
  FileType,
  Pin,
  PinOff,
  Plus,
  Share2,
  Tag as TagIcon,
  Tags,
  Trash2,
} from "lucide-react";
import type { Tag } from "@/lib/workspace-types";

export interface NoteEditorMoreMenuProps {
  isLocked: boolean;
  isPinned: boolean;
  tagIds: string[];
  tags: Tag[];
  onClose: () => void;
  onCopyMarkdown: () => void;
  onExportMarkdown: () => void;
  onExportWord: () => void;
  onExportPdf: () => void;
  onTogglePin: () => void;
  onToggleTag: (tag: Tag) => void;
  onCreateTag: () => void;
  onShare: () => void;
  onDelete: () => void;
}

export function NoteEditorMoreMenu({
  isLocked,
  isPinned,
  tagIds,
  tags,
  onClose,
  onCopyMarkdown,
  onExportMarkdown,
  onExportWord,
  onExportPdf,
  onTogglePin,
  onToggleTag,
  onCreateTag,
  onShare,
  onDelete,
}: NoteEditorMoreMenuProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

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
          id="note-editor-more-trigger"
          label="更多笔记操作"
          tooltip={isMenuOpen ? undefined : "更多"}
          size="sm"
          variant="ghost"
          isDisabled={isLocked}
          icon={<Icon icon="moreHorizontal" />}
        />
      )}
      menuMaxHeight={800}
      items={[
        {
          label: "复制 Markdown",
          icon: Copy,
          onClick: onCopyMarkdown,
        },
        {
          label: "导出",
          icon: Download,
          items: [
            {
              label: "Markdown",
              icon: Download,
              onClick: onExportMarkdown,
            },
            {
              label: "Word",
              icon: FileType,
              onClick: onExportWord,
            },
            {
              label: "PDF",
              icon: FileDown,
              onClick: onExportPdf,
            },
          ],
        },
        {
          label: isPinned ? "取消置顶" : "置顶",
          icon: isPinned ? PinOff : Pin,
          onClick: onTogglePin,
        },
        {
          label: "标记标签",
          icon: Tags,
          items:
            tags.length > 0
              ? [
                  ...tags.map((tag) => ({
                    id: tag.id,
                    label: tag.name,
                    icon: tagIds.includes(tag.id) ? (
                      <Icon icon="check" color="accent" size="sm" />
                    ) : (
                      <Icon icon={TagIcon} color="secondary" size="sm" />
                    ),
                    onClick: () => onToggleTag(tag),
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
                ],
        },
        {
          label: "分享",
          icon: Share2,
          onClick: onShare,
        },
        { type: "divider" as const },
        {
          label: "删除笔记",
          icon: Trash2,
          variant: "destructive" as const,
          onClick: onDelete,
        },
      ]}
    />
  );
}

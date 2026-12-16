"use client";

import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useState,
} from "react";
import { Badge } from "@astryxdesign/core/Badge";
import { Button } from "@astryxdesign/core/Button";
import { HStack } from "@astryxdesign/core/HStack";
import { Icon } from "@astryxdesign/core/Icon";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Text } from "@astryxdesign/core/Text";
import { TextInput } from "@astryxdesign/core/TextInput";
import {
  TreeList,
  type TreeListItemData,
} from "@astryxdesign/core/TreeList";
import { VStack } from "@astryxdesign/core/VStack";
import {
  Folder as FolderIcon,
  Square,
  SquareCheck,
  Users,
  X,
} from "lucide-react";
import { AdaptiveDialog } from "@/components/common/adaptive-dialog";
import { useFolders } from "@/hooks/use-notes";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/api-client";
import { MAX_OTHER_NOTES, type AiAttachedNote } from "@/lib/ai/types";
import type { NoteListItem } from "@/lib/workspace-types";

interface AiNotePickerDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  currentNoteId: string | null;
  initialSelectedIds: string[];
  onConfirm: (notes: AiAttachedNote[]) => void;
}

export function AiNotePickerDialog({
  isOpen,
  onOpenChange,
  currentNoteId,
  initialSelectedIds,
  onConfirm,
}: AiNotePickerDialogProps) {
  const toast = useToast();
  const folders = useFolders();
  const [notes, setNotes] = useState<NoteListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(initialSelectedIds),
  );
  const deferredSearch = useDeferredValue(search.trim().toLowerCase());

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    apiRequest<NoteListItem[]>("/api/notes", { signal: controller.signal })
      .then((list) => {
        if (cancelled) return;
        const available = list.filter((note) => note.id !== currentNoteId);
        setNotes(available);
        setSelectedIds((previous) => {
          const availableIds = new Set(available.map((note) => note.id));
          return new Set(
            Array.from(previous).filter((id) => availableIds.has(id)),
          );
        });
      })
      .catch((error) => {
        if (cancelled) return;
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setLoadError("笔记列表加载失败，请重试。");
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [currentNoteId]);

  const filteredNotes = deferredSearch
    ? notes.filter((note) =>
        (note.title.trim() || "无标题笔记")
          .toLowerCase()
          .includes(deferredSearch),
      )
    : notes;

  const groupedNotes = useMemo(() => {
    const byFolder = new Map<string, NoteListItem[]>();
    const sharedNotes: NoteListItem[] = [];
    const folderIds = new Set(folders.map((folder) => folder.id));
    for (const note of filteredNotes) {
      if (folderIds.has(note.folderId)) {
        const bucket = byFolder.get(note.folderId);
        if (bucket) {
          bucket.push(note);
        } else {
          byFolder.set(note.folderId, [note]);
        }
      } else {
        sharedNotes.push(note);
      }
    }
    const groups = folders
      .map((folder) => ({
        id: folder.id,
        name: folder.name,
        isShared: false,
        notes: byFolder.get(folder.id) ?? [],
      }))
      .filter((group) => group.notes.length > 0);
    if (sharedNotes.length > 0) {
      groups.push({
        id: "__shared__",
        name: "共享笔记",
        isShared: true,
        notes: sharedNotes,
      });
    }
    return groups;
  }, [filteredNotes, folders]);

  const toggleNote = useCallback(
    (id: string) => {
      const isSelected = selectedIds.has(id);
      if (!isSelected && selectedIds.size >= MAX_OTHER_NOTES) {
        toast({
          body: `最多附加 ${MAX_OTHER_NOTES} 篇其它笔记。`,
          type: "error",
        });
        return;
      }
      setSelectedIds((previous) => {
        const next = new Set(previous);
        if (next.has(id)) {
          next.delete(id);
        } else {
          next.add(id);
        }
        return next;
      });
    },
    [selectedIds, toast],
  );

  const treeItems = useMemo<TreeListItemData[]>(
    () =>
      groupedNotes.map((group) => ({
        id: `folder:${group.id}`,
        label: group.name,
        isExpanded: group.notes.some((note) => selectedIds.has(note.id)),
        startContent: (
          <Icon
            icon={group.isShared ? Users : FolderIcon}
            size="sm"
            color="secondary"
          />
        ),
        endContent: <Badge label={group.notes.length} />,
        children: group.notes.map((note) => {
          const title = note.title.trim() || "无标题笔记";
          const isSelected = selectedIds.has(note.id);
          return {
            id: `note:${note.id}`,
            label: title,
            isSelected,
            startContent: (
              <Icon
                icon={isSelected ? SquareCheck : Square}
                size="sm"
                color={isSelected ? "accent" : "secondary"}
              />
            ),
            endContent:
              note.accessRole !== "owner" ? (
                <Text type="supporting" size="sm" color="secondary">
                  共享
                </Text>
              ) : undefined,
            onClick: () => toggleNote(note.id),
          };
        }),
      })),
    [groupedNotes, selectedIds, toggleNote],
  );

  function confirmSelection() {
    const byId = new Map(notes.map((note) => [note.id, note]));
    const selected: AiAttachedNote[] = Array.from(selectedIds).flatMap((id) => {
      const note = byId.get(id);
      return note
        ? [{ id, title: note.title.trim() || "无标题笔记" }]
        : [];
    });
    onConfirm(selected);
    onOpenChange(false);
  }

  return (
    <AdaptiveDialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title="附加其它笔记"
      purpose="form"
      width={560}
      maxHeight="75dvh"
      padding={5}
      touchPresentation="bottom-sheet"
      bottomSheetHeight="tall"
      footer={
        <HStack width="100%" gap={2} hAlign="between" vAlign="center" wrap="wrap">
          <Button
            label="清除选择"
            variant="ghost"
            icon={<Icon icon={X} size="sm" />}
            isDisabled={selectedIds.size === 0}
            onClick={() => setSelectedIds(new Set())}
          />
          <HStack gap={2} vAlign="center">
            <Button
              label="取消"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            />
            <Button
              label={
                selectedIds.size > 0 ? `确定（${selectedIds.size}）` : "确定"
              }
              variant="primary"
              isDisabled={isLoading}
              onClick={confirmSelection}
            />
          </HStack>
        </HStack>
      }
    >
      <VStack className="ai-note-picker-body" gap={3}>
        <Text type="supporting" size="sm" color="secondary">
          选择要作为 AI 参考资料的多篇笔记，最多 {MAX_OTHER_NOTES} 篇。已选{" "}
          {selectedIds.size} 篇。
        </Text>
        <TextInput
          label="搜索笔记"
          isLabelHidden
          type="search"
          value={search}
          onChange={setSearch}
          placeholder="按标题搜索"
          startIcon="search"
          hasClear
        />
        <VStack className="ai-note-picker-list" gap={2}>
          {loadError ? (
            <Text type="supporting" size="sm" color="secondary">
              {loadError}
            </Text>
          ) : isLoading ? (
            <HStack gap={2} vAlign="center" padding={2}>
              <Spinner size="sm" aria-label="正在加载笔记" />
              <Text type="supporting" size="sm">
                正在加载笔记…
              </Text>
            </HStack>
          ) : groupedNotes.length === 0 ? (
            <Text type="supporting" size="sm" color="secondary">
              {notes.length === 0 ? "没有可附加的其它笔记。" : "没有匹配的笔记。"}
            </Text>
          ) : (
            <TreeList
              aria-label="按文件夹分组的笔记"
              items={treeItems}
              density="compact"
              variant="lineGuides"
            />
          )}
        </VStack>
      </VStack>
    </AdaptiveDialog>
  );
}

import { describe, expect, it } from "vitest";
import {
  allNotesPath,
  folderPath,
  parseWorkspaceRoute,
  tagPath,
} from "@/components/notes/workspace-routing";

describe("workspace routing", () => {
  it("parses folder, tag, all-notes, and trash routes", () => {
    expect(parseWorkspaceRoute("/file/folder-1/note/note-1")).toEqual({
      isAllNotes: false,
      folderId: "folder-1",
      tagId: null,
      noteId: "note-1",
      isTrash: false,
    });
    expect(parseWorkspaceRoute("/tag/tag-1/note/note-2")).toEqual({
      isAllNotes: false,
      folderId: null,
      tagId: "tag-1",
      noteId: "note-2",
      isTrash: false,
    });
    expect(parseWorkspaceRoute("/notes/note/note-3")).toEqual({
      isAllNotes: true,
      folderId: null,
      tagId: null,
      noteId: "note-3",
      isTrash: false,
    });
    expect(parseWorkspaceRoute("/trash")).toEqual({
      isAllNotes: false,
      folderId: null,
      tagId: null,
      noteId: null,
      isTrash: true,
    });
  });

  it("builds list and note URLs consistently", () => {
    expect(folderPath("folder-1")).toBe("/file/folder-1");
    expect(folderPath("folder-1", "note-1")).toBe(
      "/file/folder-1/note/note-1",
    );
    expect(allNotesPath("note-1")).toBe("/notes/note/note-1");
    expect(tagPath("tag-1")).toBe("/tag/tag-1");
    expect(tagPath("tag-1", "note-1")).toBe("/tag/tag-1/note/note-1");
  });
});

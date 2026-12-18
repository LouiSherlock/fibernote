import { describe, expect, it } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import {
  buildDeleteTagNotesStatement,
  buildRestoreTrashStatement,
  buildTagIdRemovalExpression,
  buildTrashNoteRestoreUpdates,
} from "@/lib/workspace-batch-utils";

const dialect = new PgDialect();

describe("workspace batch utilities", () => {
  it("keeps valid folders and owned tags when preparing trash restores", () => {
    const updates = buildTrashNoteRestoreUpdates(
      [
        {
          id: "note-1",
          title: "第一篇",
          folderId: "folder-active",
          tagIds: ["tag-active", "tag-deleted", "tag-active"],
        },
        {
          id: "note-2",
          title: "第二篇",
          folderId: "folder-deleted",
          tagIds: ["tag-active"],
        },
      ],
      new Set(["folder-active"]),
      new Set(["tag-active"]),
      "folder-default",
    );

    expect(updates).toEqual([
      {
        id: "note-1",
        folderId: "folder-active",
        tagIds: ["tag-active"],
      },
      {
        id: "note-2",
        folderId: "folder-default",
        tagIds: ["tag-active"],
      },
    ]);
  });

  it("builds a parameterized JSONB expression that preserves remaining tag order", () => {
    const query = dialect.sqlToQuery(buildTagIdRemovalExpression("tag-1"));

    expect(query.sql).toContain("jsonb_array_elements_text");
    expect(query.sql).toContain("WITH ORDINALITY");
    expect(query.sql).toContain("jsonb_agg");
    expect(query.params).toEqual(["tag-1"]);
  });

  it("limits bulk tag removal to notes owned by the tag owner", () => {
    const query = dialect.sqlToQuery(
      buildDeleteTagNotesStatement("user-1", "tag-1"),
    );

    expect(query.sql).toContain("UPDATE");
    expect(query.sql).toContain("user_id =");
    expect(query.sql).toContain("@>");
    expect(query.params).toEqual(["tag-1", "user-1", '["tag-1"]']);
  });

  it("restores selected note fields from one JSONB recordset without note bodies", () => {
    const updatedAt = new Date("2026-12-18T12:00:00.000Z");
    const updates = [
      {
        id: "note-1",
        folderId: "folder-1",
        tagIds: ["tag-1"],
      },
    ];
    const query = dialect.sqlToQuery(
      buildRestoreTrashStatement("user-1", updates, updatedAt),
    );

    expect(query.sql).toContain("UPDATE");
    expect(query.sql).toContain("jsonb_to_recordset");
    expect(query.sql).toContain("deleted_at = NULL");
    expect(query.sql).toContain("note.user_id =");
    expect(query.sql).not.toContain("content");
    expect(query.params).toEqual([
      updatedAt,
      JSON.stringify([
        {
          id: "note-1",
          folder_id: "folder-1",
          tag_ids: ["tag-1"],
        },
      ]),
      "user-1",
    ]);
  });
});

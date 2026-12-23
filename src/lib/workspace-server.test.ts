import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  updateSet: vi.fn(),
  updateWhere: vi.fn(),
  returning: vi.fn(),
}));

vi.mock("@/lib/db", () => {
  const chain = {
    set(values: Record<string, unknown>) {
      mocks.updateSet(values);
      return chain;
    },
    where(condition: unknown) {
      mocks.updateWhere(condition);
      return chain;
    },
    async returning() {
      return mocks.returning();
    },
  };
  return {
    db: {
      update: () => chain,
    },
  };
});

import { notes } from "@/db/schema";
import { updateNote } from "@/lib/workspace-server";

const now = new Date("2026-03-01T08:00:00.000Z");
const baseNote: typeof notes.$inferSelect = {
  id: "11111111-1111-4111-8111-111111111111",
  userId: "user-1",
  folderId: "22222222-2222-4222-8222-222222222222",
  title: "原标题",
  content: "原正文",
  tagIds: ["tag-1"],
  isPinned: false,
  deletedAt: null,
  shareMode: "off",
  shareToken: null,
  sharePasswordHash: null,
  sharePasswordText: null,
  shareUpdatedAt: null,
  shareExpiresAt: null,
  updatedAt: now,
};

describe("updateNote atomic partial update", () => {
  beforeEach(() => {
    mocks.updateSet.mockReset();
    mocks.updateWhere.mockReset();
    mocks.returning.mockReset();
  });

  it("only writes isPinned (and not content/title/tags/updatedAt) on a pin-only patch", async () => {
    const savedRow = { ...baseNote, isPinned: true };
    mocks.returning.mockResolvedValue([savedRow]);

    const result = await updateNote({ note: baseNote }, { isPinned: true });

    expect(mocks.updateSet).toHaveBeenCalledTimes(1);
    expect(mocks.updateSet.mock.calls[0][0]).toEqual({ isPinned: true });
    expect(result.isPinned).toBe(true);
    expect(result.content).toBe("原正文");
  });

  it("only writes content and updatedAt on a content-only patch", async () => {
    const savedRow = {
      ...baseNote,
      content: "新正文",
      updatedAt: new Date("2026-03-01T09:00:00.000Z"),
    };
    mocks.returning.mockResolvedValue([savedRow]);

    await updateNote({ note: baseNote }, { content: "新正文" });

    const setArg = mocks.updateSet.mock.calls[0][0] as Record<string, unknown>;
    expect(Object.keys(setArg).sort()).toEqual(["content", "updatedAt"]);
    expect(setArg.content).toBe("新正文");
  });

  it("throws 404 when the row was concurrently deleted or trashed (0 rows returned)", async () => {
    mocks.returning.mockResolvedValue([]);
    await expect(
      updateNote({ note: baseNote }, { content: "late write" }),
    ).rejects.toMatchObject({ code: "note_not_found", status: 404 });
  });
});

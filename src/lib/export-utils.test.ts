import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createMermaidExportTracker,
  MERMAID_EXPORT_TIMEOUT_MS,
} from "@/lib/export-utils";

afterEach(() => {
  vi.useRealTimers();
});

describe("createMermaidExportTracker", () => {
  it("resolves immediately when no diagrams are registered", async () => {
    const tracker = createMermaidExportTracker();
    await expect(tracker.waitForAll(50)).resolves.toBeUndefined();
  });

  it("waits until every registered diagram settles", async () => {
    vi.useFakeTimers();
    const tracker = createMermaidExportTracker();
    tracker.register("a");
    tracker.register("b");

    let done = false;
    const waiting = tracker.waitForAll().then(() => {
      done = true;
    });

    tracker.settle("a");
    await vi.advanceTimersByTimeAsync(100);
    expect(done).toBe(false);
    expect(tracker.isSettled("a")).toBe(true);
    expect(tracker.isSettled("b")).toBe(false);

    tracker.settle("b");
    await vi.advanceTimersByTimeAsync(0);
    await waiting;
    expect(done).toBe(true);
  });

  it("resolves on timeout when a diagram never settles so export cannot hang", async () => {
    vi.useFakeTimers();
    const tracker = createMermaidExportTracker();
    tracker.register("stuck");

    let done = false;
    const waiting = tracker.waitForAll(MERMAID_EXPORT_TIMEOUT_MS).then(() => {
      done = true;
    });

    await vi.advanceTimersByTimeAsync(MERMAID_EXPORT_TIMEOUT_MS - 1);
    expect(done).toBe(false);

    await vi.advanceTimersByTimeAsync(1);
    await waiting;
    expect(done).toBe(true);
  });

  it("unregisters diagrams that unmount without blocking the export", async () => {
    vi.useFakeTimers();
    const tracker = createMermaidExportTracker();
    tracker.register("kept");
    tracker.register("removed");

    const waiting = tracker.waitForAll();
    tracker.unregister("removed");
    await vi.advanceTimersByTimeAsync(10);
    tracker.settle("kept");
    await expect(waiting).resolves.toBeUndefined();
  });
});

export const MERMAID_EXPORT_TIMEOUT_MS = 8000;

export interface MermaidExportTracker {
  register: (id: string) => void;
  settle: (id: string) => void;
  unregister: (id: string) => void;
  isSettled: (id: string) => boolean;
  waitForAll: (timeoutMs?: number) => Promise<void>;
}

/**
 * Tracks Mermaid renders in the hidden PDF export tree so PDF capture can wait
 * for every diagram to settle while still bounding the wait with a timeout.
 */
export function createMermaidExportTracker(): MermaidExportTracker {
  const pending = new Set<string>();
  const settled = new Set<string>();
  const waiters = new Set<() => void>();

  function isAllSettled() {
    for (const id of pending) {
      if (!settled.has(id)) return false;
    }
    return true;
  }

  function notifyIfDone() {
    if (!isAllSettled()) return;
    const callbacks = [...waiters];
    waiters.clear();
    for (const wake of callbacks) wake();
  }

  return {
    register(id) {
      if (settled.has(id)) return;
      pending.add(id);
    },
    settle(id) {
      if (!pending.has(id)) return;
      settled.add(id);
      notifyIfDone();
    },
    unregister(id) {
      pending.delete(id);
      settled.delete(id);
      notifyIfDone();
    },
    isSettled(id) {
      return settled.has(id);
    },
    waitForAll(timeoutMs = MERMAID_EXPORT_TIMEOUT_MS) {
      if (isAllSettled()) return Promise.resolve();

      return new Promise<void>((resolve) => {
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          waiters.delete(finish);
          resolve();
        };
        const timer = setTimeout(finish, Math.max(0, timeoutMs));
        waiters.add(finish);
      });
    },
  };
}

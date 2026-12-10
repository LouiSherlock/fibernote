type SaveFlush = () => Promise<void>;

const flushes = new Set<SaveFlush>();

export function registerSaveFlush(flush: SaveFlush) {
  flushes.add(flush);
  return () => {
    flushes.delete(flush);
  };
}

export async function flushPendingSaves() {
  await Promise.allSettled(Array.from(flushes, (flush) => flush()));
}

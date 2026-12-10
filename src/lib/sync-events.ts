import { Subject } from "rxjs";

export type SyncEvent =
  | { type: "conflict-copy"; title: string }
  | { type: "recovered"; title: string }
  | {
      type: "operation-rejected";
      entity: "note" | "tag" | "folder";
      reason?: string;
    };

export const syncEvents$ = new Subject<SyncEvent>();

/**
 * Session-scoped in-memory stash for unsaved note drafts.
 * Survives editor unmounts (search filtering, route back/forward, accidental
 * navigation) without persisting private content to localStorage across accounts.
 * Cleared explicitly when a note is saved or the user chooses "discard changes".
 */

export interface StashedDraft {
  title: string;
  content: string;
  tagIds: string[];
}

export const DISCARD_DRAFT_EVENT = "fibernote:discard-draft";

const stashedDrafts = new Map<string, StashedDraft>();

export function stashDraft(noteId: string, draft: StashedDraft) {
  stashedDrafts.set(noteId, { ...draft, tagIds: [...draft.tagIds] });
}

export function readStashedDraft(noteId: string): StashedDraft | null {
  const draft = stashedDrafts.get(noteId);
  return draft ? { ...draft, tagIds: [...draft.tagIds] } : null;
}

export function clearStashedDraft(noteId: string) {
  stashedDrafts.delete(noteId);
}

export function clearAllStashedDrafts() {
  stashedDrafts.clear();
}

/** Clears both the stash and any currently mounted editor draft for the note. */
export function discardStashedDraft(noteId: string) {
  stashedDrafts.delete(noteId);
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(DISCARD_DRAFT_EVENT, { detail: { noteId } }),
    );
  }
}

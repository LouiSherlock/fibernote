import * as Y from "yjs";

export const NOTE_TEXT_KEY = "content";

/** Decode the base64 payload used by the snapshot API. */
export function decodeDocumentState(value: string) {
  return new Uint8Array(Buffer.from(value, "base64"));
}

export function encodeDocumentState(state: Uint8Array) {
  return Buffer.from(state).toString("base64");
}

/**
 * Build a Yjs document from a stored snapshot. When no snapshot exists yet we
 * fall back to the Markdown mirror so a note is never empty during migration.
 */
export function createDocument(
  state: Uint8Array | null | undefined,
  fallbackContent = "",
) {
  const doc = new Y.Doc();
  if (state && state.byteLength > 0) {
    Y.applyUpdate(doc, state);
  } else if (fallbackContent.length > 0) {
    doc.getText(NOTE_TEXT_KEY).insert(0, fallbackContent);
  }
  return doc;
}

export function applyDocumentUpdate(
  state: Uint8Array | null | undefined,
  update: Uint8Array,
) {
  const doc = createDocument(state);
  Y.applyUpdate(doc, update);
  return {
    doc,
    state: Y.encodeStateAsUpdate(doc),
    text: doc.getText(NOTE_TEXT_KEY).toString(),
  };
}

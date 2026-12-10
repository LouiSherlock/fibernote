import { describe, expect, it } from "vitest";
import * as Y from "yjs";
import {
  applyDocumentUpdate,
  createDocument,
  NOTE_TEXT_KEY,
} from "@/lib/yjs-document";

function updateWith(text: string) {
  const doc = new Y.Doc();
  doc.getText(NOTE_TEXT_KEY).insert(0, text);
  const update = Y.encodeStateAsUpdate(doc);
  doc.destroy();
  return update;
}

describe("Yjs document snapshots", () => {
  it("bootstraps an empty document without merging the markdown mirror", () => {
    const result = applyDocumentUpdate(null, updateWith("hello Yjs"));
    expect(result.text).toBe("hello Yjs");
  });

  it("uses the stored snapshot instead of the markdown mirror", () => {
    const serverDoc = createDocument(null, "server text");
    const state = Y.encodeStateAsUpdate(serverDoc);
    serverDoc.destroy();

    const doc = createDocument(state, "fallback text");
    expect(doc.getText(NOTE_TEXT_KEY).toString()).toBe("server text");
    doc.destroy();
  });

  it("merges concurrent client updates", () => {
    const base = createDocument(null, "A");
    const baseState = Y.encodeStateAsUpdate(base);
    base.destroy();

    const first = new Y.Doc();
    Y.applyUpdate(first, baseState);
    first.getText(NOTE_TEXT_KEY).insert(1, "1");
    const firstUpdate = Y.encodeStateAsUpdate(first);
    first.destroy();

    const second = new Y.Doc();
    Y.applyUpdate(second, baseState);
    second.getText(NOTE_TEXT_KEY).insert(0, "2");
    const secondUpdate = Y.encodeStateAsUpdate(second);
    second.destroy();

    const merged = applyDocumentUpdate(baseState, firstUpdate);
    const final = applyDocumentUpdate(merged.state, secondUpdate);

    expect(final.text).toHaveLength(3);
    expect([...final.text].sort()).toEqual(["1", "2", "A"]);
  });
});

// How other parts of the app put text into the code editor (T-074): the editor registers itself,
// a tool calls insertAtCursor. One editor at a time; the latest to register wins.

export type InsertResult =
  /** Inserted into the open file, which is now focused with the text selected. */
  | 'inserted'
  /** The open file is a read-only library file (T-071). */
  | 'read-only'
  /** No editor on the page. */
  | 'no-editor';

type Inserter = (text: string) => InsertResult;

let current: Inserter | null = null;

/** Called by the editor when it is created; the returned function unregisters it. */
export function registerInserter(insert: Inserter): () => void {
  current = insert;
  return () => {
    if (current === insert) current = null;
  };
}

/**
 * Insert lines of text at the editor's cursor: at the start of the cursor's line when the cursor
 * is at the start of a line, else after the cursor's line, so lines are never split.
 */
export function insertAtCursor(text: string): InsertResult {
  return current ? current(text) : 'no-editor';
}

// @vitest-environment jsdom
// Inserting lines at the editor's cursor (T-074): the sprite editor's "Insert at cursor".
import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { afterEach, describe, expect, it } from 'vitest';
import { insertLines } from './CodeEditor';
import { insertAtCursor, registerInserter } from './insert';

let view: EditorView | null = null;
afterEach(() => view?.destroy());

function editor(doc: string, cursor: number, readOnly = false) {
  view = new EditorView({
    parent: document.body,
    state: EditorState.create({
      doc,
      selection: { anchor: cursor },
      extensions: EditorState.readOnly.of(readOnly),
    }),
  });
  return view;
}

describe('insertLines', () => {
  it('at the start of a line: before that line', () => {
    const v = editor('a\nb\n', 2);
    expect(insertLines(v, 'X\nY\n')).toBe('inserted');
    expect(v.state.doc.toString()).toBe('a\nX\nY\nb\n');
    expect(v.state.sliceDoc(v.state.selection.main.from, v.state.selection.main.to)).toBe('X\nY\n');
  });

  it('inside a line: after that line, which is not split', () => {
    const v = editor('lda #1\nrts', 3);
    insertLines(v, 'X');
    expect(v.state.doc.toString()).toBe('lda #1\nX\nrts');
  });

  it('inside the last line: on a new line at the end', () => {
    const v = editor('lda #1\nrts', 9);
    insertLines(v, 'X\n');
    expect(v.state.doc.toString()).toBe('lda #1\nrts\nX');
    expect(v.state.sliceDoc(v.state.selection.main.from, v.state.selection.main.to)).toBe('X');
  });

  it('refuses a read-only file', () => {
    const v = editor('a', 0, true);
    expect(insertLines(v, 'X')).toBe('read-only');
    expect(v.state.doc.toString()).toBe('a');
  });
});

describe('insertAtCursor', () => {
  it('goes to the editor that registered last, and says when there is none', () => {
    expect(insertAtCursor('x')).toBe('no-editor');
    const got: string[] = [];
    const off = registerInserter((t) => (got.push(t), 'inserted'));
    expect(insertAtCursor('x')).toBe('inserted');
    off();
    expect(insertAtCursor('y')).toBe('no-editor');
    expect(got).toEqual(['x']);
  });
});

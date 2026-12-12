// Syntax highlighting for the assembler's dialect (docs/assembler.md), as a CodeMirror stream parser.
import { HighlightStyle, StreamLanguage, syntaxHighlighting } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import { MNEMONICS } from '../../assembler';

const MNEMONIC_SET = new Set<string>(MNEMONICS.map((m) => m.toLowerCase()));

interface State {
  /** Still at the start of the line: a word here is a label unless it is a mnemonic. */
  lineStart: boolean;
}

export const asm6502Language = StreamLanguage.define<State>({
  name: 'asm6502',
  startState: () => ({ lineStart: true }),
  token(stream, state) {
    if (stream.sol()) state.lineStart = true;
    if (stream.eatSpace()) {
      state.lineStart = false;
      return null;
    }
    const first = state.lineStart;
    state.lineStart = false;
    if (stream.peek() === ';') {
      stream.skipToEnd();
      return 'comment';
    }
    if (stream.match(/^"(?:[^"]|"")*"?/) || stream.match(/^'(?:[^']|'')*'?/)) return 'string';
    if (stream.match(/^\.[A-Za-z]+/)) return 'meta';
    if (stream.match(/^#?(?:\$[0-9A-Fa-f]+|%[01]+|\d+)/)) return 'number';
    if (stream.match(/^[A-Za-z_][A-Za-z0-9_]*/)) {
      const word = stream.current();
      if (stream.peek() === ':') {
        stream.next();
        return 'labelName';
      }
      if (MNEMONIC_SET.has(word.toLowerCase())) return 'keyword';
      if (first) return 'labelName';
      return 'variableName';
    }
    if (first && stream.peek() === '*') {
      stream.next();
      return 'meta';
    }
    stream.next();
    return null;
  },
  languageData: { commentTokens: { line: ';' } },
});

export const asm6502Highlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: t.keyword, color: 'var(--syn-keyword)', fontWeight: '600' },
    { tag: t.number, color: 'var(--syn-number)' },
    { tag: t.string, color: 'var(--syn-number)' },
    { tag: t.comment, color: 'var(--syn-comment)', fontStyle: 'italic' },
    { tag: t.labelName, color: 'var(--syn-label)' },
    { tag: t.meta, color: 'var(--syn-directive)' },
  ]),
);

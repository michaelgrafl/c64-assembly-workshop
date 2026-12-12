// T-018: the summary line under the editor counts the learner's code, not the BASIC stub.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assemble } from '../../assembler';
import { assembleProgram } from '../../checks';
import { assemblySummary } from './EditorPane';

const ROW = readFileSync(
  new URL('../../../content/module-2/2.3-indexing-with-x/row.asm', import.meta.url),
  'utf8',
);

describe('assemblySummary', () => {
  it('leaves out the BASIC stub of a lesson program (lesson 2.3, Run)', () => {
    const result = assembleProgram({ 'row.asm': ROW }, 'row.asm', 0x0810);
    expect(result.ok).toBe(true);
    // the PRG itself still starts with the 12-byte stub at $0801
    expect(result.segments[0]!.start).toBe(0x0801);
    expect(assemblySummary({ result, ms: 2 }).text).toBe('in 2 ms · 13 bytes · $0810–$081C');
  });

  it('counts every byte of a program without a stub', () => {
    const result = assemble(
      { 'a.asm': '* = $c000\n lda #1\n sta $d020\n rts\n* = $c100\n .byte 1, 2\n' },
      'a.asm',
    );
    expect(assemblySummary({ result, ms: 0.2 }).text).toBe('in 1 ms · 8 bytes · $C000–$C101');
  });

  it('a lesson program with no code of its own', () => {
    const result = assembleProgram({ 'e.asm': '* = $0810\n' }, 'e.asm', 0x0810);
    expect(assemblySummary({ result, ms: 1 }).text).toBe('in 1 ms · 0 bytes');
  });
});

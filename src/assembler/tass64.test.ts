/// <reference types="node" />
// Cross-checks a sample program against the real 64tass, byte for byte, when 64tass is on the
// PATH. Our syntax is meant to be a subset of `64tass -a` (ADR-0006, docs/assembler.md).
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { assemble, basicStub } from './index.js';

/** A program that touches every feature of the accepted syntax. */
export const SAMPLE: Record<string, string> = {
  'main.asm':
    basicStub(0x0810) +
    [
      '; everything the assembler accepts, in one program',
      'BORDER  = $d020',
      'SCREEN  = $0400',
      '        * = $0810',
      'start:  sei',
      '        lda #COLOUR             ; constant defined further down',
      '        sta BORDER',
      '        ldx #0',
      '_loop:  lda message,x',
      '        beq _done',
      '        sta SCREEN,x',
      '        inx',
      '        bne _loop',
      '_done:  jsr clear',
      '        lda #<table',
      '        sta ptr',
      '        lda #>table',
      '        sta ptr+1',
      '        ldy #(2+3)*2-1',
      '        lda (ptr),y',
      '        lda (ptr,x)',
      '        jmp (vector)',
      'vector: .word start',
      '        .include "lib/clear.asm"',
      'COLOUR  = 6',
      '        .enc "screen"',
      'message: .text "hello, world!"',
      '        .byte 0',
      '        .enc "none"',
      "petscii: .text 'it''s', \"[ok]\"",
      '        .byte \'a\', "z", <SCREEN, >SCREEN+1, %1010, 255',
      'table:  .word table, *, end-start, 1000/7',
      '        .fill 3, $ea',
      '        .fill 2',
      '        .byte 1',
      'end:',
    ].join('\n') +
    '\n',
  'lib/clear.asm':
    [
      '; clear the screen and exercise the remaining addressing modes',
      '        .include "zp.asm"',
      'clear   lda #$20',
      '        ldx #0',
      '_l      sta SCREEN,x',
      '        sta SCREEN+$100,x',
      '        sta SCREEN+$200,x',
      '        sta SCREEN+$2e8,x',
      '        dex',
      '        bne _l',
      '        ldx $02,y',
      '        stx $02,y',
      '        ldy $02,x',
      '        lda $02,y',
      '        lda $0002',
      '        inc counter',
      '        asl',
      '        rol a',
      '        bit $d011',
      '        rts',
    ].join('\n') + '\n',
  'lib/zp.asm': 'ptr     = $fb\ncounter = $02\n',
};

const probe = spawnSync('64tass', ['--version'], { encoding: 'utf8' });
const available = !probe.error && probe.status === 0;
const SKIP_MESSAGE =
  '64tass is not on the PATH: skipping the byte-for-byte cross-check against 64tass.';

describe('sample program', () => {
  test('assembles without diagnostics', () => {
    const r = assemble(SAMPLE, 'main.asm');
    expect(r.diagnostics).toEqual([]);
    expect(r.ok).toBe(true);
    if (!available) console.warn(SKIP_MESSAGE);
  });

  test.skipIf(!available)(
    available
      ? 'matches 64tass -a byte for byte'
      : `matches 64tass -a byte for byte (${SKIP_MESSAGE})`,
    () => {
      const dir = mkdtempSync(join(tmpdir(), 'asm-xcheck-'));
      try {
        for (const [name, text] of Object.entries(SAMPLE)) {
          mkdirSync(dirname(join(dir, name)), { recursive: true });
          writeFileSync(join(dir, name), text);
        }
        const out = join(dir, 'out.prg');
        const run = spawnSync(
          '64tass',
          ['-a', '--quiet', '--no-caret-diag', join(dir, 'main.asm'), '-o', out],
          { encoding: 'utf8' },
        );
        expect(run.status, run.stderr + run.stdout).toBe(0);
        const theirs = Array.from(readFileSync(out));
        const ours = Array.from(assemble(SAMPLE, 'main.asm').prg ?? []);
        expect(ours).toEqual(theirs);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );
});

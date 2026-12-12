import { describe, expect, test } from 'vitest';
import { assemble, DIAGNOSTIC_CODES } from './index.js';
import type { Diagnostic, DiagnosticCode } from './types.js';

interface Case {
  /** Source of `t.asm` (the entry file). */
  src: string;
  /** Other files. */
  files?: Record<string, string>;
  entry?: string;
  /** Expected diagnostic: position and text it must contain. */
  line: number;
  column?: number;
  endColumn?: number;
  message: string | RegExp;
  hint?: string | RegExp;
  severity?: 'error' | 'warning';
}

// One case per diagnostic code. The Record type makes the compiler insist that every code in
// DiagnosticCode has a test here.
const CASES: Record<DiagnosticCode, Case[]> = {
  'file-not-found': [
    {
      src: '* = $1000\n.include "sprite.asm"',
      files: { 'sprites.asm': '' },
      line: 2,
      column: 10,
      message: 'no file called "sprite.asm"',
      hint: 'Did you mean "sprites.asm"?',
    },
    { src: '', entry: 'nope.asm', line: 1, message: 'no file called "nope.asm"' },
  ],
  'include-cycle': [
    {
      src: '.include "b.asm"',
      files: { 'b.asm': '.include "t.asm"' },
      line: 1,
      message: '"t.asm" is already being included',
    },
  ],
  'include-repeated': [
    {
      src: '.include "b.asm"\n.include "b.asm"',
      files: { 'b.asm': '' },
      line: 2,
      message: '"b.asm" is included twice',
    },
  ],
  'unexpected-character': [
    { src: '* = $1000\n lda #1 \\ 2', line: 2, column: 9, message: 'Unexpected character `\\`' },
    {
      src: '* = $1000\n lda [$12],y',
      line: 2,
      message: 'Unexpected character `[`',
      hint: 'round brackets',
    },
  ],
  'unterminated-string': [
    { src: '* = $1000\n.text "hello', line: 2, column: 7, message: 'no closing "' },
  ],
  syntax: [
    { src: '* = $1000\n lda #$', line: 2, message: 'must be followed by hex digits' },
    { src: '* = $1000\n lda #0x10', line: 2, message: '`0x10` is not a number', hint: '`$10`' },
    {
      src: '* = $1000\n lda #10h',
      line: 2,
      message: '`10h` is not a number',
      hint: 'Hex numbers start with `$`',
    },
    {
      src: '* = $1000\n lda #1 2',
      line: 2,
      column: 9,
      message: 'Unexpected `2`',
      hint: 'operator',
    },
    { src: '* = $1000\n lda $12,z', line: 2, message: 'index register `x` or `y`' },
    { src: '* = $1000\n.byte 1,', line: 2, message: 'missing after the last comma' },
    { src: '* = $1000\n.byte', line: 2, message: 'needs at least one value' },
    {
      src: '* = $1000\n.text 13',
      line: 2,
      message: '`.text` takes text in quotes',
      hint: '`.byte`',
    },
    { src: '*\n', line: 1, message: 'must set the address' },
    { src: '* = $1000\nloop: = 3', line: 2, message: 'without a colon' },
  ],
  'unknown-instruction': [
    {
      src: '* = $1000\n lad #1',
      line: 2,
      column: 2,
      endColumn: 5,
      message: '`lad` is not a 6502 instruction',
      hint: 'Did you mean `lda`?',
    },
    { src: '* = $1000\nloop: sta $d020\n bnee loop', line: 3, message: '`bnee`', hint: '`bne`' },
    {
      src: '* = $1000\nlad #1',
      line: 2,
      column: 1,
      message: '`lad` is not a 6502 instruction',
      hint: '`lda`',
    },
    { src: '* = $1000\n frobnicate', line: 2, message: '`frobnicate`', hint: 'first column' },
  ],
  'unknown-directive': [
    {
      src: '* = $1000\n.bytes 1',
      line: 2,
      message: '`.bytes` is not a directive',
      hint: 'Did you mean `.byte`?',
    },
  ],
  'unsupported-directive': [
    {
      src: '* = $1000\n.null "hi"',
      line: 2,
      message: '64tass directive that this assembler does not support',
      hint: '.byte 0',
    },
    {
      src: '* = $1000\n.macro',
      line: 2,
      message: 'does not support',
      hint: 'Supported directives',
    },
    {
      src: '.enc "petscii"',
      line: 1,
      message: 'Unknown encoding "petscii"',
      hint: '.enc "screen"',
    },
  ],
  'unsupported-syntax': [
    { src: '* = $1000\n- dex\n bne -', line: 2, message: 'Anonymous labels' },
    { src: '* = $1000\nv := 1', line: 2, message: 'Variables (`:=`)', hint: '`v = value`' },
    { src: '* = $1000\n lda ($10)+2', line: 2, message: 'starts with `(` means indirect' },
    {
      src: '* = $1000\n jmp (($0314))',
      line: 2,
      column: 6,
      endColumn: 15,
      message: 'Double brackets',
      hint: 'inner pair as indirect',
    },
    { src: '* = $1000\n lda #1+((2))', line: 2, column: 9, message: 'Double brackets' },
    { src: '* = $1000\n lda @w $12', line: 2, message: 'Address size forcing' },
    { src: '* = $1000\n lda #+5', line: 2, message: 'leading `+`' },
  ],
  'undefined-symbol': [
    {
      src: '* = $1000\nloop: nop\n jmp lop',
      line: 3,
      column: 6,
      endColumn: 9,
      message: '`lop` is not defined',
      hint: 'Did you mean `loop`?',
    },
    {
      src: '* = $1000\n jmp nowhere',
      line: 2,
      message: '`nowhere` is not defined',
      hint: 'Define it',
    },
    {
      src: '* = $1000\na1: nop\n_x: nop\na2: jmp _x',
      line: 4,
      message: '`_x` is not defined',
      hint: 'local label',
    },
  ],
  'symbol-case': [
    {
      src: '* = $1000\nScreen = $0400\n sta screen',
      line: 3,
      message: '`screen` is written differently from its definition `Screen`',
    },
  ],
  'duplicate-symbol': [
    {
      src: '* = $1000\nloop: nop\nloop: nop',
      line: 3,
      message: '`loop` is already defined on line 2',
    },
    { src: '* = $1000\nWIDTH = 40\nwidth = 40', line: 3, message: 'only in upper/lower case' },
    {
      src: '.include "b.asm"\nx1 = 2',
      files: { 'b.asm': 'x1 = 1' },
      line: 2,
      message: 'line 1 of "b.asm"',
    },
  ],
  'reserved-name': [
    { src: '* = $1000\ninx: nop', line: 2, message: '`inx` is an instruction name' },
    { src: '* = $1000\nx = 5', line: 2, message: '`x` is a register name' },
    { src: '* = $1000\n__a: nop', line: 2, message: 'two underscores' },
  ],
  'division-by-zero': [
    { src: 'N = 0\n* = $1000\n.byte 10/N', line: 3, message: 'Division by zero' },
  ],
  'negative-value': [
    { src: '* = $1000\n lda #-1', line: 2, message: 'The value -1 is negative', hint: '`#$ff`' },
    { src: '* = $1000\n.byte -2', line: 2, message: 'negative', hint: '`$fe`' },
    { src: '* = $1000\n lda 0-1', line: 2, message: 'The address -1 is negative' },
  ],
  'value-out-of-range': [
    { src: '* = $1000\n lda #256', line: 2, message: 'does not fit in a byte', hint: '#<' },
    { src: '* = $1000\n.byte $100', line: 2, message: 'too large; `.byte`', hint: '.word' },
    { src: '* = $1000\n.word $10000', line: 2, message: 'too large; `.word`' },
    { src: '* = $1000\n lda $10000', line: 2, message: 'outside memory' },
    { src: '* = $10000', line: 1, message: 'outside memory' },
    { src: '* = $1000\n.fill -1', line: 2, message: "can't reserve -1 bytes" },
  ],
  'number-too-large': [{ src: '* = $1000\n.word $123456789', line: 2, message: 'too large' }],
  'bad-string': [
    { src: '* = $1000\n lda #""', line: 2, message: 'empty character constant' },
    { src: '* = $1000\n.byte "ab"', line: 2, message: 'more than one character', hint: '.text' },
    { src: '* = $1000\n.text ""', line: 2, message: 'This text is empty' },
  ],
  'unencodable-character': [
    {
      src: '* = $1000\n.text "a{clr}"',
      line: 2,
      column: 9,
      message: 'The character `{`',
      hint: 'Escape sequences',
    },
    { src: '* = $1000\n.text "~"', line: 2, message: 'The character `~`' },
    { src: '* = $1000\n lda #"é"', line: 2, message: 'The character `é`' },
  ],
  'bad-addressing-mode': [
    { src: '* = $1000\n sta #1', line: 2, message: 'a store needs an address', hint: '`lda #1`' },
    { src: '* = $1000\n inx $10', line: 2, message: '`inx` takes no operand' },
    { src: '* = $1000\n lda', line: 2, message: '`lda` needs an operand', hint: '`lda #$12`' },
    { src: '* = $1000\n inc $10,y', line: 2, message: '`inc` has no ,y mode', hint: '`inc $12,x`' },
    {
      src: '* = $1000\n lda ($10)',
      line: 2,
      message: '`lda (address)` does not exist',
      hint: '($10),y',
    },
    { src: '* = $1000\n jmp ($10),y', line: 2, message: '`jmp` has no (address),y mode' },
    { src: '* = $1000\n lda ($10),x', line: 2, message: '`(address),x` does not exist' },
    { src: '* = $1000\nloop: bne #3', line: 2, message: 'a branch takes a label' },
    { src: '* = $1000\n lda x', line: 2, message: '`x` is a register, not an address' },
    { src: '* = $1000\n ldx a', line: 2, message: '`a` as an operand only works with' },
    { src: '* = $1000\n bit #1', line: 2, message: '`bit` has no immediate (#) mode' },
  ],
  'needs-zero-page': [
    { src: '* = $1000\n lda ($1234),y', line: 2, message: 'must be in zero page' },
    {
      src: '* = $1000\n stx $1234,y',
      line: 2,
      message: 'only works with a zero-page address',
      hint: '`stx $12,y`',
    },
  ],
  'branch-out-of-range': [
    {
      src: '* = $1000\nhere: .fill 200, 0\n beq here',
      line: 3,
      message: '202 bytes back',
      hint: '`bne skip`, then `jmp here`',
    },
  ],
  'no-origin': [
    {
      src: ' lda #1',
      line: 1,
      column: 2,
      message: 'start address has not been set',
      hint: '* = $0810',
    },
    { src: 'N = *', line: 1, message: '`*` (the current address) has no value yet' },
  ],
  'address-overflow': [
    { src: '* = $fffe\n jmp $1000', line: 2, message: 'past the end of memory' },
  ],
  overlap: [
    {
      src: '* = $1000\n.byte 1, 2\n* = $1001\n.byte 3',
      line: 4,
      message: 'writes to $1001, which line 2 already filled',
    },
  ],
  unstable: [
    // The size of the .fill depends on a label after it, so every pass moves the label again.
    {
      src: '* = $1000\n.fill end - $1000 + 1\nend: rts',
      line: 3,
      column: 1,
      endColumn: 4,
      message: 'keep changing',
    },
    // At $fd, `lda` is 2 bytes if its operand is <= $ff, and the operand $1ff - end is <= $ff
    // exactly when `lda` is 3 bytes. 64tass 1.60 fails here too ("can't calculate stable value").
    { src: '* = $fd\n lda $1ff - end\nend: rts', line: 3, message: 'keep changing' },
  ],
  'missing-hash': [
    {
      src: '* = $1000\n cpx 40',
      line: 2,
      column: 6,
      endColumn: 8,
      severity: 'warning',
      message: 'uses the byte stored at address 40 ($28), not the number 40',
      hint: '`cpx #40`',
    },
    {
      src: 'WIDTH = 40\n* = $1000\n ldx WIDTH',
      line: 3,
      severity: 'warning',
      message: 'not the number WIDTH',
      hint: '`ldx #WIDTH`',
    },
    { src: "* = $1000\n lda 'a'", line: 2, severity: 'warning', message: 'not the number' },
  ],
  'uppercase-text': [
    {
      src: '* = $1000\n.text "Hello"',
      line: 2,
      column: 7,
      severity: 'warning',
      message: 'Capital letters become shifted PETSCII',
      hint: '`hello`',
    },
    {
      src: '* = $1000\n.enc "screen"\n.text "HI"',
      line: 3,
      severity: 'warning',
      message: 'graphics symbols in screen code',
      hint: '`hi`',
    },
  ],
  'jmp-indirect-bug': [
    {
      src: '* = $1000\n jmp ($02ff)',
      line: 2,
      severity: 'warning',
      message: 'read from $0200, not $0300',
    },
  ],
};

function diagnosticsFor(c: Case): Diagnostic[] {
  const files = { 't.asm': c.src, ...(c.files ?? {}) };
  return assemble(files, c.entry ?? 't.asm').diagnostics;
}

describe('diagnostics', () => {
  for (const [code, cases] of Object.entries(CASES)) {
    describe(code, () => {
      cases.forEach((c, i) => {
        test(`case ${i + 1}: ${JSON.stringify(c.src).slice(0, 60)}`, () => {
          const all = diagnosticsFor(c);
          const found = all.find((d) => d.code === code);
          expect(found, `diagnostics were: ${JSON.stringify(all, null, 1)}`).toBeDefined();
          const d = found as Diagnostic;
          expect(d.severity).toBe(c.severity ?? 'error');
          expect(d.line).toBe(c.line);
          if (c.column !== undefined) expect(d.column).toBe(c.column);
          if (c.endColumn !== undefined) expect(d.endColumn).toBe(c.endColumn);
          if (typeof c.message === 'string') expect(d.message).toContain(c.message);
          else expect(d.message).toMatch(c.message);
          if (c.hint !== undefined) {
            expect(d.hint).toBeDefined();
            if (typeof c.hint === 'string') expect(d.hint).toContain(c.hint);
            else expect(d.hint).toMatch(c.hint);
          }
          expect(d.endColumn).toBeGreaterThan(d.column);
        });
      });
    });
  }
});

describe('diagnostics are not repeated or cascading', () => {
  test('a mistyped instruction gives one error, and its label still works', () => {
    const r = assemble({ 't.asm': '* = $1000\nloop: lad #1\n bne loop' }, 't.asm');
    expect(r.diagnostics.map((d) => d.code)).toEqual(['unknown-instruction']);
  });

  test('an undefined symbol used twice on separate lines gives two errors, not more', () => {
    const r = assemble({ 't.asm': '* = $1000\n lda nope\n sta nope' }, 't.asm');
    expect(r.diagnostics.map((d) => `${d.code}@${d.line}`)).toEqual([
      'undefined-symbol@2',
      'undefined-symbol@3',
    ]);
  });

  test('a missing start address is reported once', () => {
    const r = assemble({ 't.asm': ' nop\n nop\n nop' }, 't.asm');
    expect(r.diagnostics.map((d) => d.code)).toEqual(['no-origin']);
  });

  test('diagnostics come in source order', () => {
    const r = assemble({ 't.asm': '* = $1000\n lda nope\n lad #1\n lda #300' }, 't.asm');
    expect(r.diagnostics.map((d) => d.line)).toEqual([2, 3, 4]);
  });

  test('hex addresses and immediate values do not trigger the missing-# warning', () => {
    const r = assemble(
      { 't.asm': 'ptr = $fb\n* = $1000\n lda $02\n lda ptr\n lda #40\n sta 53280\n jmp 4096' },
      't.asm',
    );
    expect(r.diagnostics).toEqual([]);
  });
});

describe('DIAGNOSTIC_CODES (T-017)', () => {
  test('lists each code once, at runtime', () => {
    expect(DIAGNOSTIC_CODES.length).toBe(30);
    expect(new Set(DIAGNOSTIC_CODES).size).toBe(DIAGNOSTIC_CODES.length);
    expect(DIAGNOSTIC_CODES).toContain('branch-out-of-range');
  });

  test('every code the assembler reports is in the list', () => {
    const r = assemble({ 'a.asm': '* = $c000\n lda undefined\n bne far\n' }, 'a.asm');
    expect(r.diagnostics.length).toBeGreaterThan(0);
    for (const d of r.diagnostics) expect(DIAGNOSTIC_CODES).toContain(d.code);
  });
});

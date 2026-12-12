import { describe, expect, test } from 'vitest';
import { asm, bytes, errors, wordValue } from './testutil.js';

describe('number literals', () => {
  test('hex, binary, decimal', () => {
    expect(wordValue('$d020')).toBe(0xd020);
    expect(wordValue('$D020')).toBe(0xd020);
    expect(wordValue('%1010')).toBe(10);
    expect(wordValue('%0000000100000000')).toBe(256);
    expect(wordValue('53280')).toBe(0xd020);
    expect(wordValue('007')).toBe(7); // leading zeros are decimal, not octal (as in 64tass)
  });

  test('character constants use the current encoding', () => {
    // 64tass manual, --ascii example: `lda #"a"` assembles to a9 41.
    expect(bytes('lda #"a"')).toEqual([0xa9, 0x41]);
    expect(bytes("lda #'a'")).toEqual([0xa9, 0x41]);
    expect(bytes("lda #'0'")).toEqual([0xa9, 0x30]);
    // 64tass manual, .enc example: in screen code "u" is $15.
    expect(bytes('.enc "screen"', 'cmp #"u"', '.enc "none"', 'cmp #"u"')).toEqual([
      0xc9, 0x15, 0xc9, 0x55,
    ]);
  });
});

describe('operators', () => {
  test('* and / bind tighter than + and -', () => {
    expect(wordValue('2+3*4')).toBe(14);
    expect(wordValue('(2+3)*4')).toBe(20);
    expect(wordValue('20-6/2')).toBe(17);
    expect(wordValue('10-2-3')).toBe(5);
    expect(wordValue('64/4/2')).toBe(8);
  });

  test('division rounds down (floor), as in 64tass', () => {
    expect(wordValue('7/2')).toBe(3);
    expect(wordValue('7/4')).toBe(1);
    expect(wordValue('10 + -7/2')).toBe(6); // -7/2 is -4
  });

  test('unary minus', () => {
    expect(wordValue('3 - -2')).toBe(5);
    expect(wordValue('-(-5)')).toBe(5);
    expect(wordValue('-2*-3')).toBe(6);
  });

  test('< and > take the low and high byte of everything to their right', () => {
    const lbl = 'lbl = $12ff';
    expect(bytes(lbl, '.byte <lbl, >lbl')).toEqual([0xff, 0x12]);
    // 64tass manual: `lda #<label+10` is `<(label+10)`.
    expect(bytes(lbl, '.byte <lbl+1, >lbl+1')).toEqual([0x00, 0x13]);
    expect(bytes(lbl, '.byte <(lbl+1), (<lbl)-$f0')).toEqual([0x00, 0x0f]);
    expect(bytes(lbl, 'lda #<lbl', 'ldx #>lbl')).toEqual([0xa9, 0xff, 0xa2, 0x12]);
  });

  test('* is the address at the start of the line', () => {
    expect(wordValue('*')).toBe(0x1000);
    expect(wordValue('*+2*3')).toBe(0x1006);
    expect(bytes('nop', 'jmp *')).toEqual([0xea, 0x4c, 0x01, 0x10]);
    expect(bytes('bne *')).toEqual([0xd0, 0xfe]);
  });

  test('symbols in expressions, including forward references', () => {
    expect(bytes('.word later+1, later*2', 'later = $100')).toEqual([0x01, 0x01, 0x00, 0x02]);
  });
});

describe('expression errors', () => {
  test('< in the middle of an expression asks for parentheses', () => {
    const r = asm('* = $1000\n.byte 1 + <$1234');
    expect(errors(r)[0]?.code).toBe('unsupported-syntax');
    expect(errors(r)[0]?.hint).toContain('(<label)+1');
  });

  test('unbalanced parentheses', () => {
    expect(errors(asm('* = $1000\n.byte (1+2'))[0]?.code).toBe('syntax');
    expect(errors(asm('* = $1000\n.byte 1+2)'))[0]?.code).toBe('syntax');
  });

  test('division by zero', () => {
    const e = errors(asm('* = $1000\n.byte 4/0'))[0];
    expect(e?.code).toBe('division-by-zero');
    expect(e?.column).toBe(9);
  });

  test('missing operand after an operator', () => {
    expect(errors(asm('* = $1000\n.byte 1+'))[0]?.code).toBe('syntax');
  });

  test('multi-character strings are not values', () => {
    const e = errors(asm('* = $1000\nlda #"ab"'))[0];
    expect(e?.code).toBe('bad-string');
    expect(e?.hint).toContain('.text');
  });
});

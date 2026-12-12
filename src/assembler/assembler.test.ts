import { describe, expect, test } from 'vitest';
import { assemble } from './index.js';
import { asm, bytes, errors, warnings } from './testutil.js';

const hex = (b: Uint8Array | null | undefined): string =>
  Array.from(b ?? [])
    .map((x) => x.toString(16).padStart(2, '0'))
    .join(' ');

describe('the lesson 2.3 program from the mockup', () => {
  // design/mockups/1-lesson.html shows these addresses and bytes in the editor gutter.
  const src = [
    '; 2.3  Fill the top row of the screen',
    '        * = $0810',
    '',
    'start:  ldx #$00        ; X = column counter',
    'loop:   lda #$51        ; screen code for a ball',
    '        sta $0400,x     ; store at $0400 + X',
    '        inx             ; next column',
    '        cpx #40         ; done 40 yet?',
    '        bne loop        ; no: go round again',
    '        rts             ; yes: back to BASIC',
  ].join('\n');

  test('assembles to the bytes in the mockup', () => {
    const r = asm(src);
    expect(r.ok).toBe(true);
    expect(r.diagnostics).toEqual([]);
    const gutter = r.listing.map((l) =>
      l.address === null ? '' : `${l.address.toString(16)}  ${hex(l.bytes)}`.trim(),
    );
    expect(gutter).toEqual([
      '',
      '',
      '',
      '810  a2 00',
      '812  a9 51',
      '814  9d 00 04',
      '817  e8',
      '818  e0 28',
      '81a  d0 f6',
      '81c  60',
    ]);
    expect(hex(r.prg)).toBe('10 08 a2 00 a9 51 9d 00 04 e8 e0 28 d0 f6 60');
    expect(r.labels).toEqual({ start: 0x0810, loop: 0x0812 });
    expect(r.segments).toHaveLength(1);
    expect(r.segments[0]?.start).toBe(0x0810);
  });

  test('listing names the mnemonic of instruction lines', () => {
    const r = asm(src);
    expect(r.listing.filter((l) => l.mnemonic).map((l) => l.mnemonic)).toEqual([
      'ldx',
      'lda',
      'sta',
      'inx',
      'cpx',
      'bne',
      'rts',
    ]);
  });
});

describe('labels', () => {
  test('with or without colon, alone or before an instruction', () => {
    const r = asm('* = $1000\none\ntwo:\nthree nop\nfour: nop\n  five: nop');
    expect(r.ok).toBe(true);
    expect(r.labels).toEqual({
      one: 0x1000,
      two: 0x1000,
      three: 0x1000,
      four: 0x1001,
      five: 0x1002,
    });
  });

  test('an instruction may start in the first column', () => {
    expect(bytes('lda #1', 'rts')).toEqual([0xa9, 0x01, 0x60]);
  });

  test('forward references', () => {
    expect(bytes('jmp end', 'lda data,x', 'end: rts', 'data: .byte 7')).toEqual([
      0x4c, 0x06, 0x10, 0xbd, 0x07, 0x10, 0x60, 0x07,
    ]);
  });

  test('constants, defined before or after use', () => {
    expect(bytes('BORDER = $d020', 'lda #WHITE', 'sta BORDER', 'WHITE = 1')).toEqual([
      0xa9, 0x01, 0x8d, 0x20, 0xd0,
    ]);
    const r = asm('* = $1000\nWIDTH = 40\n nop');
    expect(r.listing[1]?.value).toBe(40);
    expect(r.listing[1]?.address).toBe(null);
    expect(r.labels.WIDTH).toBe(40);
  });

  test('local labels belong to the code label above them', () => {
    const src = [
      '* = $1000',
      'first:  ldx #3',
      '_loop:  dex',
      '        bne _loop',
      'second: ldy #3',
      '_loop:  dey',
      '        bne _loop',
      '        rts',
    ].join('\n');
    const r = asm(src);
    expect(r.ok).toBe(true);
    expect(r.labels).toEqual({
      first: 0x1000,
      'first._loop': 0x1002,
      second: 0x1005,
      'second._loop': 0x1007,
    });
    expect(hex(r.prg)).toBe('00 10 a2 03 ca d0 fd a0 03 88 d0 fd 60');
  });

  test('a label in front of data does not start a new local scope (as in 64tass)', () => {
    const src = ['* = $1000', 'main:   jmp _go', 'table:  .byte 1', '_go:    rts'].join('\n');
    const r = asm(src);
    expect(r.ok).toBe(true);
    expect(r.labels['main._go']).toBe(0x1004);
  });

  test('local labels before the first code label', () => {
    const r = asm('* = $1000\n_x: nop\n jmp _x');
    expect(r.ok).toBe(true);
    expect(r.labels._x).toBe(0x1000);
  });
});

describe('zero-page selection', () => {
  test('addresses up to $ff use zero page, whatever the number of digits', () => {
    expect(bytes('lda $12')).toEqual([0xa5, 0x12]);
    expect(bytes('lda $0012')).toEqual([0xa5, 0x12]);
    expect(bytes('lda 255+0*$100')).toEqual([0xa5, 0xff]);
    expect(bytes('lda $100')).toEqual([0xad, 0x00, 0x01]);
    expect(bytes('sta $fb,x')).toEqual([0x95, 0xfb]);
    expect(bytes('sta $fb00,x')).toEqual([0x9d, 0x00, 0xfb]);
  });

  test('a zero-page constant defined after its use still selects zero page', () => {
    const r = asm(['* = $1000', 'lda ptr', 'here: rts', 'ptr = $fb'].join('\n'));
    expect(r.ok).toBe(true);
    expect(hex(r.prg)).toBe('00 10 a5 fb 60');
    expect(r.labels.here).toBe(0x1002);
  });

  test('zero-page labels made with * = and .fill', () => {
    const r = asm(
      ['* = $02', 'counter: .fill 1', '* = $1000', 'inc counter', 'lda counter,x'].join('\n'),
    );
    expect(r.ok).toBe(true);
    expect(hex(r.prg)).toBe('00 10 e6 02 b5 02');
  });

  test('code whose zero-page choice would flip back and forth is an error, as in 64tass', () => {
    // At $fd, `lda` is 2 bytes (zero page) if the operand is <= $ff and 3 bytes otherwise; the
    // operand $1ff - end is <= $ff exactly when the instruction is 3 bytes long. 64tass 1.60
    // reports "can't calculate stable value" for this; so do we.
    const r = asm('* = $fd\n lda $1ff - end\nend: rts');
    expect(r.ok).toBe(false);
    expect(errors(r).map((d) => d.code)).toEqual(['unstable']);
  });

  test('code with two stable layouts takes the absolute one, as 64tass does', () => {
    // Both `lda $ff` (zero page, end = $ff) and `lda $0100` (absolute, end = $100) would be
    // consistent. The first pass does not know `end` yet and assumes absolute, which then holds.
    const r = asm('* = $fd\n lda end\nend: rts');
    expect(hex(r.prg)).toBe('fd 00 ad 00 01 60');
  });

  test('modes without a zero-page form use absolute', () => {
    expect(bytes('lda $12,y')).toEqual([0xb9, 0x12, 0x00]);
    expect(bytes('jmp $0012')).toEqual([0x4c, 0x12, 0x00]);
    expect(bytes('jsr $12')).toEqual([0x20, 0x12, 0x00]);
    expect(bytes('ldx $12,y')).toEqual([0xb6, 0x12]);
    expect(bytes('ldx $1234,y')).toEqual([0xbe, 0x34, 0x12]);
  });
});

describe('operand spacing and brackets', () => {
  test('spaces around the index comma are allowed, as in 64tass', () => {
    expect(bytes('sta $0400, x', 'lda $0400 ,y', 'lda ($fb), y', 'lda ( $fb , x )')).toEqual([
      0x9d, 0x00, 0x04, 0xb9, 0x00, 0x04, 0xb1, 0xfb, 0xa1, 0xfb,
    ]);
  });

  test('brackets inside an operand group, unless doubled', () => {
    expect(bytes('lda #(2)*(3)', 'lda 2*(1+(2)),x', 'lda ((2)+1),y', 'jmp ((2)+1)')).toEqual([
      0xa9, 0x06, 0xb5, 0x06, 0xb1, 0x03, 0x6c, 0x03, 0x00,
    ]);
    expect(errors(asm('* = $1000\n lda (($fb)),y')).map((d) => d.code)).toEqual([
      'unsupported-syntax',
    ]);
    // In data, doubled brackets are plain grouping (64tass agrees).
    expect(bytes('.byte ((2)), 1+((2))')).toEqual([2, 3]);
  });
});

describe('branches', () => {
  test('reach exactly 127 bytes forward and 128 back', () => {
    const fwd = bytes('bne target', '.fill 127, 0', 'target: rts');
    expect(fwd.slice(0, 2)).toEqual([0xd0, 0x7f]);
    const back = bytes('target: .fill 126, 0', 'bne target');
    expect(back.slice(-2)).toEqual([0xd0, 0x80]);
  });

  test('one byte further is an error that says how far and suggests jmp', () => {
    const r1 = asm('* = $1000\n bne target\n .fill 128, 0\ntarget: rts');
    const e1 = errors(r1)[0];
    expect(e1?.code).toBe('branch-out-of-range');
    expect(e1?.message).toContain('128 bytes forward');
    expect(e1?.hint).toContain('beq skip');
    expect(e1?.hint).toContain('jmp target');
    const r2 = asm('* = $1000\ntarget: .fill 127, 0\n bcc target');
    const e2 = errors(r2)[0];
    expect(e2?.message).toContain('129 bytes back');
    expect(e2?.hint).toContain('bcs skip');
  });
});

describe('data directives', () => {
  test('.byte and .word', () => {
    expect(bytes('.byte 1, $ff, %10, "a"', '.word $1234, 2')).toEqual([
      1, 0xff, 2, 0x41, 0x34, 0x12, 0x02, 0x00,
    ]);
  });

  test('.text uses the "none" encoding by default (64tass -a)', () => {
    // 64tass manual, --ascii example: `.text "1aA"` gives 31 41 c1.
    expect(bytes('.text "1aA"')).toEqual([0x31, 0x41, 0xc1]);
    expect(bytes(".text 'it''s', \"ok\"")).toEqual([0x49, 0x54, 0x27, 0x53, 0x4f, 0x4b]);
  });

  test('.enc "screen" switches .text to screen codes', () => {
    // 64tass manual, .enc example: "screen codes" gives 13 03 12 05 05 0e 20 03 0f 04 05 13.
    expect(bytes('.enc "screen"', '.text "screen codes"')).toEqual([
      0x13, 0x03, 0x12, 0x05, 0x05, 0x0e, 0x20, 0x03, 0x0f, 0x04, 0x05, 0x13,
    ]);
    expect(bytes('.enc "screen"', '.text "@[]!0"')).toEqual([0x00, 0x1b, 0x1d, 0x21, 0x30]);
    expect(bytes('.enc "screen"', '.enc "none"', '.text "@"')).toEqual([0x40]);
  });

  test('the encoding carries over into and out of included files', () => {
    const r = assemble(
      { 'm.asm': '* = $1000\n.include "s.asm"\n.text "a"', 's.asm': '.enc "screen"\n.text "a"' },
      'm.asm',
    );
    expect(hex(r.prg)).toBe('00 10 01 01');
  });

  test('.fill with a value, and .fill without one reserves space', () => {
    expect(bytes('.fill 3, $ea')).toEqual([0xea, 0xea, 0xea]);
    const r = asm('* = $1000\n nop\n.fill 2\n nop\n.fill 5');
    expect(hex(r.prg)).toBe('00 10 ea 00 00 ea'); // gap filled with zero, trailing reserve not saved
    expect(r.segments.map((s) => [s.start, s.bytes.length])).toEqual([
      [0x1000, 1],
      [0x1003, 1],
    ]);
  });
});

describe('output', () => {
  test('several blocks: segments, and a .prg with the gaps filled with zero', () => {
    const r = asm('* = $1000\n.byte 1, 2\n* = $1004\n.byte 3\n* = $0ffe\n.byte 9');
    expect(r.ok).toBe(true);
    expect(r.segments.map((s) => [s.start, hex(s.bytes)])).toEqual([
      [0x0ffe, '09'],
      [0x1000, '01 02'],
      [0x1004, '03'],
    ]);
    expect(hex(r.prg)).toBe('fe 0f 09 00 01 02 00 00 03');
  });

  test('adjacent blocks merge into one segment', () => {
    const r = asm('* = $1000\n.byte 1\n* = $1001\n.byte 2');
    expect(r.segments.map((s) => [s.start, hex(s.bytes)])).toEqual([[0x1000, '01 02']]);
  });

  test('an empty program assembles to nothing', () => {
    const r = asm('; nothing yet\n');
    expect(r.ok).toBe(true);
    expect(r.prg).toBe(null);
    expect(r.segments).toEqual([]);
  });

  test('on error there is no .prg, but the listing is still filled in', () => {
    const r = asm('* = $1000\n lda #1\n lad #2\n rts');
    expect(r.ok).toBe(false);
    expect(r.prg).toBe(null);
    expect(r.segments).toEqual([]);
    expect(r.listing.map((l) => hex(l.bytes))).toEqual(['', 'a9 01', '', '60']);
  });

  test('warnings alone do not stop assembly', () => {
    const r = asm('* = $1000\n lda 5');
    expect(r.ok).toBe(true);
    expect(warnings(r)).toHaveLength(1);
    expect(r.prg).not.toBe(null);
  });

  test('Windows line endings', () => {
    const r = asm('* = $1000\r\nloop: inx\r\n bne loop\r\n');
    expect(r.ok).toBe(true);
    expect(hex(r.prg)).toBe('00 10 e8 d0 fd');
    expect(r.listing).toHaveLength(3);
  });
});

describe('includes and multi-file programs', () => {
  const files = {
    'main.asm': [
      '        * = $0810',
      '        .include "lib/screen.asm"',
      'start:  jsr clear',
      '        rts',
    ].join('\n'),
    'lib/screen.asm': [
      '; clear the screen',
      '        .include "consts.asm"',
      'clear:  lda #SPACE',
      '        ldx #0',
      '_loop:  sta $0400,x',
      '        inx',
      '        bne _loop',
      '        rts',
    ].join('\n'),
    'lib/consts.asm': 'SPACE = $20',
  };

  test('include paths are relative to the including file', () => {
    const r = assemble(files, 'main.asm');
    expect(r.diagnostics).toEqual([]);
    expect(r.labels).toEqual({ SPACE: 0x20, clear: 0x0810, 'clear._loop': 0x0814, start: 0x081b });
    expect(hex(r.prg)).toBe('10 08 a9 20 a2 00 9d 00 04 e8 d0 fa 60 20 10 08 60');
  });

  test('listing lists every line of every file in assembly order', () => {
    const r = assemble(files, 'main.asm');
    expect(
      r.listing.map((l) =>
        `${l.file}:${l.line} ${l.address === null ? '-' : l.address.toString(16)} ${hex(l.bytes)}`.trim(),
      ),
    ).toEqual([
      'main.asm:1 -',
      'main.asm:2 -',
      'lib/screen.asm:1 -',
      'lib/screen.asm:2 -',
      'lib/consts.asm:1 -',
      'lib/screen.asm:3 810 a9 20',
      'lib/screen.asm:4 812 a2 00',
      'lib/screen.asm:5 814 9d 00 04',
      'lib/screen.asm:6 817 e8',
      'lib/screen.asm:7 818 d0 fa',
      'lib/screen.asm:8 81a 60',
      'main.asm:3 81b 20 10 08',
      'main.asm:4 81e 60',
    ]);
  });

  test('addressToLine maps every emitted byte to its file and line', () => {
    const r = assemble(files, 'main.asm');
    expect(r.addressToLine.get(0x0810)).toEqual({ file: 'lib/screen.asm', line: 3 });
    expect(r.addressToLine.get(0x0815)).toEqual({ file: 'lib/screen.asm', line: 5 });
    expect(r.addressToLine.get(0x0816)).toEqual({ file: 'lib/screen.asm', line: 5 });
    expect(r.addressToLine.get(0x081b)).toEqual({ file: 'main.asm', line: 3 });
    expect(r.addressToLine.get(0x081e)).toEqual({ file: 'main.asm', line: 4 });
    expect(r.addressToLine.get(0x081f)).toBe(undefined);
    expect(r.addressToLine.size).toBe(15);
  });

  test('.. and . in include paths', () => {
    const r = assemble(
      { 'src/main.asm': '* = $1000\n.include "../data/./x.asm"', 'data/x.asm': '.byte 7' },
      'src/main.asm',
    );
    expect(hex(r.prg)).toBe('00 10 07');
  });

  test('diagnostics name the included file and its line', () => {
    const r = assemble(
      { 'm.asm': '* = $1000\n.include "b.asm"', 'b.asm': 'nop\n lda #300' },
      'm.asm',
    );
    expect(errors(r)[0]).toMatchObject({ file: 'b.asm', line: 2, code: 'value-out-of-range' });
  });
});

describe('symbol names', () => {
  test('a reference must use the same case as the definition', () => {
    const e = errors(asm('* = $1000\nLoop: nop\n jmp loop'))[0];
    expect(e?.code).toBe('symbol-case');
    expect(e?.hint).toContain('`Loop`');
  });

  test('two names that differ only in case clash (64tass ignores case by default)', () => {
    const e = errors(asm('* = $1000\nloop: nop\nLOOP: nop'))[0];
    expect(e?.code).toBe('duplicate-symbol');
    expect(e?.line).toBe(3);
  });
});

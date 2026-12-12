// The corpus for the cross-check against real 64tass (tass64.test.ts, docs/assembler.md).
//
// ACCEPTED: programs our assembler accepts. Each must assemble without errors here and give the
// same .prg, byte for byte, as `64tass -a`. Together they exercise every feature in
// docs/assembler.md.
//
// REJECTED: constructs our assembler rejects. Each records the diagnostic code we give and what
// 64tass 1.60.3243 really does with it (an error, a warning, or the bytes it produces), so that
// every claim our messages and docs make about 64tass is checked against 64tass itself.

import { basicStub } from './basicStub.js';
import { OPCODES, type Mode } from './opcodes.js';
import type { DiagnosticCode } from './types.js';

export interface AcceptedCase {
  name: string;
  /** Source files; the entry is `main.asm`. */
  files: Record<string, string>;
}

/** What 64tass does with a construct: fails with this message, or warns, or produces bytes. */
export type TassOutcome =
  | { error: string }
  | { warning: string }
  /** The bytes after the 2-byte load address, as lower-case hex separated by spaces. */
  | { bytes: string };

export interface RejectedCase {
  name: string;
  files: Record<string, string>;
  /** The error code our assembler reports (it may report others as well). */
  code: DiagnosticCode;
  tass: TassOutcome;
}

const lines = (...l: string[]): string => l.join('\n') + '\n';
/** A one-file program starting at $1000. */
const at1000 = (...l: string[]): Record<string, string> => ({
  'main.asm': lines('* = $1000', ...l),
});

// ---------------------------------------------------------------------------------------------
// Every opcode/mode pair, one program per mnemonic. Operands are given as literals and as labels
// defined later (forward references), in zero page and above it.

function operands(mode: Mode): string[] {
  switch (mode) {
    case 'imp':
      return [''];
    case 'acc':
      return ['', ' a', ' A'];
    case 'imm':
      return [' #$12', ' #0', ' #ZP', ' #<FAR', ' #>FAR'];
    case 'zp':
      return [' $12', ' $0012', ' ZP', ' zplabel'];
    case 'zpx':
      return [' $12,x', ' ZP,X', ' zplabel,x'];
    case 'zpy':
      return [' $12,y', ' ZP,Y', ' zplabel,y'];
    case 'abs':
      return [' $1234', ' FAR', ' farlabel'];
    case 'absx':
      return [' $1234,x', ' FAR,x', ' farlabel,x'];
    case 'absy':
      return [' $1234,y', ' FAR,y', ' farlabel,y'];
    case 'ind':
      return [' ($1234)', ' (FAR)', ' (farlabel)', ' ($12)'];
    case 'indx':
      return [' ($12,x)', ' (ZP,x)', ' (zplabel,X)'];
    case 'indy':
      return [' ($12),y', ' (ZP),y', ' (zplabel),Y'];
    case 'rel':
      return [' back', ' fwd', ' *', ' *+2'];
  }
}

const opcodeCases: AcceptedCase[] = Object.entries(OPCODES).map(([mn, modes]) => {
  const body: string[] = [];
  // `lda $12,y` has no zero-page form, so both assemblers use absolute,y.
  for (const mode of Object.keys(modes) as Mode[]) {
    for (const op of operands(mode)) body.push(`        ${mn}${op}`);
  }
  if (mn === 'lda') body.push('        lda $12,y', '        lda ZP,y');
  return {
    name: `opcodes: ${mn}`,
    files: {
      'main.asm': lines(
        '* = $1000',
        'back    nop',
        ...body,
        'fwd     rts',
        'ZP = $fb',
        'FAR = $c000',
        '* = $80',
        'zplabel .byte 0',
        '* = $2000',
        'farlabel .byte 0',
      ),
    },
  };
});

// ---------------------------------------------------------------------------------------------
// Everything else.

/** Every character the encodings support, in source order. */
const PRINTABLE =
  ' !""#$%&\'()*+,-./0123456789:;<=>?@abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ[]£π←↑';

const featureCases: AcceptedCase[] = [
  {
    name: 'expressions: precedence',
    files: at1000(
      'l = $1234',
      '.byte 2+3*4, (2+3)*4, 20-6/2, 7/2, 2*3+1, 10-3-2, 64/4/2, 100/7*7',
      '.byte -(0-5), --3, 2*-(0-3), 1-(2-3)+0',
      '.word (0-7)/2+10, (0-1)/2+1, 1000/7, l/256*256',
      '.byte <l+1, >l+1, <l*2, >l-$100, <(l+1), >(l*2)',
      '.byte (<l)+1, 1+(<l), 3*(>l), (<l+1)',
      '.word * * 2, *+1, *-$1000',
      'lda #<l+$10',
      'lda #>l+$100',
      'lda #(2+3)*2',
      'lda #(2)*(3)',
      'lda 1+(2)',
      'lda 2*(1+(2)),x',
      'lda <(2)+1',
    ),
  },
  {
    name: 'expressions: numbers and characters',
    files: at1000(
      '.byte 0, 9, 010, 0010, 255, $0, $ff, $FF, $aB, %0, %1, %10101010, %00000001',
      '.word 65535, $ffff, $d020, 53280, %1111111111111111',
      ".byte 'a', \"a\", 'z', '0', ' ', '@', '[', ']', '£', 'π', '←', '↑', 'A'",
      ".byte ''''",
      "lda #'a'",
      'cmp #" "',
      ".byte 'a'+1, 'z'-'a'",
    ),
  },
  {
    name: 'expressions: forward references in arithmetic',
    files: at1000(
      '.word end-start, (end-start)/2, <end, >end',
      'lda #end-start',
      'start nop',
      'nop',
      'end',
    ),
  },
  {
    name: 'zero page: selection from the value',
    files: at1000(
      'lda $0012',
      'sta $0012,x',
      'lda $00ff',
      'lda $0100',
      'lda $ff,x',
      'lda ($ff),y',
      'lda ($ff,x)',
      'ldx $12,y',
      'stx $12,y',
      'ldx $0112,y',
      'lda $12,y',
      'jmp $0012',
      'jsr $12',
      'bit $12',
      'bit $1234',
    ),
  },
  {
    name: 'zero page: forward constants and labels',
    files: at1000(
      'lda zp',
      'sta zp,x',
      'lda (zp),y',
      'lda tab',
      'lda tab,y',
      'lda tab,x',
      'inc counter',
      'lda far',
      'zp = $fb',
      'counter = zp - 1',
      'far = $0100',
      '* = $80',
      'tab .byte 1',
      '* = $02',
      'buf .fill 4',
      'after',
      '* = $1100',
      'lda buf',
      'lda after',
    ),
  },
  {
    name: 'zero page: two stable layouts take the absolute one',
    files: { 'main.asm': lines('* = $fd', 'lda end', 'lda end,x', 'end rts') },
  },
  {
    name: 'zero page: a chain of forward references converges',
    files: {
      'main.asm': lines(
        '* = $f8',
        'lda a1',
        'lda a2',
        'lda a3',
        'lda a4',
        'x1',
        'a4 = x1 - $10',
        'a3 = a4',
        'a2 = a3',
        'a1 = a2',
      ),
    },
  },
  {
    name: 'zero page: shrinking moves later labels',
    files: at1000('lda v', 'lda v', 'here jmp here', 'v = 3'),
  },
  {
    name: 'labels: forms and positions',
    files: at1000(
      'first',
      'second:',
      'third nop',
      'fourth: nop',
      'fifth:  nop ; comment',
      '  sixth: nop',
      'tab: .byte 1',
      'tab2 .byte 2',
      'K = 5',
      'K2=6',
      'Mixed_Case_9 = 7',
      'jmp first',
      'jmp second',
      'jmp third',
      'jmp fourth',
      'jmp fifth',
      'jmp sixth',
      '.word tab, tab2, K, K2, Mixed_Case_9',
    ),
  },
  {
    name: 'labels: local labels and their scopes',
    files: at1000(
      'r1 nop',
      '_l nop',
      'tab .byte 1     ; a label before a directive does not start a scope',
      'K = 5           ; nor does a constant',
      ' bne _l',
      'r2 nop',
      '_l: nop',
      ' bne _l',
      ' jmp _skip',
      '_skip rts',
      'r3:',
      '_l = 3',
      ' lda #_l',
      'r4 ldx #0',
      '_loop dex',
      ' bne _loop',
      ' jmp _fwd',
      '_fwd rts',
    ),
  },
  {
    name: 'directives: data',
    files: at1000(
      '.byte 1',
      '.byte 1, 2, 3',
      '.byte $ff, %1, 0',
      '.word 1',
      '.word $1234, 0, 65535',
      '.text "a"',
      '.text "abc", \'def\'',
      '.text "it\'s", \'say "hi"\'',
      '.text \'it\'\'s\', "say ""hi"""',
      '.text "a;b" ; c',
      '.fill 3, $ea',
      '.fill 2',
      '.fill 0',
      '.fill 1, 0',
      ".fill 2*2, 'x'",
      ' .BYTE 1',
      ' .Word 2',
      ' .TEXT "x"',
      ' .FILL 1, 1',
    ),
  },
  {
    name: 'directives: .fill at the start and end reserves without output',
    files: at1000('.fill 2', '.byte 1', '.fill 3', '.byte 2', '.fill 4'),
  },
  {
    name: 'directives: .fill sized by a label before it',
    files: at1000('s nop', '.fill 3-(*-s), $ea', 'nop', '.fill e-*, 0', 'e nop'),
  },
  {
    name: 'origin: several parts, gaps and order',
    files: {
      'main.asm': lines(
        '*=$1000',
        '.byte 1',
        '        * = $1004',
        '.byte 2',
        '* = $0ffe',
        '.byte 3, 4',
        '* = $fffe',
        '.byte 5, 6',
      ),
    },
  },
  {
    name: 'origin: address from an expression and labels',
    files: {
      'main.asm': lines('base = $c000', '* = base + $10', 'start jmp start', '* = * + 3', 'nop'),
    },
  },
  {
    name: 'text: "none" encoding, every supported character',
    files: at1000(`.text "${PRINTABLE.replaceAll('"', '""')}"`),
  },
  {
    name: 'text: "screen" encoding, every supported character',
    files: at1000('.enc "screen"', `.text "${PRINTABLE.replaceAll('"', '""')}"`),
  },
  {
    name: 'text: switching encodings',
    files: at1000(
      ".enc 'screen'",
      '.text "hello @[]"',
      '.byte \'a\', "@"',
      "lda #'a'",
      '.enc "none"',
      '.text "hello @[]"',
      '.byte \'a\', "@"',
      "lda #'a'",
      ' .ENC "screen"',
      '.text "x"',
    ),
  },
  {
    name: 'includes: nested, relative paths, encoding and scopes',
    files: {
      'main.asm': lines(
        '* = $1000',
        'main nop',
        '.include "lib/a.asm"',
        '.text "a"            ; still "screen", set in lib/a.asm',
        '.include "lib/sub/c.asm"',
        'jmp a_entry',
      ),
      'lib/a.asm': lines(
        'a_entry ldx #0',
        '_l dex',
        ' bne _l',
        '.include "b.asm"',
        '.include "./sub/../d.asm"',
        '.enc "screen"',
      ),
      'lib/b.asm': lines('b_entry .text "b"', ' rts'),
      'lib/d.asm': lines('.byte B_CONST', 'B_CONST = 7'),
      'lib/sub/c.asm': lines('.include "../../top.asm"', '.text "c"', '.enc "none"'),
      'top.asm': lines('.byte <main, >main'),
    },
  },
  {
    name: 'BASIC stub: $0810',
    files: { 'main.asm': basicStub(0x0810) + lines('* = $0810', 'start inc $d020', ' jmp start') },
  },
  {
    name: 'BASIC stub: 5-digit address and other line numbers',
    files: {
      'main.asm': basicStub(0xc000, 2026) + lines('* = $c000', ' rts'),
    },
  },
  {
    name: 'BASIC stub: line 0 and the lowest address',
    files: { 'main.asm': basicStub(2061, 0) + lines('* = 2061', ' rts') },
  },
  {
    name: 'syntax: spacing, case and comments',
    files: {
      'main.asm': lines(
        '; a comment line',
        '        ; an indented comment',
        '',
        '* = $1000 ; comment',
        '\tlda\t#1\t; tabs',
        'lda #1',
        '   LDA #$01',
        ' Sta $D020',
        ' sta $0400, x',
        ' sta $0400 ,x',
        ' sta $0400 , Y',
        ' lda ($fb), y',
        ' lda ( $fb , x )',
        ' lda ( $fb ) , y',
        ' jmp ( $1234 )',
        ' lda # 1',
        ' asl A',
        ' lda 40            ; decimal address: we warn, both assemble it as zero page',
      ),
    },
  },
  {
    name: 'branches: range edges',
    files: at1000(
      'back .fill 126, 0',
      ' bne back           ; -128',
      ' bne fwd            ; +127',
      '.fill 127, 0',
      'fwd rts',
      ' beq *',
      ' bcc *+2',
    ),
  },
  {
    name: 'jmp ($xxff): both assemble it and warn',
    files: at1000('jmp ($10ff)', 'jmp ($1100)'),
  },
  {
    name: 'the sample program',
    files: {
      'main.asm':
        basicStub(0x0810) +
        lines(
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
        ),
      'lib/clear.asm': lines(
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
      ),
      'lib/zp.asm': lines('ptr     = $fb', 'counter = $02'),
    },
  },
  {
    name: 'includes: a lesson program in several files (T-071)',
    files: {
      'main.asm':
        basicStub(0x0810) +
        lines(
          '        .include "names.asm"     ; constants only, before any code',
          '        * = $0810',
          'start:  jsr paint               ; defined in a later file',
          '        jsr ball_move',
          '        rts',
          '        .include "colours.asm"',
          '        .include "game/ball.asm"',
          'last:   .byte BALL',
        ),
      'names.asm': lines('; provided, read-only', 'BORDER  = $d020', 'BALL    = $51'),
      'colours.asm': lines('paint:  lda #2', '        sta BORDER', '_done:  rts'),
      'game/ball.asm': lines(
        'ball_move:',
        '        lda #BALL',
        '        sta $0400',
        '        lda #<start             ; a label of main.asm',
        '        ldx #>last              ; and one defined after this file',
        '        rts',
      ),
    },
  },
];

export const ACCEPTED: AcceptedCase[] = [...opcodeCases, ...featureCases];

// ---------------------------------------------------------------------------------------------
// Constructs we reject, and what 64tass does with them.

export const REJECTED: RejectedCase[] = [
  // `<`/`>` in the middle of an expression: 64tass applies them to everything to their right
  // (1+<(l+1)), which our hint says. We ask for brackets.
  {
    name: '`<` mid-expression',
    files: at1000('l = $1234', '.byte 1+<l+1'),
    code: 'unsupported-syntax',
    tass: { bytes: '36' },
  },
  {
    name: '`>` mid-expression',
    files: at1000('l = $1234', '.byte 2*>l'),
    code: 'unsupported-syntax',
    tass: { bytes: '24' },
  },
  // An operand starting with `(` that is not wholly bracketed: 64tass takes it as a plain address.
  {
    name: 'operand starting with `(`',
    files: at1000('lda ($10)+1'),
    code: 'unsupported-syntax',
    tass: { bytes: 'a5 11' },
  },
  {
    name: 'operand starting with `(` and indexed',
    files: at1000('lda (2+3)*2,x'),
    code: 'unsupported-syntax',
    tass: { bytes: 'b5 0a' },
  },
  // Doubled brackets in an operand: 64tass reads the inner pair as indirect addressing.
  {
    name: 'doubled brackets, indirect y',
    files: at1000('lda (($fb)),y'),
    code: 'unsupported-syntax',
    tass: { error: 'no indirect indirect y indexed addressing mode' },
  },
  {
    name: 'doubled brackets, jmp',
    files: at1000('jmp (($0314))'),
    code: 'unsupported-syntax',
    tass: { error: 'no indirect indirect addressing mode' },
  },
  {
    name: 'doubled brackets, immediate',
    files: at1000('lda #((2))'),
    code: 'unsupported-syntax',
    tass: { error: 'no indirect immediate addressing mode' },
  },
  {
    name: 'doubled brackets inside a sum',
    files: at1000('lda #1+((2))'),
    code: 'unsupported-syntax',
    tass: { error: "add '+' of int '1' and address '(2)' not possible" },
  },
  {
    name: 'indirect lda',
    files: at1000('lda (2+3)'),
    code: 'bad-addressing-mode',
    tass: { error: "no indirect addressing mode for opcode 'lda'" },
  },
  // Negative immediates: 64tass stores the two's complement; we ask for the byte.
  {
    name: 'negative immediate',
    files: at1000('lda #-1'),
    code: 'negative-value',
    tass: { bytes: 'a9 ff' },
  },
  {
    name: 'negative .byte',
    files: at1000('.byte -1'),
    code: 'negative-value',
    tass: { error: 'value needs to be non-negative' },
  },
  {
    name: 'number in .text',
    files: at1000('.text "ab", 65'),
    code: 'syntax',
    tass: { bytes: '41 42 41' },
  },
  {
    name: 'anonymous labels',
    files: at1000('- inx', ' bne -'),
    code: 'unsupported-syntax',
    tass: { bytes: 'e8 d0 fd' },
  },
  // Case: 64tass ignores the case of symbols by default (without -C).
  {
    name: 'symbol used with other capitals',
    files: at1000('loop nop', ' jmp Loop'),
    code: 'symbol-case',
    tass: { bytes: 'ea 4c 00 10' },
  },
  {
    name: 'two symbols differing only in case',
    files: at1000('loop nop', 'Loop nop'),
    code: 'duplicate-symbol',
    tass: { error: "duplicate definition 'Loop'" },
  },
  {
    name: 'constant defined twice',
    files: at1000('K = 1', 'K = 2'),
    code: 'duplicate-symbol',
    tass: { error: "duplicate definition 'K'" },
  },
  {
    name: 'names starting with two underscores',
    files: at1000('__x = 1'),
    code: 'reserved-name',
    tass: { error: "reserved symbol name '__x'" },
  },
  {
    name: 'register name as a constant',
    files: at1000('a = 1', '.byte a'),
    code: 'reserved-name',
    tass: { bytes: '01' },
  },
  {
    name: 'instruction name as a label',
    files: at1000('inx: nop'),
    code: 'reserved-name',
    tass: { bytes: 'ea' },
  },
  {
    name: 'indented label without a colon',
    files: at1000('  foo nop', ' jmp foo'),
    code: 'unknown-instruction',
    tass: { bytes: 'ea 4c 00 10' },
  },
  {
    name: 'colon before `=`',
    files: at1000('K: = 1'),
    code: 'syntax',
    tass: { bytes: '' },
  },
  // Zero-page/label feedback that never settles: 64tass gives up too.
  {
    name: 'zero-page choice that flips every pass',
    files: { 'main.asm': lines('* = $fd', ' lda $1ff - end', 'end rts') },
    code: 'unstable',
    tass: { error: "can't calculate stable value" },
  },
  {
    name: 'zero-page choice that flips, through a constant',
    files: { 'main.asm': lines('* = $f0', 'lda l1', 'lda l2', 'x1', 'l1 = $1f4 - x1', 'l2 = l1') },
    code: 'unstable',
    tass: { error: "can't calculate stable value" },
  },
  {
    name: '.fill sized by a label after it',
    files: at1000('.fill end - $1000 + 1', 'end: rts'),
    code: 'unstable',
    tass: { error: "can't calculate stable value" },
  },
  {
    name: 'branch too far',
    files: at1000('bne t', '.fill 128, 0', 't rts'),
    code: 'branch-out-of-range',
    tass: { error: 'branch too far' },
  },
  {
    name: 'branch too far back',
    files: at1000('t .fill 127, 0', 'bne t'),
    code: 'branch-out-of-range',
    tass: { error: 'branch too far by -1 bytes' },
  },
  // 64tass lets later output overwrite earlier output; we report the overlap.
  {
    name: 'overlapping parts',
    files: at1000('.byte 1, 2, 3', '* = $1001', '.byte 9'),
    code: 'overlap',
    tass: { bytes: '01 09 03' },
  },
  {
    name: 'output past $ffff',
    files: { 'main.asm': lines('* = $fffe', '.byte 1, 2, 3') },
    code: 'address-overflow',
    tass: { warning: 'compile offset overflow' },
  },
  {
    name: 'stx abs,y',
    files: at1000('stx $1234,y'),
    code: 'needs-zero-page',
    tass: { error: 'not a direct page address' },
  },
  {
    name: 'value too large for .byte',
    files: at1000('.byte 256'),
    code: 'value-out-of-range',
    tass: { error: 'too large for a 8 bit unsigned integer' },
  },
  {
    name: 'value too large for .word',
    files: at1000('.word 65536'),
    code: 'value-out-of-range',
    tass: { error: 'too large for a 16 bit unsigned integer' },
  },
  {
    name: 'immediate too large',
    files: at1000('lda #256'),
    code: 'value-out-of-range',
    tass: { error: 'too large for a 8 bit unsigned integer' },
  },
  {
    name: 'address too large',
    files: at1000('lda $10000'),
    code: 'value-out-of-range',
    tass: { error: 'too large for a 16 bit unsigned integer' },
  },
  {
    name: 'two-character constant',
    files: at1000(".byte 'ab'"),
    code: 'bad-string',
    tass: { error: 'too large for a 8 bit unsigned integer' },
  },
  {
    name: 'empty character constant',
    files: at1000(".byte ''"),
    code: 'bad-string',
    tass: { bytes: '00' },
  },
  {
    name: 'empty .text',
    files: at1000('.text ""', '.byte 1'),
    code: 'bad-string',
    tass: { bytes: '01' },
  },
  {
    name: 'escape sequence in text',
    files: at1000('.text "{clr}"'),
    code: 'unencodable-character',
    tass: { bytes: '93' },
  },
  {
    name: 'tilde in text',
    files: at1000('.text "~"'),
    code: 'unencodable-character',
    tass: { error: "can't encode character '~'" },
  },
  {
    name: 'backslash in text',
    files: at1000('.text "\\\\"'),
    code: 'unencodable-character',
    tass: { error: "can't encode character '\\'" },
  },
  {
    name: 'encoding name in capitals',
    files: at1000('.enc "SCREEN"', '.text "a"'),
    code: 'unsupported-directive',
    tass: { bytes: '01' },
  },
  {
    name: 'the same file included twice',
    files: {
      'main.asm': lines('* = $1000', '.include "a.asm"', '.include "a.asm"'),
      'a.asm': lines('.byte 1'),
    },
    code: 'include-repeated',
    tass: { bytes: '01 01' },
  },
  {
    name: 'an included file that does not exist',
    files: { 'main.asm': lines('* = $1000', '.include "nope.asm"') },
    code: 'file-not-found',
    tass: { error: "can't open file 'nope.asm'" },
  },
  {
    name: 'an included file named in other capitals',
    files: {
      'main.asm': lines('* = $1000', '.include "Colours.asm"'),
      'colours.asm': lines('.byte 1'),
    },
    code: 'file-not-found',
    tass: { error: "can't open file 'Colours.asm'" },
  },
  {
    name: 'a file including itself',
    files: { 'main.asm': lines('* = $1000', '.byte 1', '.include "main.asm"') },
    code: 'include-cycle',
    tass: { error: 'file recursion' },
  },
];

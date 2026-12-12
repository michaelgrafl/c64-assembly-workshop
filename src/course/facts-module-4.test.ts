// Facts that the lessons of module 4 state about the 6502 and the C64, checked against the
// emulator, its ROMs and the assembler (ADR-0003). Each block names the lessons that rely on it.
// References the lessons cite: masswerk, 6502 instruction set
// (https://www.masswerk.at/6502/6502_instruction_set.html): "JSR will first push the high-byte of
// the return address [PC+2] onto the stack, then the low-byte", RTS "pull PC, PC+1 -> PC", PHP
// pushes "with the break flag and bit 5 set to 1", PLP pulls "with the break flag and bit 5
// ignored", the stack is page 1 ($0100-$01FF) and grows down, and (zp),Y is the word at
// (LL, LL+1) "incremented by Y with carry". C64-Wiki, Zeropage
// (https://www.c64-wiki.com/wiki/Zeropage): $0002 and $00FB-$00FE are "Unused".
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble } from '../assembler';
import {
  COLOUR_NAMES,
  DEFAULT_RUN,
  assembleProgram,
  type ProgramRunner,
  type RunOptions,
} from '../checks';
import { nodeRunner } from '../checks/runner-node';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

const lessonFile = (dir: string, file: string) =>
  readFileSync(new URL(`../../content/module-4/${dir}/${file}`, import.meta.url), 'utf8');

/** Run a whole program (starting with `* = $0810`) as the checks do. */
function runFile(source: string, options: Partial<RunOptions> = {}) {
  const program = assembleProgram({ 'main.asm': source }, 'main.asm', 0x0810);
  expect(program.diagnostics).toEqual([]);
  return runner.run(program.prg!, { ...DEFAULT_RUN, ...options });
}

/** Run lines of code placed at $0810. */
const run = (source: string, options: Partial<RunOptions> = {}) =>
  runFile(`* = $0810\n${source}\n`, options);

/** The screen as text: letters for screen codes 1-26, the character for $20-$3F, '#' otherwise. */
function screenRow(memory: Uint8Array, row: number): string {
  return [...memory.subarray(0x0400 + row * 40, 0x0428 + row * 40)]
    .map((c) =>
      c >= 1 && c <= 26
        ? String.fromCharCode(64 + c)
        : c >= 0x20 && c < 0x40
          ? String.fromCharCode(c)
          : '#',
    )
    .join('');
}

describe('subroutines (lesson 4.1)', () => {
  it('without its own rts, the main program runs on into print, which returns to BASIC', () => {
    const source = lessonFile('4.1-subroutines', 'print.asm').replace(
      '        rts             ; back to BASIC\n',
      '',
    );
    const r = runFile(source);
    expect(r.outcome).toBe('returned');
    // print runs a third time with what A held after the second call ($35: the digit 5).
    expect(screenRow(r.end.memory, 0).slice(0, 7)).toBe('198535 ');
  });
});

describe('the stack (lesson 4.2)', () => {
  it('a program starts with SP = $F6 and the SYS return address $E146 on top', () => {
    const r = run('tsx\nstx $c000\nrts');
    expect(r.end.memory[0xc000]).toBe(0xf6);
    expect([r.end.memory[0x01f7], r.end.memory[0x01f8]]).toEqual([0x46, 0xe1]);
    // After the final rts has pulled those two bytes, SP is two higher.
    expect(r.end.cpu.sp).toBe(0xf8);
  });

  it('jsr pushes the address of its last byte, high byte first; rts goes on one later', () => {
    // jsr sub at $0810-$0812; sub keeps SP and the two bytes above it.
    const r = run(
      [
        'jsr sub', // $0810
        'stx $c003', // $0813: rts comes back here
        'rts',
        'sub: tsx',
        'stx $c000',
        'lda $0101,x', // the top of the stack: the byte pushed last
        'sta $c001',
        'lda $0102,x', // the byte pushed first
        'sta $c002',
        'rts',
      ].join('\n'),
    );
    const m = r.end.memory;
    expect(m[0xc000]).toBe(0xf4); // two bytes below $F6
    expect([m[0xc001], m[0xc002]]).toEqual([0x12, 0x08]); // $0812, low byte on top
    expect([m[0x01f5], m[0x01f6]]).toEqual([0x12, 0x08]); // high byte in the higher cell
    expect(m[0xc003]).toBe(0xf4); // stx $c003 ran after the return (X kept from tsx)
    expect(r.outcome).toBe('returned');
  });

  it('the 4.2 Run: jsr print at $0814 pushes $0816; pha pushes into the next cell down', () => {
    const source = lessonFile('4.2-the-stack', 'stack.asm');
    expect(assemble({ 'a.asm': source }, 'a.asm').labels.print).toBe(0x081d);
    // Only the first call, and print notes SP on entry.
    const probe = source
      .replace(
        '        lda #$85        ; the next two digits\n        jsr print       ; show them too\n',
        '',
      )
      .replace(
        'print:  pha             ; keep the byte on the stack',
        'print:  tsx\n        stx $c000\n        ldx #0\n        pha',
      );
    expect(probe).not.toBe(source);
    const r = runFile(probe);
    expect(r.end.memory[0xc000]).toBe(0xf4);
    expect([r.end.memory[0x01f5], r.end.memory[0x01f6]]).toEqual([0x16, 0x08]);
  });

  it('pha takes 1 off SP, pla adds it back and sets N and Z', () => {
    const r = run(
      [
        'lda #$80',
        'pha',
        'tsx',
        'stx $c000',
        'lda #$00',
        'pla', // A = $80: N set, Z clear
        'php',
        'tsx',
        'stx $c001',
        'pla',
        'sta $c002', // the flags after pla
        'lda #$00',
        'pha',
        'lda #$ff',
        'pla', // A = $00: Z set, N clear
        'php',
        'pla',
        'sta $c003',
        'rts',
      ].join('\n'),
    );
    const m = r.end.memory;
    expect(m[0xc000]).toBe(0xf5);
    expect(m[0xc001]).toBe(0xf5); // pla took it back to $F6; php pushed one again
    expect([(m[0xc002]! >> 7) & 1, (m[0xc002]! >> 1) & 1]).toEqual([1, 0]);
    expect([(m[0xc003]! >> 7) & 1, (m[0xc003]! >> 1) & 1]).toEqual([0, 1]);
  });

  it('php pushes the flags with bits 4 and 5 set; plp restores C and ignores bits 4 and 5', () => {
    const r = run(
      [
        'sec',
        'php',
        'pla',
        'sta $c000', // C set: $31
        'clc',
        'php',
        'pla',
        'sta $c001', // C clear: $30
        'lda #$01',
        'pha',
        'plp', // C from bit 0
        'lda #$00',
        'rol', // A = C
        'sta $c002',
        'lda #$00',
        'pha',
        'plp', // all flags clear, bits 4 and 5 not stored
        'php',
        'pla',
        'sta $c003', // pushed again with bits 4 and 5 set
        'rts',
      ].join('\n'),
    );
    const m = r.end.memory;
    expect([m[0xc000], m[0xc001], m[0xc002], m[0xc003]]).toEqual([0x31, 0x30, 0x01, 0x30]);
  });

  it('php / jsr print / plp keeps C, which print changes with lsr', () => {
    const print = lessonFile('4.2-the-stack', 'stack.asm').split('; print:')[1]!;
    const body = (keep: boolean) =>
      run(
        [
          'ldx #0',
          'sec',
          ...(keep ? ['php'] : []),
          'lda #$12', // lsr of an even nibble clears C
          'jsr print',
          ...(keep ? ['plp'] : []),
          'lda #0',
          'rol',
          'sta $c000',
          'rts',
          `; print:${print}`,
        ].join('\n'),
      ).end.memory[0xc000];
    expect(body(false)).toBe(0);
    expect(body(true)).toBe(1);
  });

  it('the 4.2 Make: the rts on the path without pla jumps to $1B0D, a brk, and BASIC starts over', () => {
    const digits = lessonFile('4.2-the-stack', 'digits.asm');
    // The second jsr digit is at $0819-$081B: pha pushes 12 ($0C) on top of $08 $1B.
    const prg = assemble({ 'a.asm': digits }, 'a.asm');
    expect(prg.diagnostics).toEqual([]);
    expect(prg.labels.digit).toBeDefined();
    const r = runFile(digits);
    expect(r.outcome).toBe('timeout'); // never returns to SYS
    expect(r.start![0x1b0d]).toBe(0x00); // memory there holds 0 ...
    expect([...assemble({ 'b.asm': '* = $1000\nbrk\n' }, 'b.asm').prg!.slice(2)]).toEqual([0x00]); // ... the opcode of brk
    expect(screenRow(r.end.memory, 0).trim()).toBe(''); // the screen was wiped
    expect(screenRow(r.end.memory, 1).trim()).toBe('READY.');
    // Fixed: 3?7, and it returns.
    const fixed = runFile(lessonFile('4.2-the-stack', 'digits-solution.asm'));
    expect(fixed.outcome).toBe('returned');
    expect(screenRow(fixed.end.memory, 0).slice(0, 3)).toBe('3?7');
  });
});

describe('pointers (lesson 4.3)', () => {
  it('(zp),y adds Y to the 16-bit pointer with the carry: $04F0 + $20 = $0510', () => {
    const r = run(
      [
        'lda #$f0',
        'sta $fb',
        'lda #$04',
        'sta $fc',
        'ldy #$20',
        'lda #$51',
        'sta ($fb),y',
        'rts',
      ].join('\n'),
    );
    expect(r.end.memory[0x0510]).toBe(0x51);
    expect(r.end.memory[0x0410]).toBe(0x20); // not in page $04
    expect([r.end.memory[0xfb], r.end.memory[0xfc]]).toEqual([0xf0, 0x04]); // pointer unchanged
  });

  it('$FB = $00, $FC = $05, Y = 3 writes $0503 (review question)', () => {
    const r = run(
      [
        'lda #$00',
        'sta $fb',
        'lda #$05',
        'sta $fc',
        'ldy #3',
        'lda #$51',
        'sta ($fb),y',
        'rts',
      ].join('\n'),
    );
    expect(r.end.memory[0x0503]).toBe(0x51);
  });

  it('a pointer at $FF takes its high byte from $00, not $0100 (zero page wraps)', () => {
    // $00 is the 6510's data direction register, $2F after boot; only read here.
    const r = run(
      [
        'lda #$00',
        'sta $ff',
        'lda #$ab',
        'sta $2f05',
        'ldy #5',
        'lda ($ff),y',
        'sta $c000',
        'lda $00',
        'sta $c001',
        'rts',
      ].join('\n'),
    );
    expect(r.end.memory[0xc001]).toBe(0x2f);
    expect(r.end.memory[0xc000]).toBe(0xab);
  });
});

describe('tables of addresses (lesson 4.4)', () => {
  const ROWS = Array.from({ length: 25 }, (_, r) => 0x0400 + r * 40);

  it('< and > give the low and high byte', () => {
    const r = assemble({ 'a.asm': '* = $c000\n.byte <$05e0, >$05e0\n' }, 'a.asm');
    expect([...r.prg!.slice(2)]).toEqual([0xe0, 0x05]);
  });

  it('the rowlo/rowhi tables of the lessons hold $0400 + row × 40', () => {
    for (const [dir, file] of [
      ['4.4-tables-of-addresses', 'table.asm'],
      ['4.5-plot-and-a-playfield', 'playfield-solution.asm'],
    ] as const) {
      const r = assemble({ 'a.asm': lessonFile(dir, file) }, 'a.asm');
      expect(r.diagnostics).toEqual([]);
      const read = (addr: number) => {
        const seg = r.segments.find((s) => addr >= s.start && addr < s.start + s.bytes.length)!;
        return seg.bytes[addr - seg.start]!;
      };
      const lo = r.labels!.rowlo!;
      const hi = r.labels!.rowhi!;
      for (let row = 0; row < 25; row++) {
        expect(read(lo + row) | (read(hi + row) << 8), `${file} row ${row}`).toBe(ROWS[row]);
      }
    }
  });

  it('colour RAM is $D400 above the screen: high byte + $D4, same low byte', () => {
    // A store through the pointer after adding $D4 colours the cell of the screen store.
    const r = run(
      [
        'lda #$e0',
        'sta $fb',
        'lda #$05',
        'sta $fc',
        'ldy #12',
        'lda #$51',
        'sta ($fb),y', // $05EC: row 12, column 12
        'lda $fc',
        'clc',
        'adc #$d4',
        'sta $fc',
        'lda #7',
        'sta ($fb),y', // $D9EC
        'rts',
      ].join('\n'),
    );
    expect(r.end.memory[0x05ec]).toBe(0x51);
    expect(r.end.memory[0xd9ec]! & 0x0f).toBe(7);
    expect(0x05f4 + 0xd400).toBe(0xd9f4);
  });
});

describe('plot and clear (lesson 4.5)', () => {
  const solution = lessonFile('4.5-plot-and-a-playfield', 'playfield-solution.asm');
  const routines = solution.slice(solution.indexOf('; clear:'));

  it('$02 and $FB-$FE keep their values while the KERNAL interrupt runs for 100 frames', () => {
    const r = run(
      ['lda #$5a', 'sta $02', 'sta $fb', 'sta $fc', 'sta $fd', 'sta $fe', 'loop: jmp loop'].join(
        '\n',
      ),
      { stop: 'frames', frames: 100 },
    );
    expect([0x02, 0xfb, 0xfc, 0xfd, 0xfe].map((a) => r.end.memory[a])).toEqual([
      0x5a, 0x5a, 0x5a, 0x5a, 0x5a,
    ]);
  });

  it('plot gives A, X and Y back and draws the character and colour at (X, Y)', () => {
    for (const [a, x, y, colour] of [
      [0xa0, 0, 0, 15],
      [0x51, 39, 24, 1],
      [0x01, 17, 9, 7],
    ] as const) {
      const r = runFile(
        `* = $0810\nlda #${colour}\nsta $02\nlda #${a}\nldx #${x}\nldy #${y}\njsr plot\n` +
          `sta $c000\nstx $c001\nsty $c002\nrts\n${routines}`,
      );
      const m = r.end.memory;
      expect([m[0xc000], m[0xc001], m[0xc002]]).toEqual([a, x, y]);
      expect(m[0x0400 + y * 40 + x]).toBe(a);
      expect(m[0xd800 + y * 40 + x]! & 0x0f).toBe(colour);
    }
  });

  it('clear fills $0400-$07E7 with spaces and nothing past it; inx wraps $FF to 0 with Z set', () => {
    const r = runFile(
      `* = $0810\nlda #$51\nsta $03ff\nsta $07e8\nldx #0\nfill: sta $0400,x\nsta $0500,x\n` +
        `sta $0600,x\nsta $0700,x\ninx\nbne fill\njsr clear\nldx #$ff\ninx\nphp\npla\nsta $c000\n` +
        `stx $c001\nrts\n${routines}`,
    );
    const m = r.end.memory;
    expect([...m.subarray(0x0400, 0x07e8)].every((c) => c === 0x20)).toBe(true);
    expect([m[0x03ff], m[0x07e8]]).toEqual([0x51, 0x51]);
    expect(m[0xc001]).toBe(0);
    expect((m[0xc000]! >> 1) & 1).toBe(1);
  });

  it('light grey is colour 15 and white is 1 (as the checks name them)', () => {
    expect([COLOUR_NAMES[15], COLOUR_NAMES[1]]).toEqual(['light grey', 'white']);
  });
});

// Facts that the lessons of module 3 state about the 6502 and the C64, checked against the
// emulator, its ROMs and the assembler (ADR-0003). Each block names the lessons that rely on it.
// Decimal-mode behaviour follows the NMOS 6502 (the C64's 6510); reference: Bruce Clark,
// "Decimal Mode", http://www.6502.org/tutorials/decimal_mode.html, sections 3.2, 3.2.2 and 5.
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble } from '../assembler';
import { DEFAULT_RUN, assembleProgram, type ProgramRunner, type RunOptions } from '../checks';
import { nodeRunner } from '../checks/runner-node';
import { createMachine, type Machine } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { KEYD, NDX, bootToReady, launch, launchPlan } from '../runtime/launch';

let runner: ProgramRunner;
beforeAll(async () => {
  runner = await nodeRunner();
});

/** Run a program as the checks do and return the run record. */
function run(source: string, options: Partial<RunOptions> = {}) {
  const program = assembleProgram({ 'main.asm': `* = $0810\n${source}\n` }, 'main.asm', 0x0810);
  expect(program.diagnostics).toEqual([]);
  return runner.run(program.prg!, { ...DEFAULT_RUN, ...options });
}

interface Flags {
  n: number;
  d: number;
  z: number;
  c: number;
}

/** A and the flags after running the lines, then rts. */
function after(...lines: string[]): { a: number; x: number } & Flags {
  const cpu = run([...lines, 'rts'].join('\n')).end.cpu;
  const p = cpu.flags;
  return { a: cpu.a, x: cpu.x, n: (p >> 7) & 1, d: (p >> 3) & 1, z: (p >> 1) & 1, c: p & 1 };
}

const carry = (c: number) => (c ? 'sec' : 'clc');

describe('adc (lessons 3.1, 3.3)', () => {
  // [A, operand, C before, A after, C after]
  const TABLE: [number, number, number, number, number][] = [
    [0xf0, 0x0f, 0, 0xff, 0],
    [0xf0, 0x20, 0, 0x10, 1],
    [0xf0, 0x0f, 1, 0x00, 1],
    [0x10, 0x05, 1, 0x16, 0],
    [0xff, 0x01, 0, 0x00, 1],
  ];
  it.each(TABLE)('$%s + $%s + C %i', (a, operand, c, result, cAfter) => {
    const r = after(`lda #${a}`, carry(c), `adc #${operand}`);
    expect(r).toMatchObject({ a: result, c: cAfter, z: result === 0 ? 1 : 0 });
    expect(r.n).toBe(result >> 7);
  });

  it('the 3.1 counters: a forgotten clc adds the carry of the add before it', () => {
    const counters = (fix: boolean) =>
      run(
        [
          'lda #$fe',
          'sta $fb',
          'lda #$10',
          'sta $fc',
          'lda $fb',
          'clc',
          'adc #3',
          'sta $fb',
          'lda $fc',
          ...(fix ? ['clc'] : []),
          'adc #2',
          'sta $fc',
          'rts',
        ].join('\n'),
      ).end.memory;
    expect([counters(false)[0xfb], counters(false)[0xfc]]).toEqual([0x01, 0x13]);
    expect([counters(true)[0xfb], counters(true)[0xfc]]).toEqual([0x01, 0x12]);
  });
});

describe('sbc and compare (lesson 3.2)', () => {
  // [A, operand, C before, A after, C after]
  const TABLE: [number, number, number, number, number][] = [
    [7, 5, 1, 2, 1],
    [5, 5, 1, 0, 1],
    [5, 7, 1, 0xfe, 0],
    [7, 5, 0, 1, 1],
  ];
  it.each(TABLE)('%i - %i with C %i', (a, operand, c, result, cAfter) => {
    const r = after(`lda #${a}`, carry(c), `sbc #${operand}`);
    expect(r).toMatchObject({ a: result, c: cAfter, z: result === 0 ? 1 : 0 });
    expect(r.n).toBe(result >> 7);
  });

  it('cmp sets N, Z and C like sec + sbc, ignores the C it finds, and keeps A', () => {
    for (const a of [0x00, 0x39, 0x3a, 0x3b, 0xff]) {
      const sub = after(`lda #${a}`, 'sec', 'sbc #$3a');
      for (const c of [0, 1]) {
        const cmp = after(`lda #${a}`, carry(c), 'cmp #$3a');
        expect(cmp.a).toBe(a);
        expect({ n: cmp.n, z: cmp.z, c: cmp.c }).toEqual({ n: sub.n, z: sub.z, c: sub.c });
      }
    }
  });

  it('sta, inx and dex leave C alone', () => {
    for (const c of [0, 1]) {
      expect(after('lda #$ff', 'ldx #$ff', carry(c), 'sta $c000', 'inx', 'dex').c).toBe(c);
      expect(after('ldx #$00', carry(c), 'inx').c).toBe(c);
    }
  });

  it('100 = 14 × 7 + 2 by repeated subtraction (the 3.2 Make)', () => {
    const r = run(
      [
        'ldx #0',
        'lda #100',
        'loop: sta $c000',
        'sec',
        'sbc #7',
        'inx',
        'bcs loop',
        'dex',
        'rts',
      ].join('\n'),
    );
    expect([r.end.cpu.x, r.end.memory[0xc000]]).toEqual([14, 2]);
  });
});

describe('16-bit add and subtract (lesson 3.3)', () => {
  const sum16 = (lines: string[]) => {
    const m = run([...lines, 'rts'].join('\n')).end.memory;
    return m[0xfb]! | (m[0xfc]! << 8);
  };
  const set = (v: number) => [`lda #${v & 0xff}`, 'sta $fb', `lda #${v >> 8}`, 'sta $fc'];

  it('$04F0 + $0028 = $0518 and $0518 - $0028 = $04F0, low byte first', () => {
    const add = ['clc', 'lda $fb', 'adc #$28', 'sta $fb', 'lda $fc', 'adc #$00', 'sta $fc'];
    const sub = ['sec', 'lda $fb', 'sbc #$28', 'sta $fb', 'lda $fc', 'sbc #$00', 'sta $fc'];
    expect(sum16([...set(0x04f0), ...add])).toBe(0x0518);
    expect(sum16([...set(0x0518), ...sub])).toBe(0x04f0);
    // The low subtraction borrows: $18 - $28 = $F0 with C clear.
    expect(after('lda #$18', 'sec', 'sbc #$28')).toMatchObject({ a: 0xf0, c: 0 });
  });

  it('a clc between the two adds loses the carry', () => {
    const lost = ['clc', 'lda $fb', 'adc #$28', 'sta $fb', 'clc', 'lda $fc', 'adc #$00', 'sta $fc'];
    expect(sum16([...set(0x04f0), ...lost])).toBe(0x0418);
  });
});

describe('and, ora, eor (lesson 3.4)', () => {
  it('combine A with the mask bit by bit', () => {
    expect(after('lda #%10101100', 'and #$0f').a).toBe(0b00001100);
    expect(after('lda #%10101100', 'ora #$0f').a).toBe(0b10101111);
    expect(after('lda #%10101100', 'eor #$0f').a).toBe(0b10100011);
    expect(after('lda #$d7', 'and #$0f').a).toBe(0x07);
    expect(after('lda #$01', 'ora #$80').a).toBe(0x81);
    expect(after('lda #$81', 'eor #$80').a).toBe(0x01);
    expect(after('lda #$81', 'and #$7f').a).toBe(0x01);
  });

  it('set Z and N from the result', () => {
    expect(after('lda #$f0', 'and #$0f')).toMatchObject({ a: 0, z: 1, n: 0 });
    expect(after('lda #$01', 'ora #$80')).toMatchObject({ z: 0, n: 1 });
  });

  it('lda $d020 then and #$0f gives the border colour, $0E', () => {
    expect(after('lda $d020').a).toBe(0xfe);
    expect(after('lda $d020', 'and #$0f').a).toBe(0x0e);
  });

  it('row 1 holds the BASIC banner when a program starts, so the 3.4 Make reverses it', () => {
    const start = run('rts').start!;
    const banner = '    **** COMMODORE 64 BASIC V2 ****     ';
    const codes = [...banner].map((ch) =>
      ch >= 'A' && ch <= 'Z' ? ch.charCodeAt(0) - 64 : ch.charCodeAt(0),
    );
    expect([...start.subarray(0x0428, 0x0450)]).toEqual(codes);
  });
});

describe('shifts (lesson 3.5)', () => {
  it('asl doubles and drops bit 7 into C; lsr halves and drops bit 0 into C', () => {
    expect(after('lda #21', 'asl')).toMatchObject({ a: 42, c: 0 });
    expect(after('lda #21', 'asl', 'asl', 'asl')).toMatchObject({ a: 168, c: 0 });
    expect(after('lda #$a8', 'lsr')).toMatchObject({ a: 0x54, c: 0 });
    expect(after('lda #7', 'lsr')).toMatchObject({ a: 3, c: 1 });
    expect(after('lda #$81', 'sec', 'asl')).toMatchObject({ a: 0x02, c: 1 });
    expect(after('lda #$81', 'sec', 'lsr')).toMatchObject({ a: 0x40, c: 1 });
    expect(after('lda #25', 'asl', 'asl', 'asl').a).toBe(200);
    expect(after('lda #$a8', 'lsr', 'lsr', 'lsr', 'lsr').a).toBe(0x0a);
  });

  it('rol and ror put the old C into the empty bit', () => {
    expect(after('lda #$81', 'sec', 'rol')).toMatchObject({ a: 0x03, c: 1 });
    expect(after('lda #$81', 'clc', 'rol')).toMatchObject({ a: 0x02, c: 1 });
    expect(after('lda #$81', 'sec', 'ror')).toMatchObject({ a: 0xc0, c: 1 });
    expect(after('lda #$02', 'clc', 'ror')).toMatchObject({ a: 0x01, c: 0 });
  });

  it('shift on memory too, set Z and N, and asl $fb / rol $fc shift 16 bits', () => {
    const m = run('lda #$88\nsta $fb\nlda #0\nsta $fc\nasl $fb\nrol $fc\nasl $fb\nrol $fc\nrts').end
      .memory;
    expect(m[0xfb]! | (m[0xfc]! << 8)).toBe(17 * 32);
    expect(after('lda #$80', 'asl')).toMatchObject({ a: 0, z: 1, c: 1 });
    expect(after('lda #$40', 'asl')).toMatchObject({ n: 1, z: 0 });
  });
});

describe('decimal mode (lesson 3.6)', () => {
  // [A, operand, A after, C after], all with C clear before
  const TABLE: [number, number, number, number][] = [
    [0x19, 0x05, 0x24, 0],
    [0x09, 0x01, 0x10, 0],
    [0x99, 0x01, 0x00, 1],
    [0x19, 0x15, 0x34, 0],
  ];
  it.each(TABLE)('$%s + $%s in decimal mode', (a, operand, result, cAfter) => {
    expect(after(`lda #${a}`, 'sed', 'clc', `adc #${operand}`, 'cld')).toMatchObject({
      a: result,
      c: cAfter,
    });
  });

  it('without sed the same add is binary: $19 + $05 = $1E', () => {
    expect(after('lda #$19', 'clc', 'adc #$05').a).toBe(0x1e);
  });

  it('sbc counts in decimal too', () => {
    expect(after('lda #$10', 'sed', 'sec', 'sbc #$01', 'cld')).toMatchObject({ a: 0x09, c: 1 });
    expect(after('lda #$00', 'sed', 'sec', 'sbc #$01', 'cld')).toMatchObject({ a: 0x99, c: 0 });
  });

  it('Z comes from the binary sum on the NMOS 6502: $99 + $01 gives A = 0 with Z clear', () => {
    expect(after('lda #$99', 'sed', 'clc', 'adc #$01')).toMatchObject({ a: 0, z: 0, c: 1, d: 1 });
  });

  it('#15 is $0F, not BCD, and the score comes out wrong', () => {
    const a = after('lda #$19', 'sed', 'clc', 'adc #15', 'cld').a;
    expect(a).not.toBe(0x34);
    expect(a & 0x0f).toBeGreaterThan(9); // not a decimal digit in the low nibble
  });

  it('inx and cmp stay binary in decimal mode', () => {
    expect(after('ldx #$19', 'sed', 'inx', 'cld').x).toBe(0x1a);
    expect(after('lda #$19', 'sta $fb', 'sed', 'inc $fb', 'cld', 'lda $fb').a).toBe(0x1a);
    expect(after('lda #$10', 'sed', 'cmp #$09', 'cld')).toMatchObject({ a: 0x10, c: 1, z: 0 });
  });

  it('D stays set after the program returns, while BASIC waits for a key', () => {
    const p = run('sed\nrts', { stop: 'frames', frames: 100 }).end.cpu.flags;
    expect((p >> 3) & 1).toBe(1);
  });

  it('the 3.6 project adds 250 to 009985 and shows 010235', () => {
    const r = run(
      [
        'lda #$85',
        'sta $fb',
        'lda #$99',
        'sta $fc',
        'lda #$00',
        'sta $fd',
        'sed',
        'clc',
        'lda $fb',
        'adc #$50',
        'sta $fb',
        'lda $fc',
        'adc #$02',
        'sta $fc',
        'lda $fd',
        'adc #$00',
        'sta $fd',
        'cld',
        'rts',
      ].join('\n'),
    );
    expect([...r.end.memory.subarray(0xfb, 0xfe)]).toEqual([0x35, 0x02, 0x01]);
  });
});

describe('BASIC after a program that leaves decimal mode on (lesson 3.6)', () => {
  let m: Machine;
  let boot: Uint8Array;
  beforeAll(async () => {
    m = await createMachine(await loadRoms());
    bootToReady(m);
    boot = m.snapshot();
  });

  /** Run the program, then type a BASIC line; return the screen as text, one string per row. */
  function thenType(source: string, line: string): string[] {
    m.restore(boot);
    const result = assemble({ 'a.asm': `* = $0810\n${source}\n` }, 'a.asm');
    launch(m, result.prg!, launchPlan(result)!);
    m.runFrames(20);
    const keys = [...line].map((ch) => ch.charCodeAt(0)).concat(13); // PETSCII = ASCII here
    m.write(KEYD, Uint8Array.from(keys));
    m.write(NDX, Uint8Array.of(keys.length));
    m.runFrames(100);
    const screen = m.readRam(0x0400, 1000);
    const rows: string[] = [];
    for (let r = 0; r < 25; r++) {
      const text = [...screen.subarray(r * 40, r * 40 + 40)]
        .map((c) => (c >= 1 && c <= 26 ? String.fromCharCode(64 + c) : String.fromCharCode(c)))
        .join('');
      rows.push(text.trimEnd());
    }
    return rows;
  }

  it('PRINT 9+1 answers 10 after cld, and ?OVERFLOW  ERROR with D still set', () => {
    expect(thenType('rts', '?9+1')).toContain(' 10');
    const broken = thenType('sed\nrts', '?9+1');
    expect(broken).toContain('?OVERFLOW  ERROR');
    expect(broken).not.toContain(' 10');
  });

  it('BASIC prints the digits 0 to 9 as screen codes $30 to $39', () => {
    // The keyboard buffer holds 10 keys, so two lines.
    expect(thenType('rts', '?12345')).toContain(' 12345');
    expect(thenType('rts', '?67890')).toContain(' 67890');
  });
});

describe('the assembler (lesson 3.6)', () => {
  it('assembles lda $fa,x as zero page with X: 2 bytes, opcode $B5', () => {
    const r = assemble({ 'a.asm': '* = $0810\nlda $fa,x\n' }, 'a.asm');
    expect(r.diagnostics).toEqual([]);
    expect([...r.prg!.slice(2)]).toEqual([0xb5, 0xfa]);
  });
});

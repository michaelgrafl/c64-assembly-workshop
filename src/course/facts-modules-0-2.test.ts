// Facts that the lessons of modules 0 to 2 state about the C64 and the 6502, checked against the
// emulator, its ROMs and the assembler (ADR-0003). Each block names the lessons that rely on it.
import { beforeAll, describe, expect, it } from 'vitest';
import { assemble } from '../assembler';
import { DEFAULT_RUN, assembleProgram, type ProgramRunner, type RunOptions } from '../checks';
import { nodeRunner } from '../checks/runner-node';
import { loadRoms } from '../emulator/roms-node';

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

function flags(p: number): { n: number; z: number; c: number } {
  return { n: (p >> 7) & 1, z: (p >> 1) & 1, c: p & 1 };
}

/** The glyph of a screen code as one string of 8 rows, "#" for a set pixel. */
async function glyph(code: number): Promise<string> {
  const { chargen } = await loadRoms();
  return [...chargen.subarray(code * 8, code * 8 + 8)]
    .map((b) => b.toString(2).padStart(8, '0').replace(/0/g, '.').replace(/1/g, '#'))
    .join(' ');
}

describe('screen codes (lessons 1.3, 1.4, 2.1, 2.2, 2.5, 2.6)', () => {
  // Glyphs as read from the character ROM (upper case / graphics set), row by row.
  const GLYPHS: [string, number, string][] = [
    ['A', 0x01, '...##... ..####.. .##..##. .######. .##..##. .##..##. .##..##. ........'],
    ['H', 0x08, '.##..##. .##..##. .##..##. .######. .##..##. .##..##. .##..##. ........'],
    ['I', 0x09, '..####.. ...##... ...##... ...##... ...##... ...##... ..####.. ........'],
    ['O', 0x0f, '..####.. .##..##. .##..##. .##..##. .##..##. .##..##. ..####.. ........'],
    ['Y', 0x19, '.##..##. .##..##. .##..##. ..####.. ...##... ...##... ...##... ........'],
    ['Z', 0x1a, '.######. .....##. ....##.. ...##... ..##.... .##..... .######. ........'],
    ['!', 0x21, '...##... ...##... ...##... ...##... ........ ........ ...##... ........'],
    ['%', 0x25, '.##...#. .##..##. ....##.. ...##... ..##.... .##..##. .#...##. ........'],
    ['*', 0x2a, '........ .##..##. ..####.. ######## ..####.. .##..##. ........ ........'],
    ['0', 0x30, '..####.. .##..##. .##.###. .###.##. .##..##. .##..##. ..####.. ........'],
    ['5', 0x35, '.######. .##..... .#####.. .....##. .....##. .##..##. ..####.. ........'],
    ['9', 0x39, '..####.. .##..##. .##..##. ..#####. .....##. .##..##. ..####.. ........'],
  ];
  it.each(GLYPHS)('%s is screen code %i', async (_, code, rows) => {
    expect(await glyph(code)).toBe(rows);
  });

  it('space is $20 and $A0 is a solid block', async () => {
    expect(await glyph(0x20)).toBe(Array(8).fill('........').join(' '));
    expect(await glyph(0xa0)).toBe(Array(8).fill('########').join(' '));
  });

  it('screen codes $81-$FF are $01-$7F reversed', async () => {
    // $80 is the one exception: the ROM's reversed @ differs from @ in one row.
    const { chargen } = await loadRoms();
    for (let i = 8; i < 128 * 8; i++) expect(chargen[i + 128 * 8]).toBe(~chargen[i]! & 0xff);
  });
});

describe('the machine when a program starts (lessons 0.3, 1.2, 1.3, 1.4, 2.1)', () => {
  it('has a light blue border, a blue background and every character light blue', () => {
    const start = run('rts').start!;
    expect(start[0xd020]! & 0x0f).toBe(14);
    expect(start[0xd021]! & 0x0f).toBe(6);
    expect(start[0xd020]).toBe(0xfe); // the unused upper bits read as 1s (lesson 0.3)
    for (let i = 0; i < 1000; i++) expect(start[0xd800 + i]! & 0x0f).toBe(14);
    expect(start[0xd800]).toBe(0xfe); // colour RAM's upper bits are not stored: they read as 1s (1.4, T-012)
  });

  it('has empty rows 0 and 12, and 0 at $0002', () => {
    const start = run('rts').start!;
    expect([...start.subarray(0x0400, 0x0428)].every((b) => b === 0x20)).toBe(true);
    expect([...start.subarray(0x05e0, 0x0608)].every((b) => b === 0x20)).toBe(true);
    expect(start[0x0002]).toBe(0);
  });

  it('starts with A, X and Y at 0, so a starter with only rts leaves them at 0', () => {
    const r = run('rts');
    expect([r.end.cpu.a, r.end.cpu.x, r.end.cpu.y]).toEqual([0, 0, 0]);
  });
});

describe('after the program returns (lessons 0.3, 2.6)', () => {
  it('the border keeps its colour while BASIC prints READY.', () => {
    const r = run('lda #$00\nsta $d020\nrts', { stop: 'frames', frames: 50 });
    expect(r.end.memory[0xd020]! & 0x0f).toBe(0);
  });

  it('READY. is printed over a screen full of blocks, and the other blocks stay', () => {
    const r = run(
      [
        'ldx #0',
        'loop: lda #$a0',
        'sta $0400,x',
        'sta $04c8,x',
        'sta $0590,x',
        'sta $0658,x',
        'sta $0720,x',
        'inx',
        'cpx #200',
        'bne loop',
        'rts',
      ].join('\n'),
      { stop: 'frames', frames: 50 },
    );
    const screen = [...r.end.memory.subarray(0x0400, 0x07e8)];
    const ready = [18, 5, 1, 4, 25, 46]; // READY. in screen codes
    expect(screen.some((_, i) => ready.every((c, j) => screen[i + j] === c))).toBe(true);
    expect(screen.filter((b) => b === 0xa0).length).toBeGreaterThan(900);
  });
});

describe('flags (lessons 2.1, 2.2, 2.4, 2.5)', () => {
  it('loads set Z and N, and stores change no flag', () => {
    expect(flags(run('lda #$00\nsta $c000\nrts').end.cpu.flags)).toMatchObject({ z: 1, n: 0 });
    expect(flags(run('lda #$80\nsta $c000\nrts').end.cpu.flags)).toMatchObject({ z: 0, n: 1 });
  });

  it('inc wraps $FF to $00 and sets Z; dex wraps $00 to $FF and sets N', () => {
    const r = run('lda #$ff\nsta $fb\ninc $fb\nrts');
    expect(r.end.memory[0xfb]).toBe(0);
    expect(flags(r.end.cpu.flags).z).toBe(1);
    const d = run('ldx #$00\ndex\nrts');
    expect(d.end.cpu.x).toBe(0xff);
    expect(flags(d.end.cpu.flags)).toMatchObject({ n: 1, z: 0 });
  });

  it('cpx: less clears Z and C, equal sets both, greater sets only C; X keeps its value', () => {
    const cmp = (x: number) => run(`ldx #${x}\ncpx #$3a\nrts`).end.cpu;
    expect(flags(cmp(0x39).flags)).toMatchObject({ z: 0, c: 0, n: 1 });
    expect(flags(cmp(0x3a).flags)).toMatchObject({ z: 1, c: 1 });
    expect(flags(cmp(0x3b).flags)).toMatchObject({ z: 0, c: 1 });
    expect(cmp(0x39).x).toBe(0x39);
  });

  it('a transfer copies and leaves the source alone', () => {
    const r = run('lda #$02\nldx #$07\ntax\nrts').end.cpu;
    expect([r.a, r.x]).toEqual([2, 2]);
  });
});

describe('the assembler (lessons 0.2, 1.2)', () => {
  const assembled = (source: string) => assemble({ 'a.asm': `* = $0810\n${source}\n` }, 'a.asm');
  const codes = (source: string) => assembled(source).diagnostics.map((d) => d.code);
  const size = (source: string) => assembled(source).listing.find((l) => l.mnemonic)!.bytes.length;

  it('warns about lda 2 but not about lda $02, and rejects sta #', () => {
    expect(codes('lda 2')).toEqual(['missing-hash']);
    expect(codes('lda $02')).toEqual([]);
    expect(codes('sta #$05')).toEqual(['bad-addressing-mode']);
  });

  it('makes zero-page and immediate instructions 2 bytes and absolute ones 3', () => {
    expect([size('lda $fb'), size('lda $c000'), size('lda #$05')]).toEqual([2, 3, 2]);
  });

  it('stores an address low byte first', () => {
    expect(assembled('sta $d020').prg!.slice(2)).toEqual(new Uint8Array([0x8d, 0x20, 0xd0]));
  });
});

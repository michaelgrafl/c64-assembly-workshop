// T-078: every official opcode run in the emulator against the reference table in timing.ts
// (masswerk.at "6502 Instruction Set"): its cycles, including the page-crossing and branch-taken
// cases, and which flags it can change.
//
// Each run: a stopped machine (KERNAL interrupts off, screen blanked so the VIC-II steals no
// cycles) jumps to a short setup that loads S, P, A, X and Y, then runs the instruction under test
// once with step(). The run is repeated for a grid of register and memory values (all of VALUES
// in an instruction's first mode, FEW_VALUES in the others) and for four
// patterns of the flags before it (FLAG_PATTERNS). Per opcode the test requires:
// - cycles = base, +1 for a page crossing (`page`), +1/+2 for a branch taken to the same/another
//   page (`branch`); indexed modes without `page` are run crossing a page too and must not slow down;
// - a flag the table leaves alone is the same after every run;
// - `set`/`clear` flags are 1/0 after every run, `bit7`/`bit6` copy the byte read, `stack` pulls
//   N V D I Z C from the byte on the stack;
// - a `result`, `bit7`, `bit6` or `stack` flag was seen going both from 0 to 1 and from 1 to 0.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { MODE_SIZE, OPCODES, type Mnemonic, type Mode } from '../assembler';
import { createMachine, type Machine } from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { bootToReady, queueCommand } from '../runtime/launch';
import { TIMING, type FlagName } from './timing';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const FLAG_BITS: Record<FlagName, number> = {
  n: 0x80,
  v: 0x40,
  d: 0x08,
  i: 0x04,
  z: 0x02,
  c: 0x01,
};
/** N V D I Z C: the bits that exist in the register (B and bit 5 only exist on the stack). */
const REAL = 0xcf;

// The trampoline: SEI, all CIA 1 interrupts off and acknowledged, screen off (DEN = 0, no bad
// lines), wait over a frame for that to take effect, then JMP ($00FE) to the code of a run.
const TRAMPOLINE = 0xc000;
const JUMP = 0xc016;
// prettier-ignore
const TRAMPOLINE_CODE = [
  0x78,             // c000 sei
  0xa9, 0x7f,       // c001 lda #$7f
  0x8d, 0x0d, 0xdc, // c003 sta $dc0d
  0xad, 0x0d, 0xdc, // c006 lda $dc0d
  0xa9, 0x0b,       // c009 lda #$0b
  0x8d, 0x11, 0xd0, // c00b sta $d011
  0xa0, 0x14,       // c00e ldy #20    ; 20 x 256 x 5 cycles: more than a frame
  0xca,             // c010 dex
  0xd0, 0xfd,       // c011 bne $c010
  0x88,             // c013 dey
  0xd0, 0xfa,       // c014 bne $c010
  0x6c, 0xfe, 0x00, // c016 jmp ($00fe)
];

let machine: Machine;
let stopped: Uint8Array;

beforeAll(async () => {
  machine = await createMachine(await loadRoms());
  bootToReady(machine);
  machine.loadPrg(Uint8Array.from([TRAMPOLINE & 0xff, TRAMPOLINE >> 8, ...TRAMPOLINE_CODE]));
  machine.setBreakpoints([JUMP]);
  queueCommand(machine, 'SYS 49152\r');
  let reason = machine.runFrames(10);
  for (let i = 0; i < 10 && reason !== 'breakpoint'; i++) reason = machine.runFrames(10);
  expect(reason).toBe('breakpoint');
  expect(machine.cpu().pc).toBe(JUMP);
  machine.setBreakpoints([]);
  stopped = machine.snapshot();
});

const VALUES = [0x00, 0x01, 0x40, 0x7f, 0x80, 0xff];
/** For the other modes of an instruction: the flags were already seen changing in its first mode. */
const FEW_VALUES = [0x00, 0x7f, 0x80, 0xff];
const INDEX = 0x20;
const ZP = 0x30;
const PTR_INDY = 0x22;
const DATA = 0xc380;
const CROSS = 0xc3f0; // + INDEX = $C410, on the next page
const JUMP_TARGET = 0xc300;
const STACK = 0xf0;

/** Which register holds the instruction's own input value (besides the memory byte). */
function inputRegister(m: Mnemonic): 'a' | 'x' | 'y' | 's' | null {
  if (['cpx', 'inx', 'dex', 'txa', 'txs', 'stx'].includes(m)) return 'x';
  if (['cpy', 'iny', 'dey', 'tya', 'sty'].includes(m)) return 'y';
  if (m === 'tsx') return 's';
  if (['ldx', 'ldy'].includes(m)) return null;
  return 'a';
}

interface Run {
  /** Where the instruction went. */
  pc: number;
  before: number;
  after: number;
  cycles: number;
  m: number;
}

interface Setup {
  mnemonic: Mnemonic;
  mode: Mode;
  /** The register input and the memory byte. */
  r: number;
  m: number;
  p: number;
  /** Indexed modes: place the operand so that base + index is on the next page. */
  cross: boolean;
  /** Address of the instruction under test. */
  at: number;
  /** Branches: the offset byte. */
  offset?: number;
}

function run(s: Setup): Run {
  const m = machine;
  m.restore(stopped);
  const reg = inputRegister(s.mnemonic);
  const sp = reg === 's' ? s.r : STACK;
  const a = reg === 'a' ? s.r : 0;
  let x = reg === 'x' ? s.r : 0;
  let y = reg === 'y' ? s.r : 0;
  if (s.mode === 'zpx' || s.mode === 'absx' || s.mode === 'indx') x = INDEX;
  if (s.mode === 'zpy' || s.mode === 'absy' || s.mode === 'indy') y = INDEX;
  const opcode = (OPCODES[s.mnemonic] as Partial<Record<Mode, number>>)[s.mode]!;
  const base = s.cross ? CROSS : DATA;
  let operand: number[] = [];
  let effective: number | null = null;
  switch (s.mode) {
    case 'imp':
    case 'acc':
      break;
    case 'imm':
      operand = [s.m];
      break;
    case 'zp':
      operand = [ZP];
      effective = ZP;
      break;
    case 'zpx':
    case 'zpy':
      operand = [ZP];
      effective = ZP + INDEX;
      break;
    case 'abs':
      operand = s.mnemonic === 'jmp' || s.mnemonic === 'jsr' ? word(JUMP_TARGET) : word(DATA);
      effective = s.mnemonic === 'jmp' || s.mnemonic === 'jsr' ? null : DATA;
      break;
    case 'absx':
    case 'absy':
      operand = word(base);
      effective = base + INDEX;
      break;
    case 'ind':
      operand = word(DATA);
      m.write(DATA, Uint8Array.from(word(JUMP_TARGET)));
      break;
    case 'indx':
      operand = [ZP];
      m.write(ZP + INDEX, Uint8Array.from(word(base)));
      effective = base;
      break;
    case 'indy':
      operand = [PTR_INDY];
      m.write(PTR_INDY, Uint8Array.from(word(base)));
      effective = base + INDEX;
      break;
    case 'rel':
      operand = [s.offset ?? 0x10];
      break;
  }
  if (effective !== null) m.write(effective, Uint8Array.of(s.m));
  // What the stack instructions pull: plp/pla the byte, rti P then $C300, rts $C2FF (+1 = $C300).
  const pulled =
    s.mnemonic === 'rti'
      ? [s.m, ...word(JUMP_TARGET)]
      : s.mnemonic === 'rts'
        ? word(JUMP_TARGET - 1)
        : [s.m];
  m.write(0x0100 + ((sp + 1) & 0xff), Uint8Array.from(pulled));
  // prettier-ignore
  const setup = [
    0xa2, sp, 0x9a, // ldx #sp / txs
    0xa9, s.p, 0x48, // lda #p / pha
    0xa9, a, 0xa2, x, 0xa0, y, // lda #a / ldx #x / ldy #y
    0x28, // plp
  ];
  const start = s.at - setup.length;
  expect(operand.length + 1).toBe(MODE_SIZE[s.mode]);
  m.write(start, Uint8Array.from([...setup, opcode, ...operand]));
  m.write(0x00fe, Uint8Array.from(word(start)));
  m.step(); // jmp ($00fe)
  for (let i = 0; i < 8; i++) m.step(); // the setup
  const cpuBefore = m.cpu();
  expect(cpuBefore.pc).toBe(s.at);
  m.step();
  const cpuAfter = m.cpu();
  return {
    pc: cpuAfter.pc,
    before: cpuBefore.flags & REAL,
    after: cpuAfter.flags & REAL,
    cycles: cpuAfter.cycles - cpuBefore.cycles,
    m: s.m,
  };
}

function word(v: number): number[] {
  return [v & 0xff, v >> 8];
}

/** Every flag 0, every flag 1, and C on its own against the rest (ror puts C into N). */
const FLAG_PATTERNS = [0x00, 0xff, 0x01, 0xfe];

/** Whether the run's memory byte is read: an operand, or what a pull takes off the stack. */
function readsByte(mn: Mnemonic, mode: Mode): boolean {
  if (mode === 'imp') return mn === 'pla' || mn === 'plp' || mn === 'rti';
  return mode !== 'acc' && mode !== 'rel' && mn !== 'jmp' && mn !== 'jsr';
}

const BRANCH_FLAG: Record<string, [FlagName, number]> = {
  bcc: ['c', 0],
  bcs: ['c', 1],
  beq: ['z', 1],
  bne: ['z', 0],
  bmi: ['n', 1],
  bpl: ['n', 0],
  bvc: ['v', 0],
  bvs: ['v', 1],
};

const mnemonics = Object.keys(TIMING) as Mnemonic[];

describe('reference table against the emulator', () => {
  it('lists the 56 official instructions with exactly the assembler’s modes', () => {
    expect(mnemonics.length).toBe(56);
    expect(mnemonics.sort()).toEqual(Object.keys(OPCODES).sort());
    for (const mn of mnemonics) {
      expect(Object.keys(TIMING[mn].cycles).sort(), mn).toEqual(Object.keys(OPCODES[mn]).sort());
    }
  });

  for (const mn of mnemonics) {
    it(`${mn}: cycles and flags`, () => {
      const t = TIMING[mn];
      const rises = new Set<FlagName>();
      const falls = new Set<FlagName>();
      const modes = Object.entries(t.cycles) as [Mode, readonly [number, string?]][];
      for (const [index, [mode, [baseCycles, extra]]] of modes.entries()) {
        const values = index === 0 ? VALUES : FEW_VALUES;
        const label = `${mn} ${mode}`;
        const indexed = mode === 'absx' || mode === 'absy' || mode === 'indy';
        const runs: { cross: boolean; at: number; offset?: number }[] =
          mode === 'rel'
            ? [
                { cross: false, at: 0xc240, offset: 0x10 }, // to $C252, same page
                { cross: true, at: 0xc2f0, offset: 0x20 }, // to $C312, next page
                { cross: true, at: 0xc205, offset: 0xf0 }, // to $C1F7, page before
              ]
            : indexed
              ? [
                  { cross: false, at: 0xc240 },
                  { cross: true, at: 0xc240 },
                ]
              : [{ cross: false, at: 0xc240 }];
        for (const where of runs) {
          for (const r of values) {
            for (const mv of readsByte(mn, mode) ? values : [0]) {
              for (const p of FLAG_PATTERNS) {
                const res = run({ mnemonic: mn, mode, r, m: mv, p, ...where });
                const what = `${label} r=${r} m=${mv} p=${p} cross=${where.cross}`;
                // cycles
                let expected = baseCycles;
                if (extra === 'page' && where.cross) expected += 1;
                if (extra === 'branch') {
                  const [flag, value] = BRANCH_FLAG[mn]!;
                  const taken = ((res.before & FLAG_BITS[flag]) !== 0 ? 1 : 0) === value;
                  if (taken) expected += where.cross ? 2 : 1;
                }
                expect(res.cycles, `cycles of ${what}`).toBe(expected);
                if (mn === 'brk') {
                  // text.ts: brk jumps to the address stored at $FFFE
                  const v = machine.read(0xfffe, 2);
                  expect(res.pc, what).toBe(v[0]! | (v[1]! << 8));
                }
                // flags
                for (const f of Object.keys(FLAG_BITS) as FlagName[]) {
                  const bit = FLAG_BITS[f];
                  const b = (res.before & bit) !== 0;
                  const a = (res.after & bit) !== 0;
                  const effect = t.flags === 'stack' ? 'stack' : t.flags[f];
                  if (effect === undefined) {
                    expect(a, `flag ${f} unchanged by ${what}`).toBe(b);
                  } else if (effect === 'set' || effect === 'clear') {
                    expect(a, `flag ${f} after ${what}`).toBe(effect === 'set');
                  } else if (effect === 'bit7' || effect === 'bit6') {
                    expect(a, `flag ${f} after ${what}`).toBe(
                      (res.m & (effect === 'bit7' ? 0x80 : 0x40)) !== 0,
                    );
                  } else if (effect === 'stack') {
                    expect(a, `flag ${f} after ${what}`).toBe((res.m & bit) !== 0);
                  }
                  if (!b && a) rises.add(f);
                  if (b && !a) falls.add(f);
                }
              }
            }
          }
        }
      }
      // every flag the table says can change was seen changing; set/clear at least once
      const claimed =
        t.flags === 'stack'
          ? (Object.keys(FLAG_BITS) as FlagName[]).map((f) => [f, 'stack'] as const)
          : (Object.entries(t.flags) as [FlagName, string][]);
      for (const [f, effect] of claimed) {
        if (effect === 'set') expect(rises.has(f), `${mn} sets ${f}`).toBe(true);
        else if (effect === 'clear') expect(falls.has(f), `${mn} clears ${f}`).toBe(true);
        else {
          expect(rises.has(f), `${mn}: ${f} seen going 0 → 1`).toBe(true);
          expect(falls.has(f), `${mn}: ${f} seen going 1 → 0`).toBe(true);
        }
      }
    });
  }
});

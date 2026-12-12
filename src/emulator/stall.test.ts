// T-016: breakpoints and step() while the VIC-II stalls the CPU (RDY low). On a bad line the
// VIC-II takes the bus for 40-43 cycles, and for sprite DMA 2 cycles per sprite plus setup; the CPU
// stops at its next read cycle, which may be an opcode fetch or a later cycle of an instruction
// (C. Bauer, "The MOS 6567/6569 video controller (VIC-II) and its application in the Commodore 64"
// (1996), sections 3.5 and 3.8). Bad lines need the screen on, which it is after boot (YSCROLL 3).
// Programs are hand-assembled; cycle counts follow the MOS MCS6500 programming manual.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import {
  createMachine,
  CYCLES_PER_FRAME,
  CYCLES_PER_LINE,
  type CpuState,
  type Machine,
  type Roms,
} from './machine';
import { loadRoms } from './roms-node';

// Tens of thousands of steps per test: a few seconds each, more on a busy machine.
vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

let roms: Roms;
let booted: Uint8Array;

beforeAll(async () => {
  roms = await loadRoms();
  const m = await createMachine(roms);
  m.runFrames(150); // BASIC is at READY. after about 114 frames (docs/runtime.md)
  booted = m.snapshot();
});

// $C000: SEI / LDY #50 / outer: LDX #0 / inner: DEX / BNE inner / DEY / BNE outer / JAM
const LOOP = [0x78, 0xa0, 0x32, 0xa2, 0x00, 0xca, 0xd0, 0xfd, 0x88, 0xd0, 0xf8, 0x02];
const DEX = 0xc005;
const LOOP_END = 0xc00b;
// executions of each instruction of LOOP
const LOOP_COUNTS = new Map([
  [0xc000, 1],
  [0xc001, 1],
  [0xc003, 50],
  [DEX, 50 * 256],
  [0xc006, 50 * 256],
  [0xc008, 50],
  [0xc009, 50],
]);
// cycles without stolen ones: SEI 2, LDY 2, 50 x (LDX 2 + 256 x (DEX 2 + BNE 3) - 1 + DEY 2 + BNE 3),
// minus 1 for the last BNE, not taken
const LOOP_CYCLES = 2 + 2 + 50 * (2 + 256 * 5 - 1 + 2 + 3) - 1;

/** Base cycles of the LOOP instruction at `pc`, `next` being the next instruction's address. */
function loopCycles(pc: number, next: number): number {
  if (pc === 0xc006) return next === DEX ? 3 : 2; // BNE: 3 taken (same page), 2 not taken
  if (pc === 0xc009) return next === 0xc003 ? 3 : 2;
  return 2;
}

/** Eight sprites stacked from raster line 60 down, so sprite DMA runs on most visible lines. */
function enableSprites(m: Machine): void {
  const regs: number[] = [];
  for (let i = 0; i < 8; i++) regs.push(40 + i * 30, 60 + i * 21);
  m.write(0xd000, new Uint8Array(regs));
  m.write(0xd015, new Uint8Array([0xff]));
}

/** A booted machine stopped at the first instruction of `code` ($C000), run by SYS 49152. */
async function stoppedAtStart(code: number[], setup?: (m: Machine) => void): Promise<Machine> {
  const m = await createMachine(roms);
  m.restore(booted);
  m.loadPrg(new Uint8Array([0x00, 0xc0, ...code]));
  setup?.(m);
  m.setBreakpoints([0xc000]);
  m.typeText('SYS49152\r');
  let reason = 'limit';
  for (let i = 0; i < 200 && reason !== 'breakpoint'; i++) reason = m.runFrames(1);
  expect(reason).toBe('breakpoint');
  expect(m.cpu().pc).toBe(0xc000);
  return m;
}

/** The VIC-II's cycle within the raster line (0-62): an independent clock, modulo 63. */
function rasterCycle(m: Machine): number {
  return m.raster().cycle;
}

/** Cycles from here to the instruction at `end`, run without other breakpoints; leaves the
 *  machine as it was. */
function plainRunCycles(m: Machine, end: number): number {
  const snap = m.snapshot();
  const before = m.cpu().cycles;
  m.setBreakpoints([end]);
  expect(m.runCycles(10 * CYCLES_PER_FRAME)).toBe('breakpoint');
  expect(m.cpu().pc).toBe(end);
  const cycles = m.cpu().cycles - before;
  m.restore(snap);
  return cycles;
}

/** Breakpoints on every address in `addrs`; run to the JAM and record every stop. */
function countStops(m: Machine, addrs: number[]): { stops: Map<number, number>; minGap: number } {
  m.setBreakpoints(addrs);
  const stops = new Map<number, number>();
  let prev = m.cpu().cycles;
  let minGap = Infinity;
  let reason = m.runCycles(10 * CYCLES_PER_FRAME);
  while (reason === 'breakpoint') {
    const cpu = m.cpu();
    stops.set(cpu.pc, (stops.get(cpu.pc) ?? 0) + 1);
    minGap = Math.min(minGap, cpu.cycles - prev);
    prev = cpu.cycles;
    reason = m.runCycles(10 * CYCLES_PER_FRAME);
  }
  expect(reason).toBe('jam');
  return { stops, minGap };
}

interface Step {
  before: CpuState;
  after: CpuState;
}

/** step() until the JAM and return every step. Checks each one (collected, not per step with
 *  expect(), which is slow at this count): it reports 'step', ends at an instruction boundary, and
 *  the reported cycles agree with the VIC-II's own raster cycle counter. */
function stepToJam(m: Machine): Step[] {
  m.setBreakpoints([]);
  const steps: Step[] = [];
  const bad: string[] = [];
  for (let i = 0; i < 100000; i++) {
    const before = m.cpu();
    const raster = rasterCycle(m);
    const reason = m.step();
    if (reason === 'jam') break;
    const after = m.cpu();
    const elapsed = after.cycles - before.cycles;
    // no step takes a whole raster line (at most 8 cycles plus 43 stolen), so the line cycle
    // counter, modulo 63, pins down the true elapsed cycles, stolen ones included
    const byRaster = (rasterCycle(m) - raster + CYCLES_PER_LINE) % CYCLES_PER_LINE;
    if (
      reason !== 'step' ||
      !after.atBoundary ||
      elapsed >= CYCLES_PER_LINE ||
      byRaster !== elapsed
    ) {
      bad.push(
        `${reason} at ${before.pc.toString(16)}: ${elapsed} cycles, raster says ${byRaster}`,
      );
    }
    steps.push({ before, after });
  }
  expect(bad.slice(0, 5)).toEqual([]);
  return steps;
}

describe('breakpoints across bad lines', () => {
  it('stop exactly once per execution, never twice for one fetch', async () => {
    const m = await stoppedAtStart(LOOP);
    const plain = plainRunCycles(m, LOOP_END) + 1; // + the JAM's opcode fetch
    expect(plain).toBeGreaterThan(LOOP_CYCLES); // the VIC-II stole cycles
    const start = m.cpu().cycles;
    const { stops, minGap } = countStops(m, [DEX]);
    expect(stops.get(DEX)).toBe(50 * 256);
    expect(minGap).toBeGreaterThanOrEqual(5); // one DEX + BNE iteration
    // stopping does not disturb timing
    expect(m.cpu().cycles - start).toBe(plain);
  });

  it('count every instruction of the loop exactly, including stalls on later cycles', async () => {
    const m = await stoppedAtStart(LOOP);
    const plain = plainRunCycles(m, LOOP_END) + 1;
    const start = m.cpu().cycles;
    // a breakpoint on the current instruction does not fire before it executes: add C000 back
    const { stops, minGap } = countStops(m, [...LOOP_COUNTS.keys(), LOOP_END]);
    stops.set(0xc000, 1);
    expect(stops).toEqual(new Map([...LOOP_COUNTS, [LOOP_END, 1]]));
    expect(minGap).toBeGreaterThanOrEqual(2);
    expect(m.cpu().cycles - start).toBe(plain);
  });

  it('count exactly with sprite DMA stalls (8 sprites)', async () => {
    const m = await stoppedAtStart(LOOP, enableSprites);
    const plain = plainRunCycles(m, LOOP_END) + 1;
    const start = m.cpu().cycles;
    const { stops, minGap } = countStops(m, [...LOOP_COUNTS.keys(), LOOP_END]);
    stops.set(0xc000, 1);
    expect(stops).toEqual(new Map([...LOOP_COUNTS, [LOOP_END, 1]]));
    expect(minGap).toBeGreaterThanOrEqual(2);
    expect(m.cpu().cycles - start).toBe(plain);
  });
});

describe('step() across bad lines', () => {
  for (const sprites of [false, true]) {
    it(`executes one instruction per step${sprites ? ' with sprite DMA' : ''}`, async () => {
      const m = await stoppedAtStart(LOOP, sprites ? enableSprites : undefined);
      const plain = plainRunCycles(m, LOOP_END);
      const steps = stepToJam(m);
      // SEI, LDY, then 50 x (LDX, 256 x (DEX, BNE), DEY, BNE)
      expect(steps.length).toBe(2 + 50 * (1 + 512 + 2));
      let total = 0;
      let stolen = 0;
      let short = 0;
      for (const { before, after } of steps) {
        const elapsed = after.cycles - before.cycles;
        const base = loopCycles(before.pc, after.pc);
        if (elapsed < base) short++;
        if (elapsed > base) stolen++;
        total += elapsed;
      }
      expect(short).toBe(0);
      expect(stolen).toBeGreaterThan(50); // many steps crossed a stall
      expect(total).toBe(plain);
      expect(steps.at(-1)!.after.pc).toBe(LOOP_END);
    });
  }
});

describe('interrupt entry across bad lines', () => {
  // CIA 1 timer A IRQs with an odd period drift against the raster, so some arrive during stalls.
  // $C000: SEI / LDA #$35 / STA $01 (KERNAL out, IRQ vector $FFFE in RAM) / timer A latch = P /
  // LDA #$11 / STA $DC0E (force load, start) / LDA $DC0D / CLI / then the loop of LOOP / JAM.
  // Handler $C030: INC $C100 / LDA $DC0D (acknowledge) / RTI.
  const P = 997;
  // prettier-ignore
  const code = [
    0x78, 0xa9, 0x35, 0x85, 0x01,                   // SEI / LDA #$35 / STA $01
    0xa9, P & 0xff, 0x8d, 0x04, 0xdc,               // LDA #<P / STA $DC04
    0xa9, P >> 8, 0x8d, 0x05, 0xdc,                 // LDA #>P / STA $DC05
    0xa9, 0x11, 0x8d, 0x0e, 0xdc, 0xad, 0x0d, 0xdc, // LDA #$11 / STA $DC0E / LDA $DC0D
    0x58, 0xa0, 0x32, 0xa2, 0x00, 0xca, 0xd0, 0xfd, // CLI / LDY #50 / LDX #0 / DEX / BNE $C01C
    0x88, 0xd0, 0xf8, 0x02,                         // DEY / BNE $C01A / JAM
  ];
  const IRQ_DEX = 0xc01c;
  const HANDLER = 0xc030;
  const handler = [0xee, 0x00, 0xc1, 0xad, 0x0d, 0xdc, 0x40];

  for (const sprites of [false, true]) {
    it(`a step stops at the interrupted address, the next runs the entry${sprites ? ' (sprites)' : ''}`, async () => {
      const m = await stoppedAtStart(code, (mm) => {
        mm.write(HANDLER, new Uint8Array(handler));
        mm.write(0xc100, new Uint8Array([0]));
        mm.write(0xfffe, new Uint8Array([HANDLER & 0xff, HANDLER >> 8])); // RAM under the KERNAL
        if (sprites) enableSprites(mm);
      });
      const plain = plainRunCycles(m, 0xc022);
      const steps = stepToJam(m);
      let entries = 0;
      let entriesWithStall = 0;
      let short = 0;
      let badEntries = 0;
      let dex = 0;
      let total = 0;
      for (const { before, after } of steps) {
        const elapsed = after.cycles - before.cycles;
        total += elapsed;
        if (elapsed < 2) short++;
        if (after.pc === HANDLER) {
          entries++;
          if (elapsed < 7 || after.sp !== ((before.sp - 3) & 0xff)) badEntries++; // 7 cycles, 3 pushes
          if (elapsed > 7) entriesWithStall++;
        } else if (before.pc === IRQ_DEX) {
          dex++;
        }
      }
      expect(short).toBe(0);
      expect(badEntries).toBe(0);
      expect(dex).toBe(50 * 256);
      expect(entries).toBe(m.read(0xc100, 1)[0]);
      expect(entries).toBeGreaterThan(50);
      expect(entriesWithStall).toBeGreaterThan(0);
      expect(total).toBe(plain);
    });
  }

  for (const sprites of [false, true]) {
    it(`the entry pushes the address where the step stopped${sprites ? ' (sprites)' : ''}`, async () => {
      const m = await stoppedAtStart(code, (mm) => {
        mm.write(HANDLER, new Uint8Array(handler));
        mm.write(0xfffe, new Uint8Array([HANDLER & 0xff, HANDLER >> 8]));
        if (sprites) enableSprites(mm);
      });
      m.setBreakpoints([]);
      const wrong: string[] = [];
      let entries = 0;
      let entriesWithStall = 0;
      for (let reason = m.step(), before = m.cpu(); reason === 'step'; reason = m.step()) {
        const after = m.cpu();
        if (after.pc === HANDLER) {
          entries++;
          if (after.cycles - before.cycles > 7) entriesWithStall++;
          const stack = m.read(0x0100 + ((after.sp + 1) & 0xff), 3);
          const pushed = stack[1]! | (stack[2]! << 8);
          // the return address is the interrupted instruction; B clear: an IRQ, not BRK
          if (pushed !== before.pc || (stack[0]! & 0x10) !== 0) {
            wrong.push(`${pushed.toString(16)} pushed, step stopped at ${before.pc.toString(16)}`);
          }
        }
        before = after;
      }
      expect(wrong).toEqual([]);
      expect(entries).toBeGreaterThan(50);
      expect(entriesWithStall).toBeGreaterThan(0);
    });
  }
});

describe('snapshots in the middle of a stalled opcode fetch', () => {
  it('restore, then step and breakpoints behave as without the snapshot', async () => {
    const m = await stoppedAtStart(LOOP);
    // find a breakpoint stop at DEX whose opcode fetch a bad line stalls: its step takes more
    // than DEX (2) plus a few cycles
    m.setBreakpoints([DEX]);
    let stop: Uint8Array | null = null;
    let stalledStep = 0;
    for (let i = 0; i < 20000 && !stop; i++) {
      expect(m.runCycles(CYCLES_PER_FRAME)).toBe('breakpoint');
      const snap = m.snapshot();
      const before = m.cpu().cycles;
      m.step();
      const elapsed = m.cpu().cycles - before;
      m.restore(snap);
      if (elapsed > 2 + 3) {
        stop = snap;
        stalledStep = elapsed;
      }
    }
    expect(stop).not.toBeNull();
    // one cycle into the stall: still before DEX
    m.restore(stop!);
    const start = m.cpu().cycles;
    expect(m.runCycles(1)).toBe('limit');
    expect(m.cpu()).toMatchObject({ pc: DEX, atBoundary: true });
    const mid = m.snapshot();

    const other = await createMachine(roms);
    other.restore(mid);
    expect(other.step()).toBe('step');
    expect(other.cpu().pc).toBe(0xc006);
    expect(other.cpu().cycles - start).toBe(stalledStep);
    // a breakpoint on DEX does not fire for the fetch already under way, only on the next pass
    other.restore(mid);
    other.setBreakpoints([DEX]);
    expect(other.runCycles(CYCLES_PER_FRAME)).toBe('breakpoint');
    expect(other.cpu().pc).toBe(DEX);
    expect(other.cpu().cycles - start).toBeGreaterThanOrEqual(stalledStep + 3);
  });
});

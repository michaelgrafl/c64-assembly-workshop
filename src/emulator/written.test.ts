// T-015: write tracking on the real core (c64.wasm) with the original ROMs.
import { beforeAll, describe, expect, it } from 'vitest';
import { createMachine, type Machine, type Roms } from './machine';
import { loadRoms } from './roms-node';

let roms: Roms;
let booted: Uint8Array;

beforeAll(async () => {
  roms = await loadRoms();
  const m = await createMachine(roms);
  m.runFrames(150); // BASIC is at READY. after about 114 frames (docs/runtime.md)
  booted = m.snapshot();
});

async function bootedMachine(): Promise<Machine> {
  const m = await createMachine(roms);
  m.restore(booted);
  return m;
}

/** Load `bytes` at $C000 and run it with SYS 49152 until it returns to BASIC. */
function run(m: Machine, bytes: number[]): void {
  m.loadPrg(new Uint8Array([0x00, 0xc0, ...bytes]));
  m.typeText('SYS49152\r');
  while (m.pendingKeys() > 0) m.runFrames(1);
  m.runFrames(10);
}

describe('write tracking', () => {
  it('marks a store of the value a screen cell already holds ($20 into $20)', async () => {
    const m = await bootedMachine();
    expect(m.read(0x07e7, 1)[0]).toBe(0x20); // last screen cell, blank after boot
    m.clearWritten();
    // LDA #$20; STA $07E7; RTS
    run(m, [0xa9, 0x20, 0x8d, 0xe7, 0x07, 0x60]);
    expect(m.read(0x07e7, 1)[0]).toBe(0x20);
    expect([...m.written(0x07e6, 2)]).toEqual([0, 1]);
  });

  it('counts CPU stores to I/O and read-modify-write instructions, not host writes', async () => {
    const m = await bootedMachine();
    m.clearWritten();
    m.write(0xc100, new Uint8Array([7, 7]));
    expect([...m.written(0xc100, 2)]).toEqual([0, 0]);
    // INC $C100; STA $D020; RTS
    run(m, [0xee, 0x00, 0xc1, 0x8d, 0x20, 0xd0, 0x60]);
    expect([...m.read(0xc100, 2)]).toEqual([8, 7]);
    expect([...m.written(0xc100, 2)]).toEqual([1, 0]);
    expect(m.written(0xd020, 1)[0]).toBe(1);
    expect(m.written(0xc000, 7).every((b) => b === 0)).toBe(true); // the program itself: loaded, not stored
  });

  it('clearWritten, restore and reset forget earlier stores; written() wraps at $FFFF', async () => {
    const m = await bootedMachine();
    m.runFrames(2); // the KERNAL interrupt stores to the jiffy clock at $A0-$A2 every 1/60 s
    expect(m.written(0xa0, 3).some((b) => b === 1)).toBe(true);
    m.clearWritten();
    expect(m.written(0, 0x10000).every((b) => b === 0)).toBe(true);
    m.runFrames(2);
    m.restore(booted);
    expect(m.written(0, 0x10000).every((b) => b === 0)).toBe(true);
    m.runFrames(2);
    m.reset();
    expect(m.written(0, 0x10000).every((b) => b === 0)).toBe(true);
    expect(m.written(0xffff, 2)).toHaveLength(2);
  });

  it('is not part of a snapshot, and does not change the snapshot size', async () => {
    const m = await bootedMachine();
    const a = m.snapshot();
    m.clearWritten();
    expect(m.snapshot()).toEqual(a);
  });
});

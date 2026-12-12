// T-022: framebufferNow(), the picture the VIC-II would draw from the machine's state as it is now.
// Paused mid-frame, framebuffer() is only partly redrawn: rows above the raster beam are from this
// frame, the rest from the previous one (the VIC-II draws the picture line by line as the beam
// moves: C. Bauer, "The MOS 6567/6569 video controller (VIC-II) and its application in the
// Commodore 64" (1996); the first test shows it here). Programs are hand-assembled.
import { beforeAll, describe, expect, it } from 'vitest';
import {
  createMachine,
  CYCLES_PER_LINE,
  palette,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  type Framebuffer,
  type Machine,
  type Roms,
} from './machine';
import { loadRoms } from './roms-node';

let roms: Roms;
let pal: Uint8Array[];
let booted: Uint8Array;

beforeAll(async () => {
  roms = await loadRoms();
  pal = await palette();
  const m = await createMachine(roms);
  m.runFrames(150); // BASIC is at READY. after about 114 frames (docs/runtime.md)
  booted = m.snapshot();
});

/** Colour index of the pixel at (x, y), from its RGBA value. */
function colourAt(fb: Framebuffer, x: number, y: number): number {
  const i = (y * SCREEN_WIDTH + x) * 4;
  const c = pal.findIndex(
    (p) => p[0] === fb.rgba[i] && p[1] === fb.rgba[i + 1] && p[2] === fb.rgba[i + 2],
  );
  expect(c).toBeGreaterThanOrEqual(0);
  return c;
}

/** A booted machine running `code` at $C000 (SYS 49152), paused at the breakpoint `stopAt`. */
async function pausedIn(code: number[], stopAt: number): Promise<Machine> {
  const m = await createMachine(roms);
  m.restore(booted);
  m.loadPrg(new Uint8Array([0x00, 0xc0, ...code]));
  m.setBreakpoints([stopAt]);
  m.typeText('SYS49152\r');
  let reason = 'limit';
  for (let i = 0; i < 200 && reason !== 'breakpoint'; i++) reason = m.runFrames(1);
  expect(reason).toBe('breakpoint');
  m.setBreakpoints([]);
  return m;
}

/** Run to an instruction boundary on raster line `line` (a visible line in the lower half). */
function runToLine(m: Machine, line: number): void {
  while (m.raster().line !== line) m.runCycles(CYCLES_PER_LINE);
  if (!m.cpu().atBoundary) m.step();
}

describe('framebufferNow', () => {
  it('shows a store the beam has not drawn yet; framebuffer() does not', async () => {
    // SEI / loop: JMP loop. The CPU does nothing visible; the test stores like the CPU would.
    const m = await pausedIn([0x78, 0x4c, 0x01, 0xc0], 0xc001);
    runToLine(m, 200);
    const borderBefore = m.read(0xd020, 1)[0]! & 0x0f;
    m.write(0xd020, new Uint8Array([2])); // red border
    const top = 2; // a border row near the top of the picture, long passed by the beam
    const bottom = SCREEN_HEIGHT - 3; // a border row the beam has not reached yet
    const before = m.framebuffer();
    expect(colourAt(before, 4, top)).toBe(borderBefore);
    const now = m.framebufferNow();
    expect(colourAt(now, 4, top)).toBe(2);
    expect(colourAt(now, 4, bottom)).toBe(2);
    // framebuffer() itself is unchanged by the call
    expect(Array.from(m.framebuffer().rgba)).toEqual(Array.from(before.rgba));
  });

  it('runs no instruction and leaves the machine byte for byte as it was', async () => {
    // loop: INC $D020 / JMP loop: the border colour changes every 9 cycles, so a frame drawn with
    // the CPU running is striped. With the CPU held it is one colour: $D020 as it is now.
    const m = await pausedIn([0xee, 0x20, 0xd0, 0x4c, 0x00, 0xc0], 0xc000);
    runToLine(m, 180);
    m.audio();
    m.clearWritten();
    m.runCycles(30);
    if (!m.cpu().atBoundary) m.step();
    const cpu = m.cpu();
    const raster = m.raster();
    const snap = m.snapshot();
    const written = m.written(0, 0x10000);
    const audioBefore = m.audio().length;
    expect(Array.from(written).some((w) => w === 1)).toBe(true);

    const now = m.framebufferNow();

    const border = m.read(0xd020, 1)[0]! & 0x0f;
    for (let y = 0; y < SCREEN_HEIGHT; y += 7) {
      expect(colourAt(now, 2, y), `row ${y}`).toBe(border);
      expect(colourAt(now, SCREEN_WIDTH - 3, y), `row ${y}`).toBe(border);
    }
    // the picture drawn while the program runs is striped (the test is meaningful)
    const colours = new Set<number>();
    for (let y = 0; y < SCREEN_HEIGHT; y++) colours.add(colourAt(m.framebuffer(), 2, y));
    expect(colours.size).toBeGreaterThan(2);

    expect(m.cpu()).toEqual(cpu);
    expect(m.raster()).toEqual(raster);
    expect(m.snapshot()).toEqual(snap);
    expect(m.written(0, 0x10000)).toEqual(written);
    expect(audioBefore).toBe(0);
    expect(m.audio().length).toBe(0); // the held frame's sound does not reach the audio ring

    // and running on gives the same states as without the call
    const other = await createMachine(roms);
    other.restore(snap);
    m.runFrames(3);
    other.runFrames(3);
    expect(m.snapshot()).toEqual(other.snapshot());
  });

  it('is from the current frame position: the raster line is still where the CPU stopped', async () => {
    const m = await pausedIn([0x78, 0x4c, 0x01, 0xc0], 0xc001);
    runToLine(m, 120);
    m.framebufferNow();
    expect(m.raster().line).toBe(120);
  });
});

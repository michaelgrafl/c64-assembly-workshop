// Acceptance tests for T-002: the real core (c64.wasm) under Node with the original ROMs.
// Programs are hand-assembled; cycle counts follow the MOS MCS6500 programming manual
// (instruction timing table), VIC-II behaviour follows C. Bauer, "The MOS 6567/6569 video
// controller (VIC-II) and its application in the Commodore 64" (1996), and addresses follow
// S. Leemon, "Mapping the Commodore 64" (1984).
import { beforeAll, describe, expect, it } from 'vitest';
import {
  createMachine,
  FIRST_VISIBLE_LINE,
  JOY_FIRE,
  JOY_LEFT,
  JOY_RIGHT,
  JOY_UP,
  palette,
  type Machine,
} from './machine';
import { loadRoms } from './roms-node';
import type { Roms } from './machine';

let roms: Roms;
let pal: Uint8Array[];

beforeAll(async () => {
  roms = await loadRoms();
  pal = await palette();
});

/** Screen codes of the default (upper case) character set to ASCII, enough for boot messages. */
function screenText(m: Machine): string[] {
  const ram = m.readRam(0x0400, 1000);
  const lines: string[] = [];
  for (let row = 0; row < 25; row++) {
    let s = '';
    for (let col = 0; col < 40; col++) {
      const c = ram[row * 40 + col]! & 0x7f; // bit 7 = reverse video (cursor)
      s +=
        c === 0
          ? '@'
          : c >= 1 && c <= 26
            ? String.fromCharCode(64 + c)
            : c >= 32 && c < 64
              ? String.fromCharCode(c)
              : '?';
    }
    lines.push(s.trimEnd());
  }
  return lines;
}

/** Cold start and run until BASIC prints READY. (at most `maxFrames`). */
async function bootedMachine(maxFrames = 400): Promise<Machine> {
  const m = await createMachine(roms);
  for (let f = 0; f < maxFrames; f += 10) {
    m.runFrames(10);
    if (screenText(m).includes('READY.')) return m;
  }
  throw new Error('no READY. prompt:\n' + screenText(m).join('\n'));
}

/** Type a line and run until all keys are typed, plus `extraFrames`. */
function typeAndRun(m: Machine, text: string, extraFrames = 10): void {
  m.typeText(text);
  let guard = 0;
  while (m.pendingKeys() > 0 && guard++ < 2000) m.runFrames(1);
  m.runFrames(extraFrames);
}

const prg = (start: number, bytes: number[]) =>
  new Uint8Array([start & 0xff, start >> 8, ...bytes]);

describe('cold start', () => {
  it('reaches the BASIC prompt with the PAL boot message', async () => {
    const m = await bootedMachine();
    const text = screenText(m);
    expect(text).toContain('    **** COMMODORE 64 BASIC V2 ****');
    expect(text).toContain(' 64K RAM SYSTEM  38911 BASIC BYTES FREE');
    expect(text).toContain('READY.');
    // the KERNAL takes about 2.5 s on a real machine; anything over 4 s would mean a broken boot
    expect(m.cpu().cycles).toBeLessThan(4 * 985248);
  });
});

describe('loading and running a PRG', () => {
  it('SYS 2064 runs lda #$00 / sta $d020 / rts and sets the border to black', async () => {
    const m = await bootedMachine();
    expect(m.read(0xd020, 1)[0]! & 0x0f).toBe(14); // light blue after boot
    const loaded = m.loadPrg(prg(0x0810, [0xa9, 0x00, 0x8d, 0x20, 0xd0, 0x60]));
    expect(loaded).toEqual({ start: 0x0810, end: 0x0816 });
    expect(m.read(0x0810, 6)).toEqual(new Uint8Array([0xa9, 0x00, 0x8d, 0x20, 0xd0, 0x60]));
    typeAndRun(m, 'SYS 2064\r', 20);
    expect(m.read(0xd020, 1)[0]! & 0x0f).toBe(0);
    // RTS returned to BASIC, which prints READY. again below the command
    const text = screenText(m);
    const sysLine = text.indexOf('SYS 2064');
    expect(sysLine).toBeGreaterThan(0);
    expect(text.slice(sysLine + 1, sysLine + 3)).toContain('READY.');
  });
});

describe('known gaps of the core (T-012, ADR-0008)', () => {
  // "Mapping the Commodore 64", 55296-56319: colour RAM has 4 bits per cell; the upper 4 bits of
  // a byte read from it are not the cell's and must be masked off (AND 15). The core stores the
  // low nibble only and returns the upper one as 1s (tools/emulator/c64wasm.c, color_ram_read).
  it('colour RAM keeps 4 bits: a stored $A5 reads back as $F5, for the CPU and for read()', async () => {
    const m = await bootedMachine();
    // lda #$a5 / sta $d800 / lda $d800 / sta $c000 / cmp #$05 / php / pla / sta $c001 / rts
    m.loadPrg(
      prg(
        0x0810,
        [
          0xa9, 0xa5, 0x8d, 0x00, 0xd8, 0xad, 0x00, 0xd8, 0x8d, 0x00, 0xc0, 0xc9, 0x05, 0x08, 0x68,
          0x8d, 0x01, 0xc0, 0x60,
        ],
      ),
    );
    typeAndRun(m, 'SYS 2064\r', 20);
    expect(m.read(0xc000, 1)[0]).toBe(0xf5); // what lda $d800 loaded
    expect(m.read(0xc001, 1)[0]! & 0x02).toBe(0); // Z clear: cmp #5 without a mask does not match
    expect(m.read(0xd800, 1)[0]).toBe(0xf5); // the memory view shows what the CPU sees
    m.write(0xd801, new Uint8Array([0x3c])); // a host write keeps 4 bits too
    expect(m.read(0xd801, 1)[0]).toBe(0xfc);
    expect(m.read(0xd802, 1)[0]).toBe(0xfe); // untouched: light blue, 14
  });

  it('the CIA time-of-day clocks do not run: lessons must not use $DC08-$DC0B, $DD08-$DD0B', async () => {
    const m = await bootedMachine();
    m.write(0xdc08, new Uint8Array([0])); // writing the tenths starts the clock on hardware
    const before = Array.from(m.read(0xdc08, 4));
    m.runFrames(60); // more than a second
    expect(Array.from(m.read(0xdc08, 4))).toEqual(before);
    const cia2 = Array.from(m.read(0xdd08, 4));
    m.runFrames(60);
    expect(Array.from(m.read(0xdd08, 4))).toEqual(cia2);
  });
});

describe('step and breakpoints', () => {
  // $C000: SEI / LDA #$42 / LDX #$10 / INX / STA $C100 / LDA #$80 / CLI / RTS
  const code = [0x78, 0xa9, 0x42, 0xa2, 0x10, 0xe8, 0x8d, 0x00, 0xc1, 0xa9, 0x80, 0x58, 0x60];

  async function stoppedAtC001(): Promise<Machine> {
    const m = await bootedMachine();
    m.loadPrg(prg(0xc000, code));
    // screen off ($D011 bit 4 = 0): no bad lines, so the VIC-II steals no cycles (Bauer, 3.5)
    m.write(0xd011, new Uint8Array([0x0b]));
    m.setBreakpoints([0xc001]);
    m.typeText('SYS 49152\r');
    let reason = 'limit';
    for (let i = 0; i < 200 && reason !== 'breakpoint'; i++) reason = m.runFrames(1);
    expect(reason).toBe('breakpoint');
    return m;
  }

  it('a breakpoint stops before the instruction at its address', async () => {
    const m = await stoppedAtC001();
    const cpu = m.cpu();
    expect(cpu.pc).toBe(0xc001);
    expect(cpu.atBoundary).toBe(true);
    expect(cpu.flags & 0x04).toBe(0x04); // SEI has executed: I set
    expect(m.read(0xc100, 1)[0]).not.toBe(0x42);
    // resuming from a breakpoint does not stop on the same address again
    m.setBreakpoints([0xc00b]);
    expect(m.runCycles(1000)).toBe('breakpoint');
    expect(m.cpu().pc).toBe(0xc00b);
    expect(m.read(0xc100, 1)[0]).toBe(0x42);
  });

  it('a breakpoint stops a cycle-limited run early, and the limit is honoured otherwise', async () => {
    const m = await stoppedAtC001();
    m.setBreakpoints([]);
    const before = m.cpu().cycles;
    expect(m.runCycles(1234)).toBe('limit');
    expect(m.cpu().cycles - before).toBe(1234);
  });

  it('step() executes exactly one instruction with documented registers and cycle counts', async () => {
    const m = await stoppedAtC001();
    m.setBreakpoints([]);
    const expectations: Array<{
      pc: number;
      a?: number;
      x?: number;
      n?: boolean;
      z?: boolean;
      cycles: number;
    }> = [
      { pc: 0xc003, a: 0x42, n: false, z: false, cycles: 2 }, // LDA #imm: 2 cycles
      { pc: 0xc005, x: 0x10, cycles: 2 }, // LDX #imm: 2 cycles
      { pc: 0xc006, x: 0x11, n: false, z: false, cycles: 2 }, // INX: 2 cycles
      { pc: 0xc009, cycles: 4 }, // STA abs: 4 cycles
      { pc: 0xc00b, a: 0x80, n: true, z: false, cycles: 2 }, // LDA #imm: 2 cycles, N set
    ];
    for (const e of expectations) {
      const before = m.cpu();
      expect(m.step()).toBe('step');
      const after = m.cpu();
      expect(after.atBoundary).toBe(true);
      expect(after.pc).toBe(e.pc);
      expect(after.cycles - before.cycles).toBe(e.cycles);
      if (e.a !== undefined) expect(after.a).toBe(e.a);
      if (e.x !== undefined) expect(after.x).toBe(e.x);
      if (e.n !== undefined) expect((after.flags & 0x80) !== 0).toBe(e.n);
      if (e.z !== undefined) expect((after.flags & 0x02) !== 0).toBe(e.z);
      expect(after.sp).toBe(before.sp);
    }
    expect(m.read(0xc100, 1)[0]).toBe(0x42);
  });

  it('a JAM opcode halts the CPU and is reported', async () => {
    const m = await bootedMachine();
    m.loadPrg(prg(0xc000, [0x02])); // JAM
    m.typeText('SYS 49152\r');
    let reason = 'limit';
    for (let i = 0; i < 200 && reason === 'limit'; i++) reason = m.runFrames(1);
    expect(reason).toBe('jam');
    expect(m.runFrames(1)).toBe('jam');
  });
});

describe('snapshots', () => {
  function fingerprint(m: Machine) {
    return {
      cpu: m.cpu(),
      ram: Buffer.from(m.readRam(0, 0x10000)).toString('base64'),
      io: Buffer.from(m.read(0xd000, 0x1000)).toString('base64'),
      fb: Buffer.from(m.framebuffer().rgba).toString('base64'),
      raster: m.raster(),
    };
  }

  it('restore() then running the same cycles reproduces identical state', async () => {
    const m = await bootedMachine();
    m.typeText('PRINT "HELLO"\r');
    m.runCycles(12345); // mid-typing, mid-instruction
    const snap = m.snapshot();
    const N = 2_000_000; // about 2 s: long enough to finish typing and print HELLO
    m.runCycles(N);
    const first = fingerprint(m);
    expect(first.cpu.cycles).toBeGreaterThan(N);

    m.restore(snap);
    m.runCycles(N);
    expect(fingerprint(m)).toEqual(first);

    // a fresh machine restored from the same snapshot gets there too
    const other = await createMachine(roms);
    other.restore(snap);
    other.runCycles(N);
    expect(fingerprint(other)).toEqual(first);
    expect(screenText(other)).toContain('HELLO');
  });

  it('rejects data that is not a snapshot', async () => {
    const m = await createMachine(roms);
    const bad = m.snapshot();
    bad.fill(0, 0, 8);
    expect(() => m.restore(bad)).toThrow();
    expect(() => m.restore(new Uint8Array(10))).toThrow();
  });
});

describe('raster interrupt', () => {
  // $C000 setup:
  //   SEI; LDA #$7F; STA $DC0D; LDA $DC0D       CIA 1 interrupts off, pending one acknowledged
  //   LDA #$01; STA $D01A                      enable the raster interrupt
  //   LDA #100; STA $D012; LDA $D011; AND #$7F; STA $D011   compare line 100
  //   LDA #<irq; STA $0314; LDA #>irq; STA $0315
  //   LDA #$00; STA $D020; CLI; RTS
  // irq ($C040), entered from the KERNAL handler at $FF48 via ($0314):
  //   LDA col; STA $D020; EOR #$02; STA col     col alternates 2 (red) and 0 (black)
  //   BEQ low; LDA #100; STA $D012; JMP ack
  //   low: LDA #200; STA $D012
  //   ack: LDA #$01; STA $D019; JMP $EA81       acknowledge, then the KERNAL's register restore + RTI
  // col is at $C080, initially 2.
  const setup = [
    0x78, 0xa9, 0x7f, 0x8d, 0x0d, 0xdc, 0xad, 0x0d, 0xdc, 0xa9, 0x01, 0x8d, 0x1a, 0xd0, 0xa9, 100,
    0x8d, 0x12, 0xd0, 0xad, 0x11, 0xd0, 0x29, 0x7f, 0x8d, 0x11, 0xd0, 0xa9, 0x40, 0x8d, 0x14, 0x03,
    0xa9, 0xc0, 0x8d, 0x15, 0x03, 0xa9, 0x00, 0x8d, 0x20, 0xd0, 0x58, 0x60,
  ];
  const irq = [
    0xad, 0x80, 0xc0, 0x8d, 0x20, 0xd0, 0x49, 0x02, 0x8d, 0x80, 0xc0, 0xf0, 0x08, 0xa9, 100, 0x8d,
    0x12, 0xd0, 0x4c, 0x5a, 0xc0, 0xa9, 200, 0x8d, 0x12, 0xd0, 0xa9, 0x01, 0x8d, 0x19, 0xd0, 0x4c,
    0x81, 0xea,
  ];

  it('changes the border colour at raster lines 100 and 200', async () => {
    const m = await bootedMachine();
    // $EA81 in KERNAL 901227-03 is PLA/TAY/PLA/TAX/PLA/RTI
    expect(Array.from(m.read(0xea81, 6))).toEqual([0x68, 0xa8, 0x68, 0xaa, 0x68, 0x40]);
    const image = new Uint8Array(0x81);
    image.set(setup, 0);
    image.set(irq, 0x40);
    image[0x80] = 2;
    m.loadPrg(prg(0xc000, Array.from(image)));
    typeAndRun(m, 'SYS 49152\r', 2);
    // The setup does not clear a raster latch that was set before the interrupt was enabled, so the
    // first IRQ can come at any line, as on hardware (Bauer, 3.12). Check from the second frame on.
    m.setBreakpoints([0xc043]); // STA $D020 in the handler
    let reason = 'limit';
    for (let i = 0; i < 5 && reason !== 'breakpoint'; i++) reason = m.runFrames(1);
    expect(reason).toBe('breakpoint');
    // the handler runs on the line the interrupt was requested for: A holds the colour for that line
    const atStore = m.raster();
    expect(atStore.line).toBe(m.cpu().a === 2 ? 100 : 200);
    m.step();
    expect(m.raster().line).toBe(atStore.line); // the store lands within the same line
    m.setBreakpoints([]);
    m.runFrames(3); // complete frames with the split

    const fb = m.framebufferIndexed();
    const W = 392;
    const left = (row: number) => fb[row * W + 8]!;
    const right = (row: number) => fb[row * W + W - 8]!;
    // find the frame rows where the left border turns red and back to black
    const rows = Array.from({ length: 272 }, (_, r) => r);
    const firstRed = rows.find((r) => left(r) === 2)!;
    const lastRed = [...rows].reverse().find((r) => left(r) === 2)!;
    // Each IRQ fires at the start of its line, so the colour changes during that line: the left
    // border of the next line is the first fully coloured one. 100 lines of red: 101..200.
    expect(lastRed - firstRed + 1).toBe(100);
    for (const r of rows) {
      const expected = r >= firstRed && r <= lastRed ? 2 : 0;
      expect(left(r), `row ${r}`).toBe(expected);
    }
    // on the trigger lines themselves the change happens mid-line: left border old colour, right border new
    expect(left(firstRed - 1)).toBe(0);
    expect(right(firstRed - 1)).toBe(2);
    expect(left(lastRed)).toBe(2);
    expect(right(lastRed)).toBe(0);
    // framebuffer row ↔ raster line: the first fully red line is raster line 101
    expect(firstRed).toBe(101 - FIRST_VISIBLE_LINE);
    // and the RGBA framebuffer shows the palette colours
    const rgba = m.framebuffer().rgba;
    const px = (firstRed + 10) * W + 8;
    expect(Array.from(rgba.slice(px * 4, px * 4 + 4))).toEqual(Array.from(pal[2]!));
  });
});

describe('interrupt entry', () => {
  it('step() at a pending IRQ runs the 7-cycle interrupt sequence into the KERNAL handler', async () => {
    const m = await bootedMachine(); // the KERNAL's CIA 1 timer IRQ is running
    let prev = m.cpu();
    for (let i = 0; i < 100000; i++) {
      expect(m.step()).toBe('step');
      const cur = m.cpu();
      if (cur.pc === 0xff48) {
        // IRQ vector $FFFE/$FFFF in KERNAL 901227-03 points to $FF48
        expect(Array.from(m.read(0xfffe, 2))).toEqual([0x48, 0xff]);
        expect(cur.cycles - prev.cycles).toBe(7); // interrupt sequence: 7 cycles (MCS6500 manual)
        expect(cur.sp).toBe((prev.sp - 3) & 0xff); // PCH, PCL, P pushed
        const stack = m.read(0x0100 + cur.sp + 1, 3);
        expect(stack[1]! | (stack[2]! << 8)).toBe(prev.pc); // returns to the interrupted instruction
        expect(stack[0]! & 0x10).toBe(0); // B flag clear in the pushed P for an IRQ
        expect(cur.flags & 0x04).toBe(0x04); // I set on entry
        return;
      }
      prev = cur;
    }
    throw new Error('no IRQ taken');
  });
});

describe('sprites', () => {
  it('overlapping sprites set the sprite-sprite collision register ($D01E)', async () => {
    const m = await bootedMachine();
    m.write(0x0340, new Uint8Array(63).fill(0xff)); // sprite data block 13 ($0340), solid
    m.write(0x07f8, new Uint8Array([13, 13])); // pointers of sprites 0 and 1
    m.write(0xd000, new Uint8Array([100, 100, 110, 110])); // sprite 0 at 100,100; sprite 1 at 110,110
    m.write(0xd015, new Uint8Array([0x03])); // enable sprites 0 and 1
    m.runFrames(2);
    expect(m.read(0xd01e, 1)[0]! & 0x03).toBe(0x03);
    expect(m.read(0xd01e, 1)[0]! & 0x03).toBe(0x03); // read() has no side effects
  });

  it('separate sprites do not collide', async () => {
    const m = await bootedMachine();
    m.write(0x0340, new Uint8Array(63).fill(0xff));
    m.write(0x07f8, new Uint8Array([13, 13]));
    m.write(0xd000, new Uint8Array([100, 100, 200, 100]));
    m.write(0xd015, new Uint8Array([0x03]));
    m.runFrames(2);
    expect(m.read(0xd01e, 1)[0]! & 0x03).toBe(0);
  });
});

describe('input', () => {
  it('typeText reaches BASIC through the keyboard matrix', async () => {
    const m = await bootedMachine();
    typeAndRun(m, 'PRINT 2+3*10\r', 10);
    const text = screenText(m);
    const line = text.indexOf('PRINT 2+3*10');
    expect(line).toBeGreaterThan(0);
    expect(text[line + 1]).toBe(' 32');
    expect(() => m.typeText('{')).toThrow();
  });

  it('joystick input reaches CIA 1 ($DC00 for port 2, $DC01 for port 1, active low)', async () => {
    const m = await bootedMachine();
    // $C000: SEI; loop: LDA $DC00; STA $C100; LDA $DC01; STA $C101; JMP loop
    m.loadPrg(
      prg(
        0xc000,
        [
          0x78, 0xad, 0x00, 0xdc, 0x8d, 0x00, 0xc1, 0xad, 0x01, 0xdc, 0x8d, 0x01, 0xc1, 0x4c, 0x01,
          0xc0,
        ],
      ),
    );
    typeAndRun(m, 'SYS 49152\r', 2);
    const sample = () => Array.from(m.read(0xc100, 2)).map((v) => v & 0x1f);
    expect(sample()).toEqual([0x1f, 0x1f]);
    m.setJoystick(2, JOY_FIRE | JOY_UP);
    m.runFrames(1);
    expect(sample()).toEqual([0x1f & ~(JOY_FIRE | JOY_UP), 0x1f]);
    m.setJoystick(2, 0);
    m.setJoystick(1, JOY_LEFT);
    m.runFrames(1);
    expect(sample()).toEqual([0x1f, 0x1f & ~JOY_LEFT]);
  });

  // T-066: port 1 shares CIA 1 port B ($DC01) with the keyboard matrix's columns, so a program
  // cannot tell joystick 1 from keys in the rows it selects, and the KERNAL reads it as keys.
  it('joystick 1 looks like keys in $DC01 and the KERNAL types with it', async () => {
    const m = await bootedMachine();
    m.setJoystick(1, JOY_RIGHT); // column 1: the KERNAL's scan sees a key of every row
    m.runFrames(3);
    m.setJoystick(1, 0);
    m.runFrames(5);
    const ready = screenText(m).indexOf('READY.');
    expect(screenText(m)[ready + 1]).toBe('2');

    // loop: LDA #$FF; STA $DC00; LDA $DC01; STA $C101 (no row selected)
    //       LDA #$7F; STA $DC00; LDA $DC01; STA $C102 (row 7: 1, <-, CTRL, 2, SPACE, C=, Q, STOP)
    m.loadPrg(
      prg(
        0xc000,
        [
          0x78, 0xa9, 0xff, 0x8d, 0x00, 0xdc, 0xad, 0x01, 0xdc, 0x8d, 0x01, 0xc1, 0xa9, 0x7f, 0x8d,
          0x00, 0xdc, 0xad, 0x01, 0xdc, 0x8d, 0x02, 0xc1, 0x4c, 0x01, 0xc0,
        ],
      ),
    );
    // (RETURN first ends the line holding the 2: as a BASIC line 2 with nothing in it.)
    typeAndRun(m, '\rSYS 49152\r', 3);
    const sample = () => Array.from(m.read(0xc101, 2));
    expect(sample()).toEqual([0xff, 0xff]);
    m.keyDown('1');
    m.runFrames(3);
    expect(sample()).toEqual([0xff, 0xfe]); // the key 1 shows only while its row is selected
    m.keyUp('1');
    m.runFrames(5);
    m.setJoystick(1, JOY_UP);
    m.runFrames(2);
    expect(sample()).toEqual([0xfe, 0xfe]); // joystick 1 up: in every row, the same bit as 1
  }, 60_000);
});

describe('audio', () => {
  it('produces samples at the requested rate', async () => {
    const m = await createMachine(roms, { sampleRate: 48000 });
    m.audio();
    let n = 0;
    for (let f = 0; f < 50; f++) {
      m.runFrames(1); // 50 PAL frames = 50 * 19656 cycles ≈ 0.9975 s
      n += m.audio().length;
    }
    expect(Math.abs(n - (48000 * (50 * 19656)) / 985248)).toBeLessThan(200);
  });
});

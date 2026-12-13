// T-076: frame recording, the frame budget and the raster view's data, on the real emulator.
// References: C. Bauer, "The MOS 6567/6569 video controller (VIC-II) and its application in the
// Commodore 64" (1996, http://www.zimmers.net/cbmpics/cbm/c64/vic-ii.txt): 6569 PAL "312" lines,
// "63" cycles/line (3.4); display window "51 ($33)" to "250 ($fa)" with RSEL=1 (3.4); a Bad Line
// when RASTER is $30-$f7 with its low three bits equal to YSCROLL and DEN set in line $30, where
// the VIC "stun[s] the processor for 40-43 cycles" (3.5); "Bit 7 in register $d011 (RST8) is bit 8
// of register $d012 ... A write access to these bits sets the comparison line for the raster
// interrupt" (3.2).
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { assembleProgram } from '../checks/program';
import {
  CYCLES_PER_FRAME,
  CYCLES_PER_LINE,
  FIRST_VISIBLE_LINE,
  LINES_PER_FRAME,
  SCREEN_WIDTH,
  createMachine,
  TAG_CLASS,
  TAG_IN_IRQ,
  TAG_PART,
  TAG_SPRITE,
  TAG_STOLEN,
  type FrameRecord,
  type Machine,
} from '../emulator';
import { loadRoms } from '../emulator/roms-node';
import { frameBudget, irqLines, programMap, START_PART } from './frame-budget';
import { bootToReady, launch, launchPlan } from './launch';

let m: Machine;
let boot: Uint8Array;
beforeAll(async () => {
  m = await createMachine(await loadRoms());
  bootToReady(m);
  boot = m.snapshot();
});

/** Launch a lesson-style program ($0810, behind the BASIC stub) with recording on. */
function run(source: string, frames = 10) {
  m.restore(boot);
  const r = assembleProgram({ 'main.asm': source }, 'main.asm', 0x0810);
  expect(r.diagnostics).toEqual([]);
  const pm = programMap(r);
  m.recordFrames(pm.map);
  launch(m, r.prg!, launchPlan(r)!);
  m.runFrames(frames);
  const rec = m.lastFrame()!;
  expect(rec.complete).toBe(true);
  return { r, pm, rec, budget: frameBudget(rec) };
}

const part = (pm: ReturnType<typeof programMap>, name: string) =>
  pm.parts.find((p) => p.name === name)!.id;
const count = (rec: FrameRecord, pm: ReturnType<typeof programMap>, label: string) =>
  rec.counts.get([...pm.labels].find(([, n]) => n === label)![0]) ?? 0;

/** Waits for line $fa, then runs a delay loop of known length (504 cycles), once per frame. */
const KNOWN = `* = $0810
frame:  lda $d012       ; wait for line 250
        cmp #$fa
        bne frame
work:   ldx #100        ; 2
loop:   dex             ; 100 x 2
        bne loop        ; 99 x 3 + 2
        jmp frame       ; 3: 2 + 200 + 299 + 3 = 504
`;

describe('frame geometry (Bauer 3.4)', () => {
  it('a PAL frame is 312 lines of 63 cycles: 19,656 cycles from one line 0 to the next', () => {
    expect(LINES_PER_FRAME * CYCLES_PER_LINE).toBe(19656);
    m.restore(boot);
    m.runFrames(1);
    const c0 = m.cpu().cycles;
    const line0 = m.raster().line;
    m.runFrames(1);
    expect(m.cpu().cycles - c0).toBeGreaterThanOrEqual(CYCLES_PER_FRAME - 8);
    expect(m.cpu().cycles - c0).toBeLessThanOrEqual(CYCLES_PER_FRAME + 8);
    expect(m.raster().line).toBe(line0);
    m.recordFrames(new Uint8Array(0x10000));
    m.runFrames(3);
    const rec = m.lastFrame()!;
    expect(rec.tags.length).toBe(CYCLES_PER_FRAME);
    m.recordFrames(null);
  });

  it('the display window is lines 51 to 250: border above and below, background inside', () => {
    // Clear the screen (KERNAL $E544), border red, background blue, then wait forever.
    const { r } = run(
      `* = $0810
        jsr $e544
        lda #2
        sta $d020
        lda #6
        sta $d021
        jmp *
`,
      5,
    );
    expect(r.ok).toBe(true);
    const px = m.framebufferIndexed();
    const at = (line: number) => px[(line - FIRST_VISIBLE_LINE) * SCREEN_WIDTH + 200];
    expect([at(50), at(51), at(250), at(251)]).toEqual([2, 6, 6, 2]);
    m.recordFrames(null);
  });
});

describe('the frame budget', () => {
  it('a loop of known length: 504 cycles of your code per frame, exactly; the wait is idle', () => {
    const { pm, rec, budget } = run(KNOWN);
    // `loop` is a branch target, so it belongs to `work`; `frame` names the first part.
    expect(pm.parts.map((p) => p.name)).toEqual(['frame', 'work']);
    expect(pm.waits).toHaveLength(1);
    expect(pm.waits[0]).toMatchObject({ line: 2 });
    // Tolerance 0: own cycles exclude cycles the VIC-II stole and interrupts.
    expect(budget.parts.get(part(pm, 'work'))).toBe(504);
    expect(budget.parts.get(part(pm, 'frame')) ?? 0).toBe(0); // all of it is the wait
    expect(budget.used).toBe(504);
    expect(budget.wait).toBeGreaterThan(15000);
    expect(budget.irq).toBeGreaterThan(0); // the KERNAL's timer interrupt still runs
    expect(count(rec, pm, 'work')).toBe(1); // once per frame
    expect(
      budget.own + budget.calls + budget.wait + budget.irq + budget.stolen + budget.other,
    ).toBe(CYCLES_PER_FRAME);
    m.recordFrames(null);
  });

  it('without the wait the loop runs many times a frame and uses all of it', () => {
    const { pm, rec, budget } = run(KNOWN.replace('bne frame', 'nop\n        nop'));
    expect(pm.waits).toHaveLength(0);
    expect(count(rec, pm, 'work')).toBeGreaterThan(30);
    expect(budget.wait).toBe(0);
    expect(budget.used + budget.irq + budget.stolen).toBe(CYCLES_PER_FRAME);
    m.recordFrames(null);
  });

  it('ROM subroutines the program calls count as your code, apart; the KERNAL interrupt not', () => {
    const { pm, budget } = run(`* = $0810
        lda #$41
        jsr $ffd2       ; CHROUT, in the KERNAL
wait:   lda $d012
        cmp #$80
        bne wait
        jmp $0810
`);
    expect(pm.parts[0]!.name).toBe(START_PART);
    expect(budget.calls).toBeGreaterThan(100);
    expect(budget.used).toBe(budget.own + budget.calls);
    expect(budget.irq).toBeGreaterThan(0);
    m.recordFrames(null);
  });

  it('bad lines: the VIC-II steals 40-43 cycles on each of the 25 (Bauer 3.5), none with DEN off', () => {
    const on = run(KNOWN).budget.stolen;
    expect(on).toBeGreaterThanOrEqual(25 * 40);
    expect(on).toBeLessThanOrEqual(25 * 43);
    const { rec } = run(
      `* = $0810
        lda $d011
        and #$ef        ; DEN off: no bad lines
        sta $d011
` + KNOWN.replace('* = $0810\n', ''),
    );
    expect(frameBudget(rec).stolen).toBe(0);
    // Where: the first stolen cycle of a frame is on line $33 (51) with YSCROLL = 3 (the KERNAL's).
    const first = run(KNOWN).rec.tags.findIndex((t) => (t & TAG_CLASS) === TAG_STOLEN);
    expect(Math.floor(first / CYCLES_PER_LINE)).toBe(0x33);
    m.recordFrames(null);
  });
});

/** A raster interrupt at `line` that sets the background colour and returns through the KERNAL. */
const rasterIrq = (line: number) => `* = $0810
        sei
        lda #$7f
        sta $dc0d       ; CIA timer interrupt off
        lda $dc0d
        lda #<irq
        sta $0314
        lda #>irq
        sta $0315
        lda #${line & 0xff}
        sta $d012
        lda $d011
        ${line > 255 ? 'ora #$80' : 'and #$7f'}
        sta $d011
        lda #$01
        sta $d01a
        cli
        rts

irq:    lda #2
        sta $d021
        lda #$01
        sta $d019
        jmp $ea81
`;

describe('the raster view', () => {
  it('a raster interrupt at line 100 that changes $D021 shows at line 100', () => {
    const { pm, rec } = run(rasterIrq(100));
    const irq = rec.events.filter((e) => e.kind === 'irq');
    expect(irq).toHaveLength(1);
    expect(irq[0]).toMatchObject({ line: 100, handler: 0xff48 });
    const write = rec.events.find((e) => e.kind === 'write' && e.reg === 0x21)!;
    expect(write).toMatchObject({ line: 100, value: 2 });
    expect(irqLines(rec)).toEqual([{ line: 100, from: -1, enabled: true }]);
    expect(rec.events.some((e) => e.kind === 'rti')).toBe(true);
    // The handler's own cycles are your code, in an interrupt.
    const handler = rec.tags.filter((t) => t === ((TAG_PART - 1 + part(pm, 'irq')) | TAG_IN_IRQ));
    expect(handler.length).toBeGreaterThan(10);
    const b = frameBudget(rec);
    expect(b.handler).toBe(b.own);
    m.recordFrames(null);
  });

  it("T-141: $D019 bit 7 tells a raster interrupt from the KERNAL's timer interrupt", () => {
    const latches = (source: string) => {
      const out: number[] = [];
      for (const e of run(source).rec.events) if (e.kind === 'irq') out.push(e.latch);
      m.recordFrames(null);
      return out;
    };
    // The raster interrupt is enabled: the VIC-II pulls IRQ, bits 7 and 0 are set.
    expect(latches(rasterIrq(100)).map((l) => l & 0x81)).toEqual([0x81]);
    // A frame loop without sei: CIA 1's timer interrupts. Bit 7 is clear, whatever bit 0 says
    // (it is latched at the compare line although $D01A is 0).
    const timer = latches(`* = $0810
loop:   lda $d012
        cmp #250
        bne loop
        inc $c000
        jmp loop
`);
    expect(timer.length).toBeGreaterThan(0);
    expect(timer.every((l) => (l & 0x80) === 0)).toBe(true);
    expect(timer.some((l) => (l & 1) === 1)).toBe(true);
  });

  it('T-124: cycles stolen for sprite data are a class of their own', () => {
    const sprites = (on: number) => `* = $0810
        sei
        lda #${on}
        sta $d015       ; sprites on
        lda #100        ; all at X 100, Y 100: lines 100 to 120
        ldx #0
place:  sta $d000,x
        inx
        cpx #16
        bne place
stay:   jmp stay
`;
    const none = run(sprites(0));
    expect(none.budget.sprites).toBe(0);
    expect(none.budget.stolen).toBe(1075); // 25 bad lines of 43 cycles
    m.recordFrames(null);
    const all = run(sprites(255));
    expect(all.budget.stolen).toBe(1075);
    expect(all.budget.sprites).toBe(21 * 19); // 21 lines, 19 cycles each for 8 sprites
    // Bad lines take cycles 12 to 54 of their line; sprite fetches 55 to 62 and 0 to 10.
    const cyclesOf = (cls: number) => {
      const out = new Set<number>();
      all.rec.tags.forEach((t, i) => (t & TAG_CLASS) === cls && out.add(i % CYCLES_PER_LINE));
      return [...out].sort((a, b) => a - b);
    };
    const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
    expect(cyclesOf(TAG_STOLEN)).toEqual(range(12, 54));
    expect(cyclesOf(TAG_SPRITE)).toEqual([...range(0, 10), ...range(55, 62)]);
    const b = all.budget;
    expect(b.own + b.calls + b.wait + b.irq + b.stolen + b.sprites + b.other).toBe(
      CYCLES_PER_FRAME,
    );
    m.recordFrames(null);
  });

  it('T-124: currentFrame is this frame up to the beam, over the frame before', () => {
    // Two loops; the test moves the CPU from one to the other by patching the jmp operands.
    const { r, pm } = run(`* = $0810
        sei
one:    inc $c000       ; a store: not a wait loop
        jmp one
two:    inc $c001
        jmp two
`);
    const one = r.labels.one!;
    const two = r.labels.two!;
    const to = (target: number) => new Uint8Array([target & 0xff, target >> 8]);
    const classOf = (name: string) => TAG_PART - 1 + part(pm, name);
    // Whole frames of "two": the last frame and the one being recorded hold nothing of "one".
    m.write(one + 4, to(two));
    m.runFrames(2);
    const before = m.currentFrame()!;
    expect(before.tags.some((t) => (t & TAG_CLASS) === classOf('one'))).toBe(false);
    expect(before.serial).toBe(m.lastFrame()!.serial + 1);
    // Back to "one" for 1000 instructions (500 passes of 9 cycles, less than a frame).
    m.write(one + 4, to(one));
    m.write(two + 4, to(one));
    for (let i = 0; i < 1000; i++) m.step();
    const now = m.currentFrame()!;
    const upTo = now.upTo!;
    const moved = (upTo - before.upTo! + CYCLES_PER_FRAME) % CYCLES_PER_FRAME;
    expect(moved).toBeGreaterThanOrEqual(4480); // 4500 cycles, plus stolen ones
    expect(moved).toBeLessThan(4500 + 1075);
    // Every cycle of "one" is in the stretch the beam just passed, and nowhere else.
    const ones: number[] = [];
    now.tags.forEach((t, i) => (t & TAG_CLASS) === classOf('one') && ones.push(i));
    expect(ones.length).toBeGreaterThan(4400);
    expect(ones.length).toBeLessThanOrEqual(4500);
    const passed = (i: number) => (upTo - 1 - i + CYCLES_PER_FRAME) % CYCLES_PER_FRAME < moved;
    expect(ones.every(passed)).toBe(true);
    // The rest of the map is still the frame before: "two" (and its bad lines).
    const rest = now.tags.filter((_, i) => !passed(i));
    expect(rest.every((t) => [classOf('two'), TAG_STOLEN].includes(t & TAG_CLASS))).toBe(true);
    // The last whole frame is untouched by asking.
    expect(m.lastFrame()!.tags.some((t) => (t & TAG_CLASS) === classOf('one'))).toBe(false);
    m.recordFrames(null);
  });

  it('$D011 bit 7 is bit 8 of the interrupt line: line 300', () => {
    const { rec } = run(rasterIrq(300));
    expect(rec.irqLine).toBe(300);
    const irq = rec.events.filter((e) => e.kind === 'irq');
    expect(irq).toHaveLength(1);
    expect(irq[0]!.line).toBe(300);
    m.recordFrames(null);
  });

  it('logs the line of each write to a video register and the interrupt line it leaves', () => {
    m.restore(boot);
    const r = assembleProgram({ 'main.asm': rasterIrq(100) }, 'main.asm', 0x0810);
    m.recordFrames(programMap(r).map);
    launch(m, r.prg!, launchPlan(r)!);
    // Find the frame in which the program set the interrupt up.
    for (let i = 0; i < 10; i++) {
      m.runFrames(1);
      const rec = m.lastFrame();
      if (!rec?.events.some((e) => e.kind === 'write' && e.reg === 0x1a)) continue;
      const lines = irqLines(rec);
      expect(lines.at(-1)).toMatchObject({ line: 100, enabled: true });
      // Measured: after boot $D011 bit 7 is set, so writing 100 to $D012 alone sets line 356;
      // clearing bit 7 of $D011 makes it 100. Hence the program's `and #$7f`.
      const writes = rec.events.filter((e) => e.kind === 'write');
      const w12 = writes.find((e) => e.reg === 0x12)!;
      expect(w12).toMatchObject({ value: 100, irqLine: 356 });
      const w11 = writes.find((e) => e.reg === 0x11)!;
      expect(w11.value & 0x80).toBe(0);
      expect(w11.irqLine).toBe(100);
      m.recordFrames(null);
      return;
    }
    throw new Error('the program never wrote $D01A');
  });

  it('off, the machine records nothing; Back and snapshots are unaffected', () => {
    m.restore(boot);
    m.recordFrames(null);
    expect(m.lastFrame()).toBeNull();
    expect(m.lastFrameSerial()).toBeNull();
    m.recordFrames(new Uint8Array(0x10000));
    const s0 = m.snapshot();
    m.runFrames(2);
    m.restore(s0);
    m.recordFrames(null);
    const s1 = m.snapshot();
    expect(s1).toEqual(s0);
  });
});

describe('programMap', () => {
  const map = (src: string) => {
    const r = assembleProgram({ 'main.asm': `* = $0810\n${src}\n` }, 'main.asm', 0x0810);
    expect(r.diagnostics).toEqual([]);
    return programMap(r);
  };

  it('finds the loops that only wait for memory to change', () => {
    const waits = (src: string) => map(src).waits.map((w) => w.line);
    expect(waits('w:      bit $d011\n        bpl w\n        rts')).toEqual([2]);
    expect(waits('w:      lda flag\n        beq w\n        rts\nflag:   .byte 0')).toEqual([2]);
    expect(waits('        jmp *')).toEqual([2]);
    expect(waits('w:      lda $d012\n        cmp #$80\n        bcc w\n        rts')).toEqual([2]);
    // Not waits: a delay loop counts, a loop that stores changes memory, a jsr calls.
    expect(waits('        ldx #10\nd:      dex\n        bne d\n        rts')).toEqual([]);
    expect(waits('w:      lda $d012\n        sta $0400\n        bne w\n        rts')).toEqual([]);
    expect(waits('w:      jsr $ffe4\n        beq w\n        rts')).toEqual([]);
  });

  it('splits a program into parts at labels no branch goes to (lesson 4.5: the main program, plot)', () => {
    const src = readFileSync(
      new URL('../../content/module-4/4.5-plot-and-a-playfield/corners.asm', import.meta.url),
      'utf8',
    );
    const r = assembleProgram({ 'corners.asm': src }, 'corners.asm', 0x0810);
    const pm = programMap(r);
    expect(pm.parts.map((p) => p.name)).toEqual([START_PART, 'plot']);
    expect(pm.map[0x0810]).toBe(1);
    expect(pm.map[r.labels.plot!]! & 0x3f).toBe(2);
    expect(programMap(null).parts).toEqual([]);
  });
});
